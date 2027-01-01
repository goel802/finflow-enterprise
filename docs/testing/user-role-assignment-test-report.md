# User Role Assignment Test Report (Phase 12.8)

Verified in `apps/api/src/test/integration/users.management.integration.test.ts`:
- Assign role (`PUT /users/:userId/roles`) → `200`
- Duplicate `roleIds` → `400`
- Cross-tenant role from Org B → `400`
- List roles (`GET /users/:userId/roles`) → `200`
- Last active `OWNER` replace/revoke protection → `409`
- Revoke role (`DELETE /users/:userId/roles/:roleId`) → `200`; repeat revoke → `404`
