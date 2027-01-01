# Analytics Issue Register (Phase 11.9)

| ID | Severity | Description | Evidence | Status |
| --- | --- | --- | --- | --- |
| ANL-001 | **P2** | `bullmq` not installed; async export jobs & scheduled reports deferred | `apps/api/package.json` | Open (Blocked) |
| ANL-002 | **P2** | `exceljs` not installed; `XLSX` export returns `400` | `apps/api/package.json`, `report-export.schemas.ts` | Open (Blocked) |
| ANL-003 | **P2** | No OpenAPI/Swagger spec in repository | Repo search | Open |
| ANL-004 | **P2** | Global `error-handler.ts` omits structured error `code` field | `apps/api/src/middleware/error-handler.ts` | Open |
| ANL-005 | **P3** | `eslint` not installed in `apps/api/devDependencies` | `apps/api/package.json` | Open |
| ANL-006 | **P3** | Dedicated approval/activation timestamps absent on `Partner` (`averageApprovalProcessingHours: null`) | `apps/api/prisma/schema.prisma` | Documented |
