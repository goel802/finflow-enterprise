import type { EligibleCommissionCandidate } from "../types/payout.types";

/**
 * Integer-cent conversion to avoid binary floating-point drift in mock calculations.
 * Authoritative financial totals must be computed on the Express/PostgreSQL backend
 * using fixed-point DECIMAL or BigInt minor units.
 */
export function toCents(amount: number): number {
  if (!Number.isFinite(amount)) {
    throw new Error("Invalid monetary amount.");
  }
  return Math.round(amount * 100);
}

export function fromCents(cents: number): number {
  return Math.round(cents) / 100;
}

export function roundCurrency(amount: number): number {
  return fromCents(toCents(amount));
}

/**
 * Illustrative mock deduction rate (5% platform reserve/processing example).
 * Explicitly for UI simulation only — NOT tax, TDS, or legal advice.
 */
export const ILLUSTRATIVE_MOCK_DEDUCTION_RATE_BPS = 500; // 5.00%

export interface PayoutCalculationSummary {
  grossPayout: number;
  deductions: number;
  netPayout: number;
}

export function calculatePayoutTotals(
  commissionAmounts: number[],
  deductionRateBps = ILLUSTRATIVE_MOCK_DEDUCTION_RATE_BPS
): PayoutCalculationSummary {
  let grossCents = 0;

  for (const amt of commissionAmounts) {
    if (!Number.isFinite(amt) || amt <= 0) {
      throw new Error("All allocated commission amounts must be positive numbers.");
    }
    grossCents += toCents(amt);
  }

  const deductionCents = Math.round((grossCents * deductionRateBps) / 10000);
  const netCents = Math.max(0, grossCents - deductionCents);

  return {
    grossPayout: fromCents(grossCents),
    deductions: fromCents(deductionCents),
    netPayout: fromCents(netCents),
  };
}

export interface CommissionEligibilityResult {
  eligible: boolean;
  reasons: string[];
}

/**
 * Validates whether a commission record can be allocated to a payout batch.
 * Never silently discards invalid selections; returns explicit reasons.
 */
export function validateCommissionEligibility(
  candidate: EligibleCommissionCandidate,
  alreadySelectedIds: Set<string> = new Set()
): CommissionEligibilityResult {
  const reasons: string[] = [];

  if (alreadySelectedIds.has(candidate.commissionId)) {
    reasons.push("Duplicate commission ID in selection.");
  }
  if (candidate.allocatedBatchId) {
    reasons.push(`Already allocated to batch ${candidate.allocatedBatchId}.`);
  }
  if (candidate.commissionStatus !== "approved") {
    reasons.push(
      `Commission status is "${candidate.commissionStatus}" (must be approved).`
    );
  }
  if (candidate.commissionPayoutStatus === "paid") {
    reasons.push("Commission is already marked paid.");
  }
  if (!Number.isFinite(candidate.grossAmount) || candidate.grossAmount <= 0) {
    reasons.push("Commission amount must be greater than zero.");
  }
  if (candidate.partnerOperationalStatus !== "active") {
    reasons.push(
      `Partner operational status is "${candidate.partnerOperationalStatus}" (must be active).`
    );
  }
  if (candidate.partnerVerificationStatus !== "approved") {
    reasons.push(
      `Partner banking/KYB verification is "${candidate.partnerVerificationStatus}" (must be approved).`
    );
  }

  return {
    eligible: reasons.length === 0,
    reasons,
  };
}
