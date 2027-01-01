# Permission Cache & Invalidation Strategy (Phase 12.7)

**Decision: Database-backed live evaluation (no Redis permission cache).**

`prismaPermissionResolver` queries PostgreSQL directly on each request so role-permission changes, membership suspensions, and organization suspensions take effect **immediately** with zero stale-cache privilege escalation risk.
