# Reporting Data Sources Mapping (Phase 11.1)

Verified against `apps/api/prisma/schema.prisma` (23 migrations applied, up to date):

| Domain | Prisma Model | Key Fields Used | Relevant Indexes | Status / Notes |
| --- | --- | --- | --- | --- |
| Partners | `Partner` | `id`, `organizationId`, `partnerCode`, `partnerType`, `status`, `createdAt` | Org-scoped unique & status indexes | **VERIFIED** |
| Commissions | `PartnerCommission` | `id`, `organizationId`, `partnerId`, `commissionAmount`, `paidAmount`, `currency`, `status`, `earnedAt`, `approvedAt`, `rejectedAt` | `(organizationId, partnerId)`, `(organizationId, status)` | **VERIFIED** |
| Payout Batches | `PayoutBatch` | `id`, `organizationId`, `currency`, `totalAmount`, `status`, `scheduledDate`, `completedAt`, `deletedAt` | `(organizationId, status)`, `(organizationId, currency)`, `(organizationId, scheduledDate)`, `(organizationId, deletedAt)` | **VERIFIED** |
| Payouts | `Payout` | `id`, `organizationId`, `payoutBatchId`, `partnerId`, `currency`, `grossAmount`, `adjustmentAmount`, `netAmount`, `status`, `completedAt`, `failedAt`, `createdAt` | `(organizationId, payoutBatchId)`, `(organizationId, partnerId)`, `(organizationId, status)`, `(organizationId, createdAt)` | **VERIFIED** |
| Invoices | `Invoice` | `id`, `organizationId`, `customerId`, `currency`, `status`, `issueDate`, `dueDate`, `subtotal`, `taxTotal`, `totalAmount`, `amountPaid`, `balanceDue`, `deletedAt` | Org-scoped composite constraints | **VERIFIED** |
| Payments | `Payment` | `id`, `organizationId`, `customerId`, `currency`, `amount`, `allocatedAmount`, `unallocatedAmount`, `refundedAmount`, `status`, `paymentDate`, `receivedAt`, `deletedAt` | Org-scoped composite constraints | **VERIFIED** |
| Allocations | `PaymentAllocation` | `id`, `organizationId`, `paymentId`, `invoiceId`, `allocatedAmount`, `currency`, `isActive`, `reversedAt` | Org-scoped FKs | **VERIFIED** |
| Refunds | `PaymentRefund` | `id`, `organizationId`, `paymentId`, `amount`, `currency`, `status`, `completedAt`, `createdAt` | Org-scoped FKs | **VERIFIED** |

## Dependency Notes

- No live payment gateway webhook events exist; `PaymentProviderEvent` is reserved for future gateway integration.
- No currency-exchange-rate table exists; cross-currency conversion is explicitly unsupported.
