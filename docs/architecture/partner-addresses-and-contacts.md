# Partner Addresses and Contacts Architecture

## 1. Default Address & Primary Contact Invariants

- **Single Default Address per Partner**: At most one `PartnerAddress` per `partnerId` may have `isDefault = true`.
- **Single Primary Contact per Partner**: At most one `PartnerContact` per `partnerId` may have `isPrimary = true`.
- **Concurrency Control**: Creating, updating, or promoting a default address or primary contact acquires a PostgreSQL transaction-scoped advisory lock (`pg_advisory_xact_lock`) keyed on `partnerId` *before* reading or updating rows inside `prisma.$transaction`.

## 2. Deletion & Financial Reference Rules

- Deleting an unreferenced address or contact removes the row and records `PARTNER_ADDRESS_DELETED` / `PARTNER_CONTACT_DELETED` atomically.
- If a future financial table (`Invoice`, `Payment`, `Payout`) references the address or contact via `ON DELETE RESTRICT`, PostgreSQL raises `P2003`, which the service translates to `409 Conflict` (`PartnerConflictError`).
- Deleting a default address or primary contact does **not** arbitrarily promote another record; a user must explicitly set a new default or primary record.
