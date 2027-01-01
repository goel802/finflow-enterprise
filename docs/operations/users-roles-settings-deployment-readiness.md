# Users, Roles & Settings Deployment Readiness (Phase 12.13)

- Deploy migrations via `prisma migrate deploy` (zero destructive commands).
- Ensure production secrets (`JWT_ACCESS_SECRET`, `DATABASE_URL`, Redis fail-closed config) are injected externally.
- Confirm email provider before enabling user-facing password-reset email claims.
- Install `eslint` and add OpenAPI/Swagger generation in CI as follow-up hardening.
