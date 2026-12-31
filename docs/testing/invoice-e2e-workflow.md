# Invoice End-to-End Workflow

Verified in [invoices.e2e.integration.test.ts](file:///d:/Projects/finflow-enterprise/apps/api/src/test/integration/invoices.e2e.integration.test.ts):

1. Create `DRAFT` invoice (`POST /api/v1/invoices`)
2. Retrieve details (`GET /api/v1/invoices/:id`) and verify snapshots + totals
3. Update draft metadata (`PATCH /api/v1/invoices/:id`) with optimistic `version` check
4. Replace draft items (`PATCH /api/v1/invoices/:id/items`) and verify recalculated totals
5. Submit (`POST /api/v1/invoices/:id/submit`) → verify draft edits blocked (`409`)
6. Approve (`POST /api/v1/invoices/:id/approve`)
7. Issue (`POST /api/v1/invoices/:id/issue`) → verify `INV-000001` & immutability
8. Generate official PDF (`POST /api/v1/invoices/:id/documents/pdf`), list, inspect metadata, and download (`%PDF-`)
