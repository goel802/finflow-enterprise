# Partner Analytics Implementation (Phase 11.4)

- Schemas: `apps/api/src/modules/reports/partner-analytics.schemas.ts` (Zod `.strict()` validation).
- Service: `apps/api/src/modules/reports/partner-analytics.service.ts` (separate queries for commissions and payouts to prevent join multiplication).
- Reuses Phase 11.3 controllers for `/partners/commissions` and `/partners/payouts` with zero duplicate financial math.
