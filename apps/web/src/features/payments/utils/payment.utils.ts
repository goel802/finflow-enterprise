import type {
  AllocationStatus,
  BankStatementEntry,
  PaymentReconciliationStatus,
  PaymentStatus,
  RefundStatus,
} from "../types/payment.types";

/**
 * Integer-cent minor-unit arithmetic for mock frontend calculations.
 * Authoritative financial calculations must run on the Express/PostgreSQL backend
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

export function calculateNetPaymentAmount(
  grossAmount: number,
  refundAmount: number
): number {
  const grossCents = toCents(grossAmount);
  const refundCents = toCents(refundAmount);
  if (grossCents < 0 || refundCents < 0) {
    throw new Error("Payment and refund amounts cannot be negative.");
  }
  return fromCents(Math.max(0, grossCents - refundCents));
}

export function calculateAllocationBalances(input: {
  netSuccessfulAmount: number;
  allocatedAmount: number;
}): {
  unallocatedAmount: number;
  allocationStatus: AllocationStatus;
} {
  const netCents = toCents(input.netSuccessfulAmount);
  const allocCents = toCents(input.allocatedAmount);

  if (allocCents < 0) {
    throw new Error("Allocated amount cannot be negative.");
  }
  if (allocCents > netCents) {
    throw new Error(
      "Over-allocation prevented: allocated amount exceeds unrefunded payment balance."
    );
  }

  const unallocatedCents = netCents - allocCents;
  const allocationStatus: AllocationStatus =
    allocCents === 0
      ? "unallocated"
      : unallocatedCents === 0
        ? "fully_allocated"
        : "partially_allocated";

  return {
    unallocatedAmount: fromCents(unallocatedCents),
    allocationStatus,
  };
}

export function calculateRemainingRefundable(
  grossAmount: number,
  alreadyRefundedAmount: number
): number {
  const grossCents = toCents(grossAmount);
  const refundedCents = toCents(alreadyRefundedAmount);
  return fromCents(Math.max(0, grossCents - refundedCents));
}

const PAYMENT_TRANSITIONS: Record<PaymentStatus, PaymentStatus[]> = {
  initiated: ["pending", "successful", "failed"],
  pending: ["successful", "failed"],
  failed: ["pending", "successful"],
  successful: ["reversed"],
  reversed: [],
};

export function validatePaymentTransition(
  current: PaymentStatus,
  next: PaymentStatus
): { valid: boolean; reason?: string } {
  const allowed = PAYMENT_TRANSITIONS[current] ?? [];
  if (!allowed.includes(next)) {
    return {
      valid: false,
      reason: `Cannot transition payment from "${current}" to "${next}".`,
    };
  }
  return { valid: true };
}

const REFUND_TRANSITIONS: Record<RefundStatus, RefundStatus[]> = {
  requested: ["pending_approval", "approved", "rejected", "cancelled"],
  pending_approval: ["approved", "rejected", "cancelled"],
  approved: ["processing", "cancelled"],
  processing: ["successful", "failed"],
  failed: ["processing", "cancelled"],
  successful: [],
  rejected: [],
  cancelled: [],
};

export function validateRefundTransition(
  current: RefundStatus,
  next: RefundStatus
): { valid: boolean; reason?: string } {
  const allowed = REFUND_TRANSITIONS[current] ?? [];
  if (!allowed.includes(next)) {
    return {
      valid: false,
      reason: `Cannot transition refund from "${current}" to "${next}".`,
    };
  }
  return { valid: true };
}

/**
 * Matches an internal payment against simulated bank statement entries.
 * Never marks matched if amounts differ or if statement entry is already matched.
 */
export function evaluateReconciliationMatch(input: {
  paymentReference: string;
  expectedAmount: number;
  statements: BankStatementEntry[];
}): {
  status: PaymentReconciliationStatus;
  matchedStatement?: BankStatementEntry;
  reason: string;
} {
  const ref = input.paymentReference.trim().toLowerCase();
  const candidates = input.statements.filter(
    (s) => s.statementReference.toLowerCase() === ref
  );

  if (candidates.length === 0) {
    return {
      status: "unmatched",
      reason: "No simulated bank statement entry matches this payment reference.",
    };
  }

  if (candidates.length > 1) {
    return {
      status: "duplicate",
      reason: `Duplicate simulated bank statement references (${candidates.length}) detected.`,
    };
  }

  const statement = candidates[0];
  if (statement.matchedReconciliationId) {
    return {
      status: "duplicate",
      reason: `Statement ${statement.id} is already matched to ${statement.matchedReconciliationId}.`,
    };
  }

  if (toCents(statement.amount) !== toCents(input.expectedAmount)) {
    return {
      status: "amount_mismatch",
      matchedStatement: statement,
      reason: `Amount mismatch: expected $${input.expectedAmount.toFixed(2)}, statement shows $${statement.amount.toFixed(2)}.`,
    };
  }

  return {
    status: "matched",
    matchedStatement: statement,
    reason: "Exact reference and amount match confirmed.",
  };
}
