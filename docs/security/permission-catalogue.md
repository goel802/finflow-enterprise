# Permission Catalogue (Phase 12.7)

Authoritative source: `apps/api/src/modules/rbac/permissions.catalog.ts` (`38` seeded keys across `customers`, `partners`, `commissions`, `payouts`, `invoices`, `payments`, `reports`, `users`, `roles`, `settings`, `audit_logs`).

Key enforcement mapping across live routers:
- **Users**: `users.read`, `users.invite`, `users.update`, `users.deactivate`
- **Roles**: `roles.read`, `roles.create`, `roles.update`, `roles.delete`, `roles.assign`
- **Invoices**: `invoices.read`, `invoices.create`, `invoices.update`, `invoices.issue`
- **Payments**: `payments.read`, `payments.create`, `payments.refund`
- **Reports**: `reports.read`, `reports.export` (paired with domain `*.read` checks)
