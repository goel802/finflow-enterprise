# Organization Settings Schema (Phase 12.9)

Migration: `20270101053000_add_organization_settings` (applied to both `finflow_enterprise` and `finflow_enterprise_test` — `24` migrations total).

- Table: `organization_settings` (1:1 with `organizations`, `organizationId @unique`, `onDelete: Cascade`).
- Defaults: `timezone='UTC'`, `locale='en-IN'`, `dateFormat='YYYY-MM-DD'`, `timeFormat='24h'`, `defaultCurrency='INR'`, `fiscalYearStartMonth=4`.
