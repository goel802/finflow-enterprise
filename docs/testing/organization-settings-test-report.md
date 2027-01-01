# Organization Settings Test Report (Phase 12.9)

Covered in `apps/api/src/test/integration/organization-settings.integration.test.ts`:
- Lazy idempotent initialization (`GET`), partial update preservation (`PATCH`), nested `notificationPreferences` merge
- Validation rejections (`400` on invalid timezone, currency, fiscal month `13`, unknown `organizationId`)
- Security (`403` cross-tenant `:id`, `401` unauth, `403` `VIEWER`)
