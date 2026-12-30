# Commission Management API Specification (Planned — Phase 7.2+)

> **Implementation Status:** **No REST APIs are implemented in Phase 7.1.** Phase 7.1 delivers the PostgreSQL/Prisma database schema, migration, and development seed data only. The endpoints below document the planned Phase 7.2+ API surface and RBAC requirements.

## 1. Planned Middleware Order

All planned endpoints will enforce:
1. `authenticate`
2. `resolveOrganizationContext`
3. `requirePermission("<permission>")`
4. Zod request validation
5. Controller → Service → Prisma (tenant-scoped by `organizationId`)

---

## 2. Planned Endpoints & Permissions

### Commission Plans & Rules (Planned)
- `GET /api/v1/commission-plans` — `commissions.read`
- `POST /api/v1/commission-plans` — `commissions.manage_plans` *(to be added to `permissions.catalog.ts`)*
- `PATCH /api/v1/commission-plans/:planId` — `commissions.manage_plans`
- `POST /api/v1/commission-plans/:planId/rules` — `commissions.manage_plans`
- `PATCH /api/v1/commission-plans/:planId/rules/:ruleId` — `commissions.manage_plans`

### Partner Commissions (Planned)
- `GET /api/v1/commissions` — `commissions.read`
- `POST /api/v1/commissions` — `commissions.create`
- `GET /api/v1/commissions/:commissionId` — `commissions.read`
- `POST /api/v1/commissions/:commissionId/submit` — `commissions.update`
- `POST /api/v1/commissions/:commissionId/approve` — `commissions.approve`
- `POST /api/v1/commissions/:commissionId/reject` — `commissions.reject` *(or `commissions.approve`)*
- `POST /api/v1/commissions/:commissionId/adjustments` — `commissions.adjust` *(to be added to `permissions.catalog.ts`)*
- `GET /api/v1/commissions/:commissionId/activities` — `commissions.read`
- `GET /api/v1/commissions/:commissionId/status-history` — `commissions.read`
