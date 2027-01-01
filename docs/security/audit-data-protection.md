# Audit Data Protection (Phase 12.11)

`sanitizeAuditMetadata()` recursively redacts any metadata key matching:
`/password|hash|token|secret|apikey|api_key|authorization|cookie|credential/i` → `"[REDACTED]"`.

Zero plaintext passwords, hashes, refresh tokens, reset tokens, or API keys are persisted in `audit_logs`.
