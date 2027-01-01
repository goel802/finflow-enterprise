# User Session Management APIs (Phase 12.10)

Existing endpoints in `apps/api/src/modules/auth/auth.routes.ts`:

| Endpoint | Auth | Behavior |
| --- | --- | --- |
| `GET /api/v1/auth/sessions` | JWT | Lists authenticated user's sessions (no tokens/hashes) |
| `DELETE /api/v1/auth/sessions/:id` | JWT | Revokes own session & token family |
| `POST /api/v1/auth/logout` | CSRF | Revokes current refresh session & clears cookie |
| `POST /api/v1/auth/logout-all` | JWT | Revokes **all** active `AuthSession` rows for authenticated user & clears cookie |
