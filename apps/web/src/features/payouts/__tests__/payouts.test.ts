import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { MockPayoutService } from "../services/payout.service";
import {
  calculatePayoutTotals,
  validateCommissionEligibility,
} from "../utils/payout.utils";

describe("Payout calculation & eligibility utilities", () => {
  it("computes gross, illustrative deductions, and net payout accurately", () => {
    const totals = calculatePayoutTotals([5190, 5580], 500);
    assert.equal(totals.grossPayout, 10770);
    assert.equal(totals.deductions, 538.5);
    assert.equal(totals.netPayout, 10231.5);
  });

  it("rejects unapproved commissions, inactive partners, and unverified banking", () => {
    const result = validateCommissionEligibility({
      commissionId: "CALC-X",
      transactionId: "TXN-X",
      partnerId: "PRT-X",
      partnerName: "Test Partner",
      partnerOperationalStatus: "inactive",
      partnerVerificationStatus: "pending_review",
      maskedBankAccount: "•••• •••• 0000",
      commissionStatus: "pending_review",
      commissionPayoutStatus: "unpaid",
      grossAmount: 1000,
      calculatedDate: "2026-12-16",
    });

    assert.equal(result.eligible, false);
    assert.equal(result.reasons.length, 3);
  });
});

describe("MockPayoutService allocation, approvals, idempotency, and reconciliation", () => {
  it("prevents duplicate commission allocations across batches", async () => {
    const service = new MockPayoutService();
    await service.createBatch({
      periodLabel: "Dec Cycle",
      commissionIds: ["CALC-5010"],
      deductionRatePercent: 5,
      submitForApproval: true,
      submittedBy: "Marcus Holloway (Finance Executive)",
    });

    await assert.rejects(
      () =>
        service.createBatch({
          periodLabel: "Dec Cycle 2",
          commissionIds: ["CALC-5010"],
          deductionRatePercent: 5,
          submitForApproval: false,
          submittedBy: "Marcus Holloway (Finance Executive)",
        }),
      /not eligible/i
    );
  });

  it("enforces Finance Manager role, self-approval prevention, and rejection reasons", async () => {
    const service = new MockPayoutService();

    // Role check
    await assert.rejects(
      () =>
        service.approveBatch(
          "BATCH-2026-101",
          "Marcus Holloway (Finance Executive)",
          "finance_executive"
        ),
      /only a Finance Manager/i
    );

    // Self-approval prevention
    await assert.rejects(
      () =>
        service.approveBatch(
          "BATCH-2026-101",
          "Marcus Holloway (Finance Executive)",
          "finance_manager"
        ),
      /Self-approval prevented/i
    );

    // Rejection requires reason
    await assert.rejects(
      () =>
        service.rejectBatch(
          "BATCH-2026-101",
          "Elena Vance (Finance Manager)",
          "finance_manager",
          "   "
        ),
      /reason is required/i
    );

    const approved = await service.approveBatch(
      "BATCH-2026-101",
      "Elena Vance (Finance Manager)",
      "finance_manager"
    );
    assert.equal(approved.status, "approved");
  });

  it("enforces idempotent retry behavior and prevents retrying paid payouts", async () => {
    const service = new MockPayoutService();

    // PAY-7001 is already Paid
    await assert.rejects(
      () => service.retryFailedPayout("PAY-7001", "idem-1"),
      /already Paid/i
    );

    // PAY-7006 is Failed
    const retried = await service.retryFailedPayout("PAY-7006", "idem-retry-1");
    assert.equal(retried.status, "processing");
    assert.equal(retried.retryCount, 2);

    // Re-using same idempotency key is blocked
    await assert.rejects(
      () => service.retryFailedPayout("PAY-7006", "idem-retry-1"),
      /Only Failed payouts|idempotency/i
    );
  });

  it("handles reconciliation matching and amount mismatch correctly", async () => {
    const service = new MockPayoutService();

    // Mismatch keeps payout out of Paid status
    const mismatched = await service.reconcileItem(
      "REC-8004",
      8000,
      "Elena Vance (Finance Manager)"
    );
    assert.equal(mismatched.status, "amount_mismatch");

    const payoutBeforeMatch = await service.getRecordById("PAY-7003");
    assert.notEqual(payoutBeforeMatch.record.status, "paid");

    // Exact match promotes payout to Paid
    const matched = await service.reconcileItem(
      "REC-8004",
      8265,
      "Elena Vance (Finance Manager)"
    );
    assert.equal(matched.status, "matched");

    const payoutAfterMatch = await service.getRecordById("PAY-7003");
    assert.equal(payoutAfterMatch.record.status, "paid");
  });
});
