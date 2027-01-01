# Password Management Rules (Phase 12.10)

- Passwords hashed exclusively with **Argon2id** (`memoryCost: 19456`, `timeCost: 2`, `parallelism: 1`) in `apps/api/src/modules/auth/password.service.ts`.
- Password reset tokens stored as hashes in `PasswordResetToken` (`tokenHash @unique`).
- Passwords, hashes, and raw tokens are never returned in API responses or Pino audit logs (`redact` configured).
- **Email delivery**: Not configured; forgot-password does not claim to send real email.
