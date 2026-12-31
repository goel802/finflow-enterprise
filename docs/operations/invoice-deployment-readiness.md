# Invoice Deployment Readiness

## Operational Checklist

| Area | Status | Notes |
| --- | --- | --- |
| Prisma 7 & PostgreSQL Driver Adapter | Implemented and verified | `@prisma/adapter-pg` in `prisma.ts`, 22 migrations applied via `prisma migrate deploy`. |
| Graceful Shutdown | Implemented | `SIGTERM`/`SIGINT` handlers in `server.ts` close HTTP server, Prisma, and Redis. |
| Health Endpoints | Implemented | `/api/health` and `/api/v1/health`. |
| Structured Logging & Audit | Implemented | `pino-http` (redacting `authorization` and `cookie`) + `defaultSecurityAuditLogger`. |
| Object Storage (S3/GCS) | Missing | Only `LocalDocumentStorageAdapter` is implemented (`DOCUMENT_STORAGE_ROOT`). |
| Backup & Restore Runbooks | Missing | No automated backup/restore scripts or runbooks exist in the repository. |
| Linting (`eslint`) | Missing binary | `eslint` is not installed in `apps/api/node_modules/.bin`. |
