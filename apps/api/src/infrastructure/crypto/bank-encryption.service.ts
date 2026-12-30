import { createCipheriv, createDecipheriv, randomBytes } from "node:crypto";
import { env } from "../../config/env.js";

const ALGORITHM = "aes-256-gcm";
const IV_LENGTH_BYTES = 12;
const KEY_LENGTH_BYTES = 32;

export class BankEncryptionNotConfiguredError extends Error {
  public readonly statusCode = 503;

  constructor(
    message = "Bank account encryption key is not configured",
  ) {
    super(message);
    this.name = "BankEncryptionNotConfiguredError";
  }
}

export interface BankEncryptionKeyConfig {
  keyVersion: string;
  keyMaterial: string;
}

function decodeAes256Key(rawKey: string | undefined): Buffer {
  if (!rawKey || rawKey.trim().length === 0) {
    throw new BankEncryptionNotConfiguredError();
  }

  const trimmed = rawKey.trim();
  if (/^[0-9a-fA-F]{64}$/.test(trimmed)) {
    return Buffer.from(trimmed, "hex");
  }

  const base64Buf = Buffer.from(trimmed, "base64");
  if (base64Buf.length === KEY_LENGTH_BYTES) {
    return base64Buf;
  }

  throw new BankEncryptionNotConfiguredError(
    "BANK_ACCOUNT_ENCRYPTION_KEY must be a 32-byte key encoded as 64 hex chars or base64",
  );
}

/**
 * Encrypts a bank account number using AES-256-GCM with a random 96-bit IV,
 * versioned metadata prefix, and AAD bound to organizationId and partnerId.
 * Format: <keyVersion>:<ivHex>:<authTagHex>:<ciphertextHex>
 */
export function encryptBankAccountNumber(
  plaintextAccountNumber: string,
  aadContext: { organizationId: string; partnerId: string },
  keyOverride?: BankEncryptionKeyConfig,
): string {
  const keyVersion =
    keyOverride?.keyVersion ?? env.BANK_ACCOUNT_ENCRYPTION_KEY_VERSION;
  const keyBuffer = decodeAes256Key(
    keyOverride?.keyMaterial ??
      process.env.BANK_ACCOUNT_ENCRYPTION_KEY ??
      env.BANK_ACCOUNT_ENCRYPTION_KEY,
  );

  const iv = randomBytes(IV_LENGTH_BYTES);
  const cipher = createCipheriv(ALGORITHM, keyBuffer, iv);
  cipher.setAAD(
    Buffer.from(`${aadContext.organizationId}:${aadContext.partnerId}`, "utf8"),
  );

  const encrypted = Buffer.concat([
    cipher.update(plaintextAccountNumber, "utf8"),
    cipher.final(),
  ]);
  const authTag = cipher.getAuthTag();

  return `${keyVersion}:${iv.toString("hex")}:${authTag.toString("hex")}:${encrypted.toString("hex")}`;
}

/**
 * Decrypts a versioned AES-256-GCM bank account payload for verification in tests
 * or authorized internal payout processing. Never exposed via Partner APIs.
 */
export function decryptBankAccountNumber(
  encryptedPayload: string,
  aadContext: { organizationId: string; partnerId: string },
  keyRing?: Record<string, string>,
): string {
  const parts = encryptedPayload.split(":");
  if (parts.length !== 4) {
    throw new Error("Malformed encrypted bank account payload");
  }

  const [version, ivHex, authTagHex, ciphertextHex] = parts;
  const rawKey =
    keyRing?.[version] ??
    process.env.BANK_ACCOUNT_ENCRYPTION_KEY ??
    env.BANK_ACCOUNT_ENCRYPTION_KEY;
  const keyBuffer = decodeAes256Key(rawKey);

  const decipher = createDecipheriv(
    ALGORITHM,
    keyBuffer,
    Buffer.from(ivHex, "hex"),
  );
  decipher.setAAD(
    Buffer.from(`${aadContext.organizationId}:${aadContext.partnerId}`, "utf8"),
  );
  decipher.setAuthTag(Buffer.from(authTagHex, "hex"));

  const decrypted = Buffer.concat([
    decipher.update(Buffer.from(ciphertextHex, "hex")),
    decipher.final(),
  ]);
  return decrypted.toString("utf8");
}
