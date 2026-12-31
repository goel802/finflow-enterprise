# Payment Lifecycle Permissions & Security (Phase 10.7)

## Authorization Mapping

Both transition endpoints require the established `payments.refund` permission:

| Endpoint | Permission | Allowed Default Roles |
| --- | --- | --- |
| `POST /api/v1/payments/:paymentId/transitions` | `payments.refund` | `OWNER`, `FINANCE_MANAGER` |
| `POST /api/v1/refunds/:refundId/transitions` | `payments.refund` | `OWNER`, `FINANCE_MANAGER` |

`FINANCE_EXECUTIVE`, `ADMIN`, and read-only roles are denied (`403`).

## Tenant Isolation & Validation

- Organization context is derived exclusively from authenticated middleware (`requireOrganizationContext`), never from request bodies.
- Cross-tenant `paymentId` or `refundId` requests return `404` without disclosing record existence.
- Zod `.strict()` schemas reject unknown or mass-assigned fields (e.g., `organizationId`, `paymentNumber`, `amount`, `refundedAmount`).
- Optional `version` parameter enables optimistic concurrency protection (`409 PAYMENT_VERSION_CONFLICT`).
