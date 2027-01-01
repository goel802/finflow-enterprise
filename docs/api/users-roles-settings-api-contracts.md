# Users, Roles & Settings API Contracts (Phase 12.1)

## Already Implemented (Existing Endpoints)

- **Auth (`/api/v1/auth`)**: `GET /csrf`, `POST /register`, `POST /login`, `POST /refresh`, `POST /logout`, `GET /user`, `GET /sessions`, `DELETE /sessions/:id`, `POST /forgot-password`, `POST /reset-password`, `POST /change-password`.
- **Organizations & Members (`/api/v1/organizations`)**: `POST/GET /`, `GET/PATCH /:id`, `GET /:id/members`, `GET/PATCH/DELETE /:id/members/:membershipId`, `GET/PUT /:id/members/:membershipId/roles`.
- **Invitations**: `POST/GET /api/v1/organizations/:id/invitations`, `POST /:invitationId/resend`, `DELETE /:invitationId`, `POST /api/v1/invitations/accept`.
- **RBAC**: `GET /api/v1/permissions`, `GET/POST /api/v1/roles`, `GET/PATCH/DELETE /api/v1/roles/:id`, `PUT /api/v1/roles/:id/permissions`.

## Proposed New Endpoints (Phase 12.2+)

| Endpoint | Permission | Purpose |
| --- | --- | --- |
| `GET /api/v1/organizations/:id/settings` | `settings.read` | Retrieve org settings |
| `PATCH /api/v1/organizations/:id/settings` | `settings.update` | Update profile, regional, financial display, notification & security preferences |
| `PATCH /api/v1/auth/user` | Authenticated | Self-service profile update (`firstName`, `lastName`) |
| `GET /api/v1/audit-logs` | `audit_logs.read` | Optional persistent DB audit-log query (requires `AuditLog` model) |
