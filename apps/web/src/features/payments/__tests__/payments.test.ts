import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { recordManualPaymentSchema } from "../schemas/payment.schema";
import { MockPaymentService } from "../services/payment.service";
import {
  calculateAllocationBalances,
  calculateNetPaymentAmount,
  calculateRemainingRefundable,
  evaluateReconciliationMatch,
  validatePaymentTransition,
} from "../utils/payment.utils";

describe("Payment calculations, allocation, and state transitions", () => {
  it("validates manual payment amounts and references", () => {
    assert.equal(
      recordManualPaymentSchema.safeParse({
        invoiceId: "INV-REC-6004",
        amount: 2500,
        currency: "USD",
        paymentDate: "2026-12-18",
        paymentMethod: "bank_transfer",
        transactionReference: "SIM-COL-99001",
      }).success,
      true
    );

    assert.equal(
      recordManualPaymentSchema.safeParse({
        invoiceId: "INV-REC-6004",
        amount: -100,
        currency: "USD",
        paymentDate: "2026-12-18",
        paymentMethod: "bank_transfer",
        transactionReference: "AB",
      }).success,
      false
    );
  });

  it("computes allocation balances and prevents over-allocation", () => {
    const partial = calculateAllocationBalances({
      netSuccessfulAmount: 5000,
      allocatedAmount: 3000,
    });
    assert.equal(partial.unallocatedAmount, 2000);
    assert.equal(partial.allocationStatus, "partially_allocated");

    assert.throws(
      () =>
        calculateAllocationBalances({
          netSuccessfulAmount: 5000,
          allocatedAmount: 5500,
        }),
      /Over-allocation prevented/i
    );
  });

  it("computes remaining refundable & net amounts and validates payment transitions", () => {
    assert.equal(calculateRemainingRefundable(4200, 1200), 3000);
    assert.equal(calculateNetPaymentAmount(4200, 1200), 3000);
    assert.equal(
      validatePaymentTransition("successful", "pending").valid,
      false
    );
    assert.equal(validatePaymentTransition("failed", "pending").valid, true);
  });
});

describe("MockPaymentService refunds, retries, and reconciliation", () => {
  it("enforces refund eligibility, approval rules, and self-approval block", async () => {
    const service = new MockPaymentService();

    // Only successful payments can be refunded (PAY-TX-8005 is failed)
    await assert.rejects(
      () =>
        service.requestRefund(
          "PAY-TX-8005",
          { refundAmount: 100, refundReason: "Test invalid" },
          "Marcus Holloway"
        ),
      /Successful payments/i
    );

    // Role check & self-approval check on REF-3002
    await assert.rejects(
      () =>
        service.approveRefund(
          "REF-3002",
          "Marcus Holloway (Payments Operator)",
          "payments_operator"
        ),
      /Only a Finance Manager/i
    );

    await assert.rejects(
      () =>
        service.approveRefund(
          "REF-3002",
          "Marcus Holloway (Payments Operator)",
          "finance_manager"
        ),
      /Self-approval prevented/i
    );

    const approved = await service.approveRefund(
      "REF-3002",
      "Elena Vance (Finance Manager)",
      "finance_manager"
    );
    assert.equal(approved.status, "approved");

    const processed = await service.processApprovedRefund(
      "REF-3002",
      true,
      "Elena Vance (Finance Manager)"
    );
    assert.equal(processed.status, "successful");
  });

  it("prevents duplicate retries and retrying successful transactions", async () => {
    const service = new MockPaymentService();

    await assert.rejects(
      () => service.retryFailedPayment("PAY-TX-8001", "idem-1", "Elena Vance"),
      /Only Failed payments/i
    );

    const retried = await service.retryFailedPayment(
      "PAY-TX-8005",
      "idem-retry-8005",
      "Elena Vance"
    );
    assert.equal(retried.paymentStatus, "pending");

    await assert.rejects(
      () =>
        service.retryFailedPayment(
          "PAY-TX-8005",
          "idem-retry-8005",
          "Elena Vance"
        ),
      /Only Failed payments|Duplicate retry/i
    );
  });

  it("handles reconciliation matching, amount mismatch, and duplicate statements", async () => {
    const match = evaluateReconciliationMatch({
      paymentReference: "SIM-COL-51004",
      expectedAmount: 7050,
      statements: [
        {
          id: "STMT-1",
          statementReference: "SIM-COL-51004",
          amount: 7050,
          currency: "USD",
          valueDate: "2026-12-16",
        },
      ],
    });
    assert.equal(match.status, "matched");

    const mismatch = evaluateReconciliationMatch({
      paymentReference: "SIM-COL-51004",
      expectedAmount: 7050,
      statements: [
        {
          id: "STMT-1",
          statementReference: "SIM-COL-51004",
          amount: 7000,
          currency: "USD",
          valueDate: "2026-12-16",
        },
      ],
    });
    assert.equal(mismatch.status, "amount_mismatch");

    const dup = evaluateReconciliationMatch({
      paymentReference: "SIM-COL-51004",
      expectedAmount: 7050,
      statements: [
        {
          id: "STMT-1",
          statementReference: "SIM-COL-51004",
          amount: 7050,
          currency: "USD",
          valueDate: "2026-12-16",
          matchedReconciliationId: "PREC-7001",
        },
      ],
    });
    assert.equal(dup.status, "duplicate");
  });
});
