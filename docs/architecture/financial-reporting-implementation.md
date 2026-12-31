# Financial Reporting Implementation (Phase 11.3)

- Schemas: `apps/api/src/modules/reports/financial-reports.schemas.ts` (Zod `.strict()`, allowlisted `sortBy`, `limit <= 100`, `endDate >= startDate`).
- Service: `apps/api/src/modules/reports/financial-reports.service.ts` (read-only parallel Prisma queries via `Promise.all`, zero cross-table join duplication).
- Controllers & Routes: `apps/api/src/modules/reports/reports.controller.ts`, `apps/api/src/modules/reports/reports.routes.ts`.
