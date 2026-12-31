# Payment Refund Management Architecture

Phase 10.6 implements refund request creation/retrieval (`PaymentRefund`) and controlled soft allocation reversal (`PaymentAllocation.isActive = false`) using the existing Phase 10.1 schema (no additional migrations required).

- **Refund Service**: [payment-refund.service.ts](file:///d:/Projects/finflow-enterprise/apps/api/src/modules/payments/payment-refund.service.ts)
- **Invoice Reversal Boundary**: `reconcileInvoicePaymentReversalWithTx` in [invoice-payment-integration.service.ts](file:///d:/Projects/finflow-enterprise/apps/api/src/modules/invoices/invoice-payment-integration.service.ts)
- **Routes**:
  - `POST /api/v1/payments/:paymentId/refunds` (`payments.refund`)
  - `GET /api/v1/payments/:paymentId/refunds` (`payments.read`)
  - `GET /api/v1/refunds/:refundId` (`payments.read`)
  - `POST /api/v1/payments/:paymentId/allocations/:allocationId/reverse` (`payments.refund`)
