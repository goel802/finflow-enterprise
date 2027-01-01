# User Role Assignment APIs (Phase 12.8)

| Endpoint | Permission | Behavior |
| --- | --- | --- |
| `GET /api/v1/users/:userId/roles` | `users.read` | Lists roles assigned to user inside active organization |
| `PUT /api/v1/users/:userId/roles` | `roles.assign` | Atomic replacement of assigned roles (`roleIds`, no duplicates, org-scoped, protects last active `OWNER`) |
| `DELETE /api/v1/users/:userId/roles/:roleId` | `roles.assign` | Revokes single role assignment (protects last active `OWNER`, `404` if missing) |

Membership-scoped routes (`GET/PUT /api/v1/organizations/:id/members/:membershipId/roles`) remain intact.
