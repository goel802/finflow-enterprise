# Organization Settings APIs (Phase 12.9)

| Endpoint | Permission | Purpose |
| --- | --- | --- |
| `GET /api/v1/organizations/:id/settings` | `settings.read` | Retrieve org settings (lazily initializes defaults via idempotent `upsert`) |
| `PATCH /api/v1/organizations/:id/settings` | `settings.update` | Partial update (Zod `.strict()`, merges `notificationPreferences`, validates IANA timezone, BCP-47 locale, ISO-4217 currency, `fiscalYearStartMonth` `1..12`) |
