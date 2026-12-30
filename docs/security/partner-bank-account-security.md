# Partner Bank Account Security Architecture

## 1. Encryption Design

- **Algorithm**: Authenticated **AES-256-GCM** (`node:crypto`).
- **IV / Nonce**: Fresh 96-bit (`12`-byte) cryptographically random IV generated via `crypto.randomBytes(12)` per encryption operation.
- **AAD Binding**: Additional Authenticated Data (`organizationId:partnerId`) binds every ciphertext to its owning partner and tenant, preventing cross-tenant ciphertext transplantation.
- **Storage Format** (`PartnerBankAccount.accountNumberEncrypted`):
  ```text
  <keyVersion>:<ivHex>:<authTagHex>:<ciphertextHex>
  ```
- **API Masking**: Only `accountNumberLast4` is returned by APIs. Plaintext account numbers, `accountNumberEncrypted`, IVs, auth tags, and keys are never returned or logged.

## 2. Key Management & Rotation

- **External Key Storage**: Encryption keys are loaded exclusively from `BANK_ACCOUNT_ENCRYPTION_KEY` (validated in `apps/api/src/config/env.ts`; 32-byte key in 64-char hex or base64) and `BANK_ACCOUNT_ENCRYPTION_KEY_VERSION` (default `v1`).
- **Fail-Closed**: Calling `encryptBankAccountNumber` without a valid 32-byte key throws `BankEncryptionNotConfiguredError` (`503`) before any database write.
- **Key Rotation Strategy**: Each ciphertext stores its `<keyVersion>` prefix. Rotating keys involves deploying a new `BANK_ACCOUNT_ENCRYPTION_KEY_VERSION` (e.g. `v2`), retaining `v1` in a read-only keyring during background re-encryption, and retiring `v1` once all rows use `v2`.

## 3. Verification, Primary Selection & Retention

- **Verification**: Because no external penny-drop/banking verification provider is connected, `POST /bank-accounts/:bankAccountId/verify` implements a controlled internal reviewer workflow (`partners.verify`) recording `verifiedBy`, `verifiedAt`, and `rejectionReason`. It never claims external bank verification.
- **Detail-Change Reset**: Updating `accountNumber`, `ifscCode`, `accountHolderName`, `bankName`, `branchName`, or `accountType` resets `verificationStatus` to `PENDING` and clears prior verification metadata.
- **Primary Selection**: Only `VERIFIED` accounts may be promoted via `PATCH /bank-accounts/:bankAccountId/primary`, serialized with `pg_advisory_xact_lock`.
- **Deactivation**: `DELETE /bank-accounts/:bankAccountId` soft-deactivates via `deletedAt` and clears `isPrimary`, preserving historical payout references and blocking deactivation if active payout dependencies exist.
