import { Prisma } from "../../generated/prisma/client.js";
import type { CommissionCalculationType } from "../../generated/prisma/enums.js";
import { commissionRuleConditionsSchema } from "./commission-plans.schemas.js";

const Decimal = Prisma.Decimal;
const HUNDRED = new Decimal(100);
const ZERO = new Decimal(0);

export const SUPPORTED_COMMISSION_CURRENCIES = [
  "INR",
  "USD",
  "EUR",
  "GBP",
] as const;

export type CommissionErrorCode =
  | "PARTNER_NOT_FOUND"
  | "PARTNER_NOT_ELIGIBLE"
  | "COMMISSION_PLAN_NOT_FOUND"
  | "COMMISSION_PLAN_NOT_ACTIVE"
  | "NO_APPLICABLE_COMMISSION_RULE"
  | "INVALID_COMMISSION_CONFIGURATION"
  | "INVALID_BASE_AMOUNT"
  | "INVALID_CURRENCY"
  | "DUPLICATE_COMMISSION"
  | "COMMISSION_CALCULATION_FAILED";

export class CommissionCalculationError extends Error {
  public readonly statusCode: number;
  public readonly code: CommissionErrorCode;

  constructor(
    code: CommissionErrorCode,
    message: string,
    statusCode?: number,
  ) {
    super(message);
    this.name = "CommissionCalculationError";
    this.code = code;
    this.statusCode =
      statusCode ??
      (code === "PARTNER_NOT_FOUND" || code === "COMMISSION_PLAN_NOT_FOUND"
        ? 404
        : code === "DUPLICATE_COMMISSION" ||
            code === "COMMISSION_PLAN_NOT_ACTIVE"
          ? 409
          : code === "INVALID_BASE_AMOUNT" || code === "INVALID_CURRENCY"
            ? 400
            : 422);
  }
}

export interface TierBracket {
  minAmount: string;
  maxAmount: string | null;
  rate: string;
}

export interface CalculationOutcome {
  calculationType: CommissionCalculationType;
  baseAmount: Prisma.Decimal;
  commissionRate: Prisma.Decimal | null;
  rawCommissionAmount: Prisma.Decimal;
  commissionAmount: Prisma.Decimal;
  floorApplied: boolean;
  capApplied: boolean;
  appliedTier: TierBracket | null;
}

function toDecimal(
  value: Prisma.Decimal | string | number | null | undefined,
): Prisma.Decimal | null {
  if (value === null || value === undefined) {
    return null;
  }
  return new Decimal(value);
}

export function applyMinMaxAndRound(
  rawAmount: Prisma.Decimal,
  minimumAmount: Prisma.Decimal | null,
  maximumAmount: Prisma.Decimal | null,
): {
  commissionAmount: Prisma.Decimal;
  floorApplied: boolean;
  capApplied: boolean;
} {
  let amount = rawAmount;
  let floorApplied = false;
  let capApplied = false;

  if (minimumAmount !== null && amount.lt(minimumAmount)) {
    amount = minimumAmount;
    floorApplied = true;
  }

  if (maximumAmount !== null && amount.gt(maximumAmount)) {
    amount = maximumAmount;
    capApplied = true;
  }

  if (amount.lt(ZERO)) {
    throw new CommissionCalculationError(
      "COMMISSION_CALCULATION_FAILED",
      "Calculated commission amount cannot be negative",
    );
  }

  const rounded = amount.toDecimalPlaces(2, Decimal.ROUND_HALF_UP);
  return {
    commissionAmount: rounded,
    floorApplied,
    capApplied,
  };
}

export function validateBaseAmount(baseAmountInput: string): Prisma.Decimal {
  let baseAmount: Prisma.Decimal;
  try {
    baseAmount = new Decimal(baseAmountInput);
  } catch {
    throw new CommissionCalculationError(
      "INVALID_BASE_AMOUNT",
      "Base amount must be a valid decimal number",
    );
  }

  if (!baseAmount.isFinite() || baseAmount.lte(ZERO)) {
    throw new CommissionCalculationError(
      "INVALID_BASE_AMOUNT",
      "Base amount must be greater than zero",
    );
  }

  return baseAmount;
}

export function validateCurrency(currencyInput: string): string {
  const normalized = currencyInput.trim().toUpperCase();
  if (
    !(SUPPORTED_COMMISSION_CURRENCIES as readonly string[]).includes(normalized)
  ) {
    throw new CommissionCalculationError(
      "INVALID_CURRENCY",
      `Unsupported currency '${normalized}'. Supported currencies: ${SUPPORTED_COMMISSION_CURRENCIES.join(", ")}`,
    );
  }
  return normalized;
}

export function calculateFixedAmountCommission(params: {
  baseAmount: Prisma.Decimal;
  commissionValue: Prisma.Decimal | string;
  minimumAmount?: Prisma.Decimal | string | null;
  maximumAmount?: Prisma.Decimal | string | null;
}): CalculationOutcome {
  const fixedAmount = toDecimal(params.commissionValue);
  if (fixedAmount === null || !fixedAmount.isFinite() || fixedAmount.lt(ZERO)) {
    throw new CommissionCalculationError(
      "INVALID_COMMISSION_CONFIGURATION",
      "Fixed commission value must be a non-negative decimal",
    );
  }

  const min = toDecimal(params.minimumAmount);
  const max = toDecimal(params.maximumAmount);
  if (min !== null && max !== null && max.lt(min)) {
    throw new CommissionCalculationError(
      "INVALID_COMMISSION_CONFIGURATION",
      "Rule maximumAmount cannot be less than minimumAmount",
    );
  }

  const { commissionAmount, floorApplied, capApplied } = applyMinMaxAndRound(
    fixedAmount,
    min,
    max,
  );

  return {
    calculationType: "FIXED_AMOUNT",
    baseAmount: params.baseAmount,
    commissionRate: null,
    rawCommissionAmount: fixedAmount,
    commissionAmount,
    floorApplied,
    capApplied,
    appliedTier: null,
  };
}

export function calculatePercentageCommission(params: {
  baseAmount: Prisma.Decimal;
  commissionValue: Prisma.Decimal | string;
  minimumAmount?: Prisma.Decimal | string | null;
  maximumAmount?: Prisma.Decimal | string | null;
}): CalculationOutcome {
  const rate = toDecimal(params.commissionValue);
  if (
    rate === null ||
    !rate.isFinite() ||
    rate.lt(ZERO) ||
    rate.gt(HUNDRED)
  ) {
    throw new CommissionCalculationError(
      "INVALID_COMMISSION_CONFIGURATION",
      "Percentage commissionValue must be between 0 and 100",
    );
  }

  const min = toDecimal(params.minimumAmount);
  const max = toDecimal(params.maximumAmount);
  if (min !== null && max !== null && max.lt(min)) {
    throw new CommissionCalculationError(
      "INVALID_COMMISSION_CONFIGURATION",
      "Rule maximumAmount cannot be less than minimumAmount",
    );
  }

  const rawAmount = params.baseAmount.mul(rate).div(HUNDRED);
  const { commissionAmount, floorApplied, capApplied } = applyMinMaxAndRound(
    rawAmount,
    min,
    max,
  );

  return {
    calculationType: "PERCENTAGE",
    baseAmount: params.baseAmount,
    commissionRate: rate,
    rawCommissionAmount: rawAmount,
    commissionAmount,
    floorApplied,
    capApplied,
    appliedTier: null,
  };
}

/**
 * Bracket-based tiered commission calculator (matches Phase 7.2 tier schema):
 * The entire baseAmount is multiplied by the matching tier's rate.
 */
export function calculateTieredCommission(params: {
  baseAmount: Prisma.Decimal;
  conditions: unknown;
  minimumAmount?: Prisma.Decimal | string | null;
  maximumAmount?: Prisma.Decimal | string | null;
}): CalculationOutcome {
  const parsed = commissionRuleConditionsSchema.safeParse(params.conditions);
  if (!parsed.success || !parsed.data.tiers || parsed.data.tiers.length === 0) {
    throw new CommissionCalculationError(
      "INVALID_COMMISSION_CONFIGURATION",
      "Tiered commission rule has invalid or missing tier brackets",
    );
  }

  const min = toDecimal(params.minimumAmount);
  const max = toDecimal(params.maximumAmount);
  if (min !== null && max !== null && max.lt(min)) {
    throw new CommissionCalculationError(
      "INVALID_COMMISSION_CONFIGURATION",
      "Rule maximumAmount cannot be less than minimumAmount",
    );
  }

  let matchedTier: TierBracket | null = null;
  for (const tier of parsed.data.tiers) {
    const tierMin = new Decimal(tier.minAmount);
    const tierMax = tier.maxAmount !== null ? new Decimal(tier.maxAmount) : null;

    if (
      params.baseAmount.gte(tierMin) &&
      (tierMax === null || params.baseAmount.lte(tierMax))
    ) {
      matchedTier = tier;
      break;
    }
  }

  if (!matchedTier) {
    throw new CommissionCalculationError(
      "NO_APPLICABLE_COMMISSION_RULE",
      "Base amount does not fall within any configured tier bracket",
    );
  }

  const rate = new Decimal(matchedTier.rate);
  const rawAmount = params.baseAmount.mul(rate).div(HUNDRED);
  const { commissionAmount, floorApplied, capApplied } = applyMinMaxAndRound(
    rawAmount,
    min,
    max,
  );

  return {
    calculationType: "TIERED",
    baseAmount: params.baseAmount,
    commissionRate: rate,
    rawCommissionAmount: rawAmount,
    commissionAmount,
    floorApplied,
    capApplied,
    appliedTier: matchedTier,
  };
}
