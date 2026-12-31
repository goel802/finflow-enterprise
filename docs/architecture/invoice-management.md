# Invoice Management Architecture

## Overview

The Invoice Management module provides an enterprise-grade, multi-tenant customer invoicing foundation for **FinFlow Enterprise**. Phase 9.1 establishes the database schema, domain boundaries, financial precision standards, numbering strategy, and audit trail without introducing HTTP APIs or payment execution logic.

## Core Capabilities Supported by the Data Model

1. **Drafting & Editing**: Create and update draft invoices (`DRAFT`) with multiple line items (`InvoiceItem`).
2. **Discounts & Taxes**: Line-level and invoice-level discounts (`InvoiceDiscount`) and extensible tax breakdowns (`InvoiceTax`).
3. **Approval Workflow**: Submit invoices for approval (`PENDING_APPROVAL`), approve (`APPROVED`), or reject (`REJECTED`) with full auditability (`InvoiceApproval`).
4. **Issuance & Immutability**: Issue approved invoices (`ISSUED`) with immutable customer/address snapshots (`customerSnapshot`, `billingAddressSnapshot`, `shippingAddressSnapshot`) and concurrency-safe invoice numbering (`InvoiceNumberSequence`).
5. **Payment Readiness**: Track `amountPaid` and `balanceDue` in `Decimal(18, 4)` for future Payment Management integration (`PARTIALLY_PAID`, `PAID`).
6. **Lifecycle & Audit**: Append-only `InvoiceStatusHistory` and `InvoiceActivity` logs with `onDelete: Restrict` to preserve financial history.

## Multi-Tenancy & Data Integrity

Every invoice-domain table carries `organizationId` and enforces database-level tenant isolation:

- **Parent Composite Keys**: `Invoice`, `InvoiceItem`, `InvoiceTax`, and `InvoiceDiscount` declare `@@unique([id, organizationId])` (matching `Customer` and `Organization`).
- **Composite Foreign Keys**:
  - `Invoice.(customerId, organizationId)` references `Customer.(id, organizationId)` with `ON DELETE RESTRICT`.
  - `InvoiceItem.(invoiceId, organizationId)` references `Invoice.(id, organizationId)` with `ON DELETE RESTRICT`.
  - `InvoiceTax.(invoiceId, organizationId)` and `InvoiceTax.(invoiceItemId, organizationId)` enforce same-organization ownership.
  - `InvoiceDiscount.(invoiceId, organizationId)` and `InvoiceDiscount.(invoiceItemId, organizationId)` enforce same-organization ownership.
- **No Cascade Deletion**: Financial records and history tables (`InvoiceStatusHistory`, `InvoiceApproval`, `InvoiceActivity`) use `ON DELETE RESTRICT` on `organization` and `invoice`, and `ON DELETE SET NULL` on `User` actor references.

## Invoice Numbering Strategy

- **Internal Reference (`invoiceReference`)**: Always non-null and unique per organization (`@@unique([organizationId, invoiceReference])`), e.g. `INV-REF-000001`. Assigned at creation time.
- **External Invoice Number (`invoiceNumber`)**: Nullable on `DRAFT` invoices; assigned atomically upon issuance (or per organization policy) using `InvoiceNumberSequence`.
- **Concurrency Safety**: `InvoiceNumberSequence` stores `(organizationId, seriesKey)` with `prefix`, `padding`, `currentValue`, and optional `financialYear`. Within a database transaction, the service locks the sequence row (`SELECT ... FOR UPDATE`), increments `currentValue`, and formats the number. PostgreSQL's `UNIQUE ("organizationId", "invoiceNumber")` permits multiple `NULL` values for drafts while strictly preventing duplicate issued invoice numbers.
- **Financial Year Policy**: `financialYear` is optional (`null` by default). Indian financial-year resets (e.g., `2026-27`) can be configured per organization by creating a `seriesKey` per financial year without changing core schema structure.

## Soft Deletion & Financial Record Preservation

- **Drafts**: `DRAFT` invoices may be soft-deleted (`deletedAt` timestamp), consistent with `Customer`, `Partner`, `CommissionPlan`, and `PayoutBatch`.
- **Issued / Paid Invoices**: Must never be physically or soft-deleted through normal application flows. Instead, they transition to `CANCELLED` (before payment/settlement per policy) or `VOID` (with `cancelledAt`/`voidedAt` and reason fields).
- **History Preservation**: `InvoiceStatusHistory`, `InvoiceApproval`, and `InvoiceActivity` are append-only and never cascade-deleted.
