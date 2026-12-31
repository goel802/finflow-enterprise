# Invoice Approval Workflow

## Overview

Invoices follow a controlled maker-checker-ready lifecycle orchestrated by [invoice-lifecycle.service.ts](file:///d:/Projects/finflow-enterprise/apps/api/src/modules/invoices/invoice-lifecycle.service.ts):

1. **Submit (`DRAFT` → `PENDING_APPROVAL`)**: Validates customer eligibility, items, dates, and Phase 9.5 financial reconciliation.
2. **Review (`GET /api/v1/invoices/approval-queue`)**: Reviewers with `invoices.issue` view `PENDING_APPROVAL` invoices.
3. **Approve (`PENDING_APPROVAL` → `APPROVED`)** or **Reject (`PENDING_APPROVAL` → `REJECTED`)**: Records `InvoiceApproval`, `InvoiceStatusHistory`, and `InvoiceActivity`.
4. **Resubmit (`REJECTED` → `PENDING_APPROVAL`)**: Preserves prior rejection history and re-validates financial integrity.
5. **Issue (`APPROVED` → `ISSUED`)**: Atomically assigns a concurrency-safe `invoiceNumber` via `InvoiceNumberSequence` (`INV-000001`, etc.) and locks financial data against draft edits.

## Unresolved Maker-Checker Business Decision

- RBAC separates `FINANCE_EXECUTIVE` (`invoices.update` — can create, edit, submit, resubmit) from `FINANCE_MANAGER` (`invoices.issue` — can review, approve, reject, issue).
- Strict self-approval blocking (preventing a `FINANCE_MANAGER` or `OWNER` from approving an invoice they submitted) is not hardcoded because `Organization` has no `makerCheckerEnabled` policy flag yet; this is flagged for business confirmation.
