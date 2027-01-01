# User Schema Reference (Phase 12.2)

Only **actually implemented** models are listed:

| Model | Table | Key Unique Constraints | Key Indexes |
| --- | --- | --- | --- |
| `User` | `users` | `email` | `[status]` |
| `Organization` | `organizations` | `slug` | `[status]` |
| `OrganizationMembership` | `organization_memberships` | `[id, organizationId]`, `[userId, organizationId]` | `[organizationId, status]`, `[userId, status]` |
| `AuthSession` | *(auth sessions)* | Token hash unique | User/session lookups |
| `PasswordResetToken` | *(password resets)* | `tokenHash` | — |
| `Invitation` | *(invitations)* | `invitationTokenHash` | Org/email lookups |

**Optional future fields (not yet implemented)**: `phoneNumber`, `lastLoginAt`, `OrganizationSettings` model.
