# Organization Settings Rules (Phase 12.9)

- **Historical integrity**: Changing `defaultCurrency` or `timezone` affects future defaults/display only; stored historical invoices, payments, and UTC timestamps are never mutated.
- **Email delivery**: `notificationPreferences` stores preferences only; no email provider is configured.
- **Security preferences**: Decorative unsupported controls (e.g., MFA toggles) were intentionally omitted.
