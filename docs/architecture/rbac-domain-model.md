# RBAC Domain Model (Phase 12.5)

```text
Organization
  ├── OrganizationMembership (userId + organizationId)
  │     └── MembershipRole (composite FK: membershipId+orgId, roleId+orgId)
  │           └── Role (org-scoped, isSystemManaged)
  │                 └── RolePermission
  │                       └── Permission (global catalogue, unique key)
  └── Invitation
        └── InvitationRole (composite FK: invitationId+orgId, roleId+orgId)
```

No `SUPER_ADMIN` / global platform role exists in the current schema; every role is organization-scoped.
