# Commission Management API Specification

> **Implementation Status:**
> - **Implemented (Phase 7.2):** Commission Plan & Commission Rule Management APIs (`/api/v1/commission-plans/*`).
> - **Implemented (Phase 7.3):** Commission Calculation Engine (`POST /api/v1/commissions/calculate`).
> - **Implemented (Phase 7.4):** Commission Review, Approval, Rejection, Hold & Adjustments APIs (`/api/v1/commissions/*`).
> - **Implemented (Phase 7.5):** Commission Listing, Details, Search, Filters, Summary & History APIs.

## 1. Middleware & RBAC Order

Every endpoint enforces:
1. `authenticate` (JWT access token)
2. `resolveOrganizationContext` (`x-organization-id`, active membership & active organization)
3. `requirePermission("<permission>")`
4. Zod validation (`params`, `query`, `body`)
5. Controller → Service → Prisma (tenant-scoped by `organizationId`)

**RBAC Mapping (from `apps/api/src/modules/rbac/permissions.catalog.ts`):**
- `GET` endpoints → `commissions.read`
- `POST` endpoints → `commissions.create`
- `PATCH` / `DELETE` endpoints → `commissions.update`

*(Note: `commissions.manage_plans`, `commissions.adjust`, and `commissions.reject` are not in the global `permissions.catalog.ts` yet; Phase 7.2 uses the existing `commissions.read`, `commissions.create`, and `commissions.update` keys.)*

---

## 2. Implemented Endpoints (Phase 7.2)

### Commission Plans

| Method | Route | Permission | Purpose |
|---|---|---|---|
| `POST` | `/api/v1/commission-plans` | `commissions.create` | Create a plan in `DRAFT` with concurrency-safe `PLN-000001` code |
| `GET` | `/api/v1/commission-plans` | `commissions.read` | Paginated list with search, status, effective dates, and sorting |
| `GET` | `/api/v1/commission-plans/:planId` | `commissions.read` | Plan details, rule count, ordered rules, safe creator/updater info |
| `PATCH` | `/api/v1/commission-plans/:planId` | `commissions.update` | Update `name`, `description`, `effectiveFrom`, `effectiveTo` |
| `PATCH` | `/api/v1/commission-plans/:planId/status` | `commissions.update` | Transition plan status (`DRAFT`/`ACTIVE`/`INACTIVE`/`ARCHIVED`) |
| `DELETE` | `/api/v1/commission-plans/:planId` | `commissions.update` | Soft-archive an inactive/draft plan (`status = ARCHIVED`, `deletedAt`) |

#### Status Transition Policy (`CommissionPlanStatus`)
- `DRAFT → ACTIVE` *(requires ≥ 1 active rule and valid effective dates)*
- `DRAFT → ARCHIVED`
- `ACTIVE → INACTIVE`
- `INACTIVE → ACTIVE` *(requires ≥ 1 active rule)*
- `INACTIVE → ARCHIVED`

### Commission Rules

| Method | Route | Permission | Purpose |
|---|---|---|---|
| `GET` | `/api/v1/commission-plans/:planId/rules` | `commissions.read` | List rules ordered by `priority ASC, id ASC` |
| `POST` | `/api/v1/commission-plans/:planId/rules` | `commissions.create` | Create `FIXED_AMOUNT`, `PERCENTAGE`, or `TIERED` rule |
| `GET` | `/api/v1/commission-plans/:planId/rules/:ruleId` | `commissions.read` | Get single rule details |
| `PATCH` | `/api/v1/commission-plans/:planId/rules/:ruleId` | `commissions.update` | Update rule (calculation fields locked if referenced by commissions) |
| `PATCH` | `/api/v1/commission-plans/:planId/rules/:ruleId/status` | `commissions.update` | Activate/deactivate rule (blocks deactivating last active rule of `ACTIVE` plan) |
| `DELETE` | `/api/v1/commission-plans/:planId/rules/:ruleId` | `commissions.update` | Safe deactivation (`isActive = false`; never physically deletes referenced rules) |

#### Example Create Plan Request & Response
```json
POST /api/v1/commission-plans
{
  "name": "Standard Partner Commission",
  "description": "Standard commission plan for eligible partners",
  "effectiveFrom": "2027-01-01T00:00:00.000Z",
  "effectiveTo": "2027-12-31T23:59:59.000Z"
}
```
Response (`201 Created`):
```json
{
  "success": true,
  "message": "Commission plan created successfully",
  "data": {
    "id": "uuid",
    "planCode": "PLN-000001",
    "name": "Standard Partner Commission",
    "status": "DRAFT",
    "ruleCount": 0,
    "rules": []
  }
}
```

#### Example Tiered Rule Request
```json
POST /api/v1/commission-plans/:planId/rules
{
  "name": "Tiered commission",
  "calculationType": "TIERED",
  "priority": 3,
  "conditions": {
    "tiers": [
      { "minAmount": "0.00", "maxAmount": "10000.00", "rate": "3.00" },
      { "minAmount": "10000.01", "maxAmount": "50000.00", "rate": "5.00" },
      { "minAmount": "50000.01", "maxAmount": null, "rate": "7.00" }
    ]
  }
}
```
Tiers are **bracket-based**, validated strictly ascending and non-overlapping, with decimal-string precision (`Decimal(18,4)`).

---

## 3. Implemented Endpoints (Phase 7.3)

### Calculate Commission

- **Endpoint:** `POST /api/v1/commissions/calculate`
- **Permission:** `commissions.create`
- **Behavior:** Validates partner eligibility (`ACTIVE` & `VERIFIED`), resolves active plan and highest-priority matching rule, executes Decimal calculation (`HALF_UP`, 2 decimal places), enforces idempotency (`409 DUPLICATE_COMMISSION`), and persists `PartnerCommission` (`PENDING_REVIEW`), `CommissionStatusHistory`, and `CommissionActivity` atomically.

#### Example Request
```json
{
  "partnerId": "PARTNER_UUID",
  "sourceType": "MANUAL",
  "sourceReferenceId": "SOURCE_TRANSACTION_ID",
  "sourceReferenceCode": "TXN-000001",
  "baseAmount": "25000.00",
  "currency": "INR",
  "earnedAt": "2027-01-15T10:00:00.000Z"
}
```

---

## 4. Implemented Endpoints (Phase 7.4)

### Review, Approval, Rejection, Hold & Release

| Method | Route | Permission | Purpose |
|---|---|---|---|
| `GET` | `/api/v1/commissions/pending-review` | `commissions.read` | Paginated list of `PENDING_REVIEW` commissions |
| `GET` | `/api/v1/commissions/:commissionId/review` | `commissions.read` | Full review details, safe partner summary, balance & status history |
| `POST` | `/api/v1/commissions/:commissionId/review` | `commissions.approve` | Record `APPROVE`, `REJECT`, or `HOLD` decision |
| `POST` | `/api/v1/commissions/:commissionId/approve` | `commissions.approve` | Approve `PENDING_REVIEW` commission (`APPROVED`) |
| `POST` | `/api/v1/commissions/:commissionId/reject` | `commissions.approve` | Reject `PENDING_REVIEW` commission with mandatory `reason` (`REJECTED`) |
| `POST` | `/api/v1/commissions/:commissionId/hold` | `commissions.update` | Place `PENDING_REVIEW` commission on hold (`ON_HOLD`) |
| `POST` | `/api/v1/commissions/:commissionId/release-hold` | `commissions.update` | Release `ON_HOLD` commission back to `PENDING_REVIEW` |

### Commission Adjustments

| Method | Route | Permission | Purpose |
|---|---|---|---|
| `POST` | `/api/v1/commissions/:commissionId/adjustments` | `commissions.update` | Request `ADDITION`, `DEDUCTION`, or `REVERSAL` (`PENDING`) |
| `GET` | `/api/v1/commissions/:commissionId/adjustments` | `commissions.read` | List adjustments + computed balance summary |
| `GET` | `/api/v1/commissions/:commissionId/adjustments/:adjustmentId` | `commissions.read` | Get adjustment details |
| `POST` | `/api/v1/commissions/:commissionId/adjustments/:adjustmentId/approve` | `commissions.approve` | Approve adjustment (enforces `net >= 0` & `net >= paidAmount`) |
| `POST` | `/api/v1/commissions/:commissionId/adjustments/:adjustmentId/reject` | `commissions.approve` | Reject adjustment with mandatory `reason` |

---

## 5. Implemented Endpoints (Phase 7.5)

| Method | Route | Permission | Purpose |
|---|---|---|---|
| `GET` | `/api/v1/commissions` | `commissions.read` | Paginated listing with search, filters, amount/date ranges, and allowlisted sorting |
| `GET` | `/api/v1/commissions/summary` | `commissions.read` | Status counts and currency-grouped Decimal financial totals |
| `GET` | `/api/v1/commissions/:commissionId` | `commissions.read` | Full commission details, snapshot, adjustment summary, and safe partner info |
| `GET` | `/api/v1/commissions/:commissionId/history` | `commissions.read` | Paginated read-only `CommissionStatusHistory` |
| `GET` | `/api/v1/commissions/:commissionId/activities` | `commissions.read` | Paginated `CommissionActivity` timeline |
