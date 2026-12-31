# Invoice Data Model

## Entity-Relationship Diagram

```mermaid
erDiagram
    Organization ||--o{ Invoice : owns
    Customer ||--o{ Invoice : billed_to
    User ||--o{ Invoice : actors

    Invoice ||--o{ InvoiceItem : contains
    Invoice ||--o{ InvoiceTax : has_taxes
    Invoice ||--o{ InvoiceDiscount : has_discounts
    Invoice ||--o{ InvoiceApproval : has_approvals
    Invoice ||--o{ InvoiceStatusHistory : has_status_history
    Invoice ||--o{ InvoiceActivity : has_activities

    InvoiceItem ||--o{ InvoiceTax : item_taxes
    InvoiceItem ||--o{ InvoiceDiscount : item_discounts

    Organization ||--o{ InvoiceNumberSequence : configures
```

## Models & Responsibilities

| Model | Table | Responsibility |
| --- | --- | --- |
| `Invoice` | `invoices` | Core invoice header: customer link, monetary totals (`Decimal(18,4)`), status, dates, immutable customer/address snapshots, actor timestamps. |
| `InvoiceItem` | `invoice_items` | Individual line item with `lineNumber` unique per invoice, quantity, unit price, line discount, taxable amount, effective tax rate/amount, and `lineTotal`. |
| `InvoiceTax` | `invoice_taxes` | Historical tax snapshot per line item or invoice (`taxType`, `taxRate`, `taxableAmount`, `taxAmount`). |
| `InvoiceDiscount` | `invoice_discounts` | Historical discount record (`FIXED_AMOUNT` or `PERCENTAGE`) at line-item or invoice level. |
| `InvoiceStatusHistory` | `invoice_status_history` | Append-only log of all `InvoiceStatus` transitions (`previousStatus` -> `newStatus`, `changedById`, `reason`, `comments`). |
| `InvoiceApproval` | `invoice_approvals` | Append-only maker-checker approval audit (`SUBMITTED`, `APPROVED`, `REJECTED`) with actor and comments. |
| `InvoiceActivity` | `invoice_activities` | Append-only operational audit log (`InvoiceActivityType`, description, JSON metadata, actor). |
| `InvoiceNumberSequence` | `invoice_number_sequences` | Per-organization, concurrency-safe numbering sequence (`seriesKey`, `prefix`, `padding`, `currentValue`, optional `financialYear`). |

## Key Constraints & Indexes

- `invoices`:
  - `@@unique([id, organizationId])` — Composite tenant key for child FKs.
  - `@@unique([organizationId, invoiceNumber])` — Unique issued invoice number per organization (allows multiple `NULL` drafts).
  - `@@unique([organizationId, invoiceReference])` — Unique internal reference per organization.
  - Indexes on `(organizationId, customerId)`, `(organizationId, status)`, `(organizationId, dueDate)`, `(organizationId, issueDate)`, `(organizationId, deletedAt)`, `(organizationId, createdAt)`.
- `invoice_items`:
  - `@@unique([id, organizationId])`
  - `@@unique([invoiceId, lineNumber])` — Prevents duplicate line numbers within an invoice.
  - Index on `(organizationId, invoiceId)`.
- `invoice_taxes` & `invoice_discounts`:
  - `@@unique([id, organizationId])`
  - Composite FKs to both `invoices(id, organizationId)` and optional `invoice_items(id, organizationId)`.
- `invoice_number_sequences`:
  - `@@unique([organizationId, seriesKey])`
