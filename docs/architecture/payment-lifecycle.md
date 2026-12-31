# Payment Lifecycle Architecture (Phase 10.7)

## Overview

The FinFlow Enterprise payment lifecycle is centralized in:

- Service: `apps/api/src/modules/payments/payment-lifecycle.service.ts`
- Validation: `apps/api/src/modules/payments/payments.schemas.ts` (`paymentTransitionSchema`, `refundTransitionSchema`)
- Routes:
  - `POST /api/v1/payments/:paymentId/transitions`
  - `POST /api/v1/refunds/:refundId/transitions`

## Core Design Principles

1. **Single source of truth**: All status transitions pass through `PAYMENT_TRANSITION_MATRIX` and `REFUND_TRANSITION_MATRIX`. Generic `PATCH /api/v1/payments/:paymentId` cannot modify `status`.
2. **Row-level locking**: Every transition executes inside `prisma.$transaction` with `SELECT ... FOR UPDATE` on the target payment/refund (and target invoices in sorted UUID order when confirming payments).
3. **Atomic audit trail**: Every transition appends `PaymentStatusHistory` (for payment status changes) and `PaymentActivity`, and emits a structured security audit event via `defaultSecurityAuditLogger`.
4. **Invoice boundary isolation**: Invoice paid/balance/status updates occur strictly through `reconcileInvoicePaymentAllocationWithTx` and `reconcileInvoicePaymentReversalWithTx`.
5. **No fake gateway simulation**: Confirmation is an explicit authorized backend operation. External references (`reference`, `providerReference`) are stored for reconciliation traceability.
