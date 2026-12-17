import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { commissionRuleFormSchema } from "../schemas/commission.schema";
import { MockCommissionService } from "../services/commission.service";
import {
  calculateCommissionAmount,
  roundCurrency,
} from "../utils/commission.utils";

describe("Commission calculation & currency rounding utilities", () => {
  it("calculates percentage and fixed commissions with 2-decimal precision", () => {
    assert.equal(
      calculateCommissionAmount({
        transactionAmount: 199.99,
        commissionType: "percentage",
        commissionValue: 12.5,
      }),
      25
    );
    assert.equal(
      calculateCommissionAmount({
        transactionAmount: 50000,
        commissionType: "fixed",
        commissionValue: 1250.555,
      }),
      1250.56
    );
    assert.equal(
      calculateCommissionAmount({
        transactionAmount: 10000,
        commissionType: "percentage",
        commissionValue: 10,
        isEligible: false,
      }),
      0
    );
  });

  it("rounds currency values consistently", () => {
    assert.equal(roundCurrency(10.005), 10.01);
    assert.equal(roundCurrency(10.1 + 0.2), 10.3);
  });
});

describe("Commission rule Zod validation", () => {
  const baseRule = {
    name: "Q1 Enterprise Rule",
    description: "Applies to enterprise partner referrals.",
    partnerId: "PRT-2001",
    partnerName: "Vanguard Advisory Group",
    partnerType: "strategic" as const,
    commissionType: "percentage" as const,
    commissionValue: 12,
    effectiveFrom: "2026-12-01",
    effectiveUntil: "2027-03-31",
    status: "active" as const,
  };

  it("accepts valid percentage and fixed rules", () => {
    assert.equal(commissionRuleFormSchema.safeParse(baseRule).success, true);
    assert.equal(
      commissionRuleFormSchema.safeParse({
        ...baseRule,
        commissionType: "fixed",
        commissionValue: 1500,
      }).success,
      true
    );
  });

  it("rejects percentage > 100, effectiveUntil < effectiveFrom, and min > max", () => {
    assert.equal(
      commissionRuleFormSchema.safeParse({ ...baseRule, commissionValue: 110 })
        .success,
      false
    );
    assert.equal(
      commissionRuleFormSchema.safeParse({
        ...baseRule,
        effectiveFrom: "2027-04-01",
        effectiveUntil: "2027-03-01",
      }).success,
      false
    );
    assert.equal(
      commissionRuleFormSchema.safeParse({
        ...baseRule,
        minTransactionAmount: 50000,
        maxTransactionAmount: 10000,
      }).success,
      false
    );
  });
});

describe("MockCommissionService versioning, duplicate prevention, and reversals", () => {
  it("preserves historical rule version when updating a rule with historical usage", async () => {
    const service = new MockCommissionService();
    const updated = await service.updateRule("RULE-3001", {
      name: "Strategic Tier Revenue Share",
      description: "Upgraded to 13% for 2027.",
      partnerId: "PRT-2001",
      partnerName: "Vanguard Advisory Group",
      partnerType: "strategic",
      commissionType: "percentage",
      commissionValue: 13,
      effectiveFrom: "2027-01-01",
      effectiveUntil: "",
      status: "active",
      changeNote: "Annual rate adjustment.",
    });

    assert.notEqual(updated.id, "RULE-3001");
    assert.equal(updated.version, 3);

    const original = await service.getRuleById("RULE-3001");
    assert.equal(original.rule.version, 2);
    assert.equal(original.rule.supersededByRuleId, updated.id);
  });

  it("prevents duplicate calculations for the same eligible transaction", async () => {
    const service = new MockCommissionService();
    const created = await service.calculateForTransaction({
      transactionId: "TXN-UNIQUE-9001",
      partnerId: "PRT-2001",
      partnerName: "Vanguard Advisory Group",
      partnerType: "strategic",
      ruleId: "RULE-3001",
      transactionAmount: 20000,
      isEligible: true,
    });

    assert.equal(created.calculatedCommission, 2400);

    await assert.rejects(
      () =>
        service.calculateForTransaction({
          transactionId: "TXN-UNIQUE-9001",
          partnerId: "PRT-2001",
          partnerName: "Vanguard Advisory Group",
          partnerType: "strategic",
          ruleId: "RULE-3001",
          transactionAmount: 20000,
          isEligible: true,
        }),
      /Duplicate commission prevented/i
    );
  });

  it("creates a separate traceable reversal record instead of deleting", async () => {
    const service = new MockCommissionService();
    const reversal = await service.updateCalculationStatus(
      "CALC-5001",
      "reversed",
      "Customer refund issued"
    );

    assert.equal(reversal.status, "reversed");
    assert.equal(reversal.reversalOfCalculationId, "CALC-5001");
    assert.ok(reversal.calculatedCommission < 0);

    const original = await service.getCalculationById("CALC-5001");
    assert.equal(original.calculation.status, "reversed");
  });
});
