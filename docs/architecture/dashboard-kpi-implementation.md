# Dashboard KPI Implementation (Phase 11.2)

## Module Files

- `apps/api/src/modules/reports/reports.schemas.ts` — Zod `.strict()` query validation (`dashboardQuerySchema`).
- `apps/api/src/modules/reports/reports.repository.ts` — Read-only, tenant-scoped Prisma `groupBy` / `count` / distinct queries executed in parallel via `Promise.all`.
- `apps/api/src/modules/reports/reports.service.ts` — Period normalization, `Prisma.Decimal` scale 4 formatting, currency separation, and RBAC section filtering.
- `apps/api/src/modules/reports/reports.controller.ts` — Express `RequestHandler`.
- `apps/api/src/modules/reports/reports.routes.ts` — Mounted at `${env.API_PREFIX}/reports` in `apps/api/src/app.ts`.

## Performance Notes

- Zero N+1 queries and zero full-table loads.
- All independent domain aggregations execute in parallel via `Promise.all`.
- Commissions and payouts are queried separately to avoid Cartesian double counting.
- No stale caching introduced; all KPIs reflect live committed PostgreSQL state.
