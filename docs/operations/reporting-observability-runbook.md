# Reporting Observability Runbook (Phase 11.8)

- HTTP requests and response times are logged via `pinoHttp` with `authorization` and `cookie` headers redacted.
- Permission denials emit structured `security_audit:PERMISSION_DENIED` warning events via `defaultSecurityAuditLogger`.
- Export responses attach `X-Report-Checksum` (SHA-256 hex digest) for integrity verification.
- Background queue / BullMQ worker metrics are **not applicable** until `bullmq` is installed.
