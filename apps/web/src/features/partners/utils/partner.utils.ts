import type { CommissionType } from "../types/partner.types";

/**
 * Masks a bank account number so only the last 4 digits are visible.
 * Never log or render full account numbers in UI views.
 */
export function maskAccountNumber(accountNumber: string): {
  masked: string;
  last4: string;
} {
  const cleaned = accountNumber.replace(/\s+/g, "");
  if (cleaned.length <= 4) {
    return {
      masked: "••••" + cleaned,
      last4: cleaned,
    };
  }
  const last4 = cleaned.slice(-4);
  return {
    masked: `•••• •••• ${last4}`,
    last4,
  };
}

/**
 * Computes an illustrative commission preview for a given transaction amount.
 */
export function calculateCommissionPreview(
  transactionAmount: number,
  type: CommissionType,
  value: number
): number {
  if (!Number.isFinite(transactionAmount) || transactionAmount < 0) return 0;
  if (!Number.isFinite(value) || value < 0) return 0;

  if (type === "percentage") {
    return Math.round(transactionAmount * (value / 100) * 100) / 100;
  }
  return Math.round(value * 100) / 100;
}
