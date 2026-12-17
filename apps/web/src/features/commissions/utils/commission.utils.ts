import type { CommissionType } from "../types/commission.types";

/**
 * Converts a dollar amount to integer cents (minor units) to avoid binary
 * floating-point drift in mock calculations. Authoritative backend calculations
 * should still enforce fixed-point DECIMAL / BigInt arithmetic in PostgreSQL/Express.
 */
export function toCents(amount: number): number {
  if (!Number.isFinite(amount)) {
    throw new Error("Invalid monetary amount.");
  }
  return Math.round(amount * 100);
}

/**
 * Converts integer cents back to a two-decimal-place dollar number.
 */
export function fromCents(cents: number): number {
  return Math.round(cents) / 100;
}

/**
 * Rounds any currency value consistently to two decimal places.
 */
export function roundCurrency(amount: number): number {
  return fromCents(toCents(amount));
}

/**
 * Pure commission calculation utility using integer-cent minor units.
 * - Percentage: commission = eligible transaction amount * percentage / 100
 * - Fixed: commission = configured fixed amount per eligible transaction
 */
export function calculateCommissionAmount(input: {
  transactionAmount: number;
  commissionType: CommissionType;
  commissionValue: number;
  isEligible?: boolean;
}): number {
  const {
    transactionAmount,
    commissionType,
    commissionValue,
    isEligible = true,
  } = input;

  if (!isEligible) return 0;

  if (
    !Number.isFinite(transactionAmount) ||
    transactionAmount < 0 ||
    !Number.isFinite(commissionValue) ||
    commissionValue < 0
  ) {
    throw new Error(
      "Transaction amount and commission value must be non-negative finite numbers."
    );
  }

  if (commissionType === "percentage") {
    if (commissionValue > 100) {
      throw new Error("Percentage commission cannot exceed 100%.");
    }
    const txCents = toCents(transactionAmount);
    // Multiply in cents and scale percentage by 10000 to preserve 2-decimal precision
    const basisPoints = Math.round(commissionValue * 100);
    const commissionCents = Math.round((txCents * basisPoints) / 10000);
    return fromCents(commissionCents);
  }

  return roundCurrency(commissionValue);
}
