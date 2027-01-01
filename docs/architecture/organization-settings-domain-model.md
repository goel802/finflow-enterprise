# Organization Settings Domain Model (Phase 12.1 — Proposed)

**Status**: Proposed for Phase 12.2 (no schema changes made in Phase 12.1).

## Proposed `OrganizationSettings` Model

| Category | Fields | Notes |
| --- | --- | --- |
| Identity | `id`, `organizationId` (`@unique`, FK to `Organization`) | 1:1 with `Organization` |
| Profile / Legal | `legalName`, `supportEmail`, `supportPhone`, `website`, `taxRegistrationNumber`, `addressLine1`, `city`, `state`, `postalCode`, `country` | Supplements `Organization.name`/`slug` |
| Regional | `timezone` (default `"UTC"`), `defaultCurrency` (default `"INR"`), `dateFormat` (default `"YYYY-MM-DD"`), `locale` (default `"en-IN"`) | Used by reporting & invoice defaults |
| Financial Display | `fiscalYearStartMonth` (default `4` or `1`), `invoiceTermsDefault` | Does not duplicate invoice tax engine |
| Notifications | `notificationPreferences` (`Json`) | Preferences only (no unconfigured email delivery claimed) |
| Security | `sessionTimeoutMinutes`, `requireStrongPassword` | Preferences only (MFA not implemented) |
| Audit | `updatedById`, `createdAt`, `updatedAt` | Tracks last settings modifier |
