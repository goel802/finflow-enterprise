# Invoice Lifecycle

## Persisted Statuses (`InvoiceStatus`)

| Status | Description | Editable | Deletable (Soft) |
| --- | --- | --- | --- |
| `DRAFT` | Initial working state while line items, discounts, and taxes are assembled. | Yes | Yes (`deletedAt`) |
| `PENDING_APPROVAL` | Submitted for maker-checker review. | No | No |
| `APPROVED` | Approved by an authorized reviewer; ready to be issued. | No | No |
| `REJECTED` | Rejected during approval; may be revised back to `DRAFT` or cancelled. | No (must reopen to `DRAFT`) | No |
| `ISSUED` | Finalized and issued to the customer with an assigned `invoiceNumber` and immutable snapshots. | No | No |
| `PARTIALLY_PAID` | One or more payments allocated, with `0 < amountPaid < totalAmount` and `balanceDue > 0`. | No | No |
| `PAID` | Fully settled (`amountPaid >= totalAmount`, `balanceDue == 0`). | No | No |
| `CANCELLED` | Cancelled prior to settlement (or per cancellation policy). | No | No |
| `VOID` | Voided after issuance for accounting/audit reversal without deleting financial history. | No | No |

## Derived `OVERDUE` Status

`OVERDUE` is **derived at read/query time** rather than persisted as a mutable status column:
- An invoice is considered **Overdue** when:
  - `status IN ('ISSUED', 'PARTIALLY_PAID')`
  - `dueDate IS NOT NULL AND dueDate < CURRENT_TIMESTAMP`
  - `balanceDue > 0`
- **Rationale**: Avoids stale persisted states and background-job race conditions when due dates pass or payments arrive.

## Allowed State Transitions

```mermaid
stateDiagram-v2
    [*] --> DRAFT
    DRAFT --> PENDING_APPROVAL: Submit
    DRAFT --> CANCELLED: Cancel Draft
    PENDING_APPROVAL --> APPROVED: Approve
    PENDING_APPROVAL --> REJECTED: Reject
    REJECTED --> DRAFT: Reopen for Revision
    REJECTED --> CANCELLED: Cancel
    APPROVED --> ISSUED: Issue (assigns invoiceNumber & snapshots)
    APPROVED --> CANCELLED: Cancel
    ISSUED --> PARTIALLY_PAID: Partial Payment Allocated
    ISSUED --> PAID: Full Payment Allocated
    ISSUED --> VOID: Void Issued Invoice
    PARTIALLY_PAID --> PAID: Final Payment Allocated
    PARTIALLY_PAID --> ISSUED: Payment Reversed (amountPaid == 0)
```

## Audit Trail Requirements

Every transition must append:
1. An `InvoiceStatusHistory` record (`previousStatus`, `newStatus`, `changedById`, `reason`, `comments`).
2. An `InvoiceActivity` record (`activityType`, `description`, `actorId`, `metadata`).
3. For `SUBMITTED`, `APPROVED`, and `REJECTED`, an `InvoiceApproval` record.
