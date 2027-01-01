# User Management APIs (Phases 12.3–12.4)

| Endpoint | Permission | Purpose |
| --- | --- | --- |
| `POST /api/v1/users` | `users.invite` | Create user (Argon2id hash, normalized email) + `ACTIVE` org membership |
| `GET /api/v1/users` | `users.read` | Paginated, tenant-scoped list & case-insensitive `search` |
| `GET /api/v1/users/:userId` | `users.read` | Safe user profile + membership + roles (`404` on cross-tenant/missing) |
| `PATCH /api/v1/users/:userId` | `users.update` | Update `firstName` / `lastName` only (Zod `.strict()`) |
| `PATCH /api/v1/users/:userId/status` | `users.deactivate` | `ACTIVE` ↔ `SUSPENDED` membership status; protects last active `OWNER` (`409`); revokes active `AuthSession` rows on suspension |
