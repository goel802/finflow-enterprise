# Account Security APIs (Phase 12.10)

| Endpoint | Auth / Limiter | Notes |
| --- | --- | --- |
| `POST /api/v1/auth/change-password` | JWT | Verifies current password, hashes with Argon2id |
| `POST /api/v1/auth/forgot-password` | Rate limited | Generic anti-enumeration response; email provider not configured |
| `POST /api/v1/auth/reset-password` | Rate limited | Atomic single-use hashed `PasswordResetToken` |
| `POST /api/v1/auth/refresh` | CSRF + Rate limited | Opaque rotating refresh token with family reuse detection |
