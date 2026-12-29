# Customer Management Testing Documentation

## 1. Test Environment & Isolation

- **Runner**: Node.js built-in test runner (`node:test`) executed via `tsx --test`.
- **Database Guard**: [test-env.ts](file:///d:/Projects/finflow-enterprise/apps/api/src/test/test-env.ts) loads `apps/api/.env.test`, enforces `NODE_ENV=test`, and refuses to run unless the database name ends with `_test` (`finflow_enterprise_test`).
- **Fixtures**: [multi-tenant.fixture.ts](file:///d:/Projects/finflow-enterprise/apps/api/src/test/fixtures/multi-tenant.fixture.ts) provisions isolated `OrgA` and `OrgB` tenants, 6 default RBAC roles per org, dual-org users, and suspended/removed membership actors, cleaning up all created rows in `after()`.

---

## 2. Test Suites & Actual Execution Results

### Phase 5 Customer Suites (8 Suites)

| Suite | Scope | Passed | Failed | Skipped |
| --- | --- | --- | --- | --- |
| `customers.db.test.ts` | Schema constraints, composite FKs, archival | 4 | 0 | 0 |
| `customers.api.test.ts` | Customer creation, code gen, concurrency, rollback | 9 | 0 | 0 |
| `customers.list.api.test.ts` | Listing, search, filters, sorting, pagination | 6 | 0 | 0 |
| `customers.details.api.test.ts` | Details, related data, 404/500 handling | 5 | 0 | 0 |
| `customers.update.api.test.ts` | Profile update, status transitions, archival, rollback | 6 | 0 | 0 |
| `customers.subresources.api.test.ts` | Address/contact CRUD, concurrent default/primary, FK protection | 3 | 0 | 0 |
| `customers.activities.api.test.ts` | Activity timeline, filtering, audit separation | 5 | 0 | 0 |
| `customers.integration.test.ts` | End-to-end cross-tenant isolation, dual-org switching, RBAC | 3 | 0 | 0 |
| **Total (Phase 5)** | **All 8 Customer Suites** | **41** | **0** | **0** |

### TypeScript & Lint Checks
- `.\node_modules\.bin\tsc --noEmit` (in `apps/api`): **Passed** (exit code `0`).
- `pnpm lint`: `eslint` binary is not installed in `apps/api/node_modules/.bin/`, so lint rules were not executed.

### Combined Regression Run Note
- Running all 8 Phase 5 suites alongside 3 pre-existing Phase 4.1/4.7 suites (`rbac.db.test.ts`, `rbac.integration.test.ts`, `tenant-isolation.integration.test.ts`) produced `46` passed and `3` pre-existing failures in unrelated Phase 4.7 tests (`rbac.integration.test.ts` lines 266 & 344; `tenant-isolation.integration.test.ts` line 153).

---

## 3. Exact Execution Commands

```powershell
# TypeScript check
Set-Location apps/api; .\node_modules\.bin\tsc --noEmit

# All Phase 5 Customer tests
Set-Location apps/api; .\node_modules\.bin\tsx --test src/modules/customers/__tests__/customers.db.test.ts src/modules/customers/__tests__/customers.api.test.ts src/modules/customers/__tests__/customers.list.api.test.ts src/modules/customers/__tests__/customers.details.api.test.ts src/modules/customers/__tests__/customers.update.api.test.ts src/modules/customers/__tests__/customers.subresources.api.test.ts src/modules/customers/__tests__/customers.activities.api.test.ts src/test/integration/customers.integration.test.ts
```

---

## 4. Known Gaps

- Code coverage percentages were not measured in this phase.
- `P2003` financial-reference deletion protection is currently verified via an injected `onBeforeDelete` test hook, as `Invoice` and `Payment` tables are not yet implemented.
