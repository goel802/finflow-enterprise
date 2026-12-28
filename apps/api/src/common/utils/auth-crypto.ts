import { createHash } from "node:crypto";

/**
 * Normalizes an email address for consistent unique storage and lookup.
 */
export function normalizeEmail(email: string): string {
  return email.trim().toLowerCase();
}

/**
 * Produces a deterministic SHA-256 hex digest for authentication tokens
 * (refresh, invitation, or password-reset tokens) so raw tokens are never persisted.
 */
export function hashAuthToken(rawToken: string): string {
  return createHash("sha256").update(rawToken, "utf8").digest("hex");
}
