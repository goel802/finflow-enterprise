# Users, Roles & Settings E2E Test Report (Phase 12.12)

- User creation → email normalization → `passwordHash` exclusion → search → details → safe profile update → last-`OWNER` protection (`409`) → suspension (revokes `AuthSession`) → reactivation: **VERIFIED**.
- Role assign (`PUT /users/:userId/roles`) → duplicate rejection (`400`) → cross-tenant role rejection (`400`) → list → last-`OWNER` protection (`409`) → revoke (`DELETE`) → repeat revoke (`404`): **VERIFIED**.
- Organization settings lazy init → partial update → nested notification merge → IANA timezone (`Asia/Kolkata` accepted, `Mars/Olympus` rejected) → RBAC/cross-tenant `403`: **VERIFIED**.
- Audit log persistence → recursive redaction → filter/detail → cross-tenant `404` → append-only `404` on `PATCH`/`DELETE`: **VERIFIED**.
