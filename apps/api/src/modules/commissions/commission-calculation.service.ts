import type { OrganizationContext } from "../../common/types/express.js";
import { Prisma } from "../../generated/prisma/client.js";
import type {
  CommissionCalculationType,
  CommissionSourceType,
  PartnerCommissionStatus,
} from "../../generated/prisma/enums.js";
import { prisma } from "../../infrastructure/database/prisma.js";
import { createTenantScope } from "../../infrastructure/database/tenant-scope.js";
import {
  CommissionCalculationError,
  calculateFixedAmountCommission,
  calculatePercentageCommission,
  calculateTieredCommission,
  validateBaseAmount,
  validateCurrency,
  type CalculationOutcome,
} from "./commission-calculators.js";
import type { CalculateCommissionInput } from "./commission-calculation.schemas.js";
import { commissionRuleConditionsSchema } from "./commission-plans.schemas.js";

const COMMISSION_REF_PREFIX = "COM-";
const COMMISSION_REF_PAD = 6;
const MAX_REF_GENERATION_ATTEMPTS = 5;

export interface SafePartnerCommissionResponse {
  id: string;
  commissionReference: string;
  partnerId: string;
  commissionPlanId: string;
  commissionRuleId: string | null;
  sourceType: CommissionSourceType;
  sourceReferenceId: string;
  sourceReferenceCode: string | null;
  baseAmount: string;
  commissionType: CommissionCalculationType;
  commissionRate: string | null;
  commissionAmount: string;
  paidAmount: string;
  currency: string;
  status: PartnerCommissionStatus;
  calculationSnapshot: Prisma.JsonValue;
  earnedAt: Date;
  submittedAt: Date | null;
  createdAt: Date;
  updatedAt: Date;
}

export function formatCommissionReference(sequenceNumber: number): string {
  return `${COMMISSION_REF_PREFIX}${String(sequenceNumber).padStart(COMMISSION_REF_PAD, "0")}`;
}

export function parseCommissionReferenceSequence(ref: string): number {
  if (!ref.startsWith(COMMISSION_REF_PREFIX)) {
    return 0;
  }
  const numericPart = ref.slice(COMMISSION_REF_PREFIX.length);
  if (!/^\d+$/.test(numericPart)) {
    return 0;
  }
  const parsed = Number.parseInt(numericPart, 10);
  return Number.isSafeInteger(parsed) && parsed > 0 ? parsed : 0;
}

function getUniqueViolationTarget(error: unknown): string[] {
  if (typeof error !== "object" || error === null) {
    return [];
  }
  const err = error as { code?: string; meta?: { target?: unknown } };
  if (err.code !== "P2002") {
    return [];
  }
  const target = err.meta?.target;
  if (Array.isArray(target)) {
    return target.map(String);
  }
  if (typeof target === "string") {
    return [target];
  }
  return [];
}

function isUniqueViolation(error: unknown): boolean {
  return (
    typeof error === "object" &&
    error === null === false &&
    "code" in error &&
    (error as { code?: string }).code === "P2002"
  );
}

async function generateNextCommissionReference(
  tx: Prisma.TransactionClient,
  organizationId: string,
): Promise<string> {
  await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${`commission_ref:${organizationId}`}))`;

  const existing = await tx.partnerCommission.findMany({
    where: {
      organizationId,
      commissionReference: { startsWith: COMMISSION_REF_PREFIX },
    },
    select: { commissionReference: true },
  });

  let maxSeq = 0;
  for (const row of existing) {
    const seq = parseCommissionReferenceSequence(row.commissionReference);
    if (seq > maxSeq) {
      maxSeq = seq;
    }
  }

  return formatCommissionReference(maxSeq + 1);
}

function ruleMatchesContext(
  conditions: unknown,
  currency: string,
  sourceType: CommissionSourceType,
): boolean {
  if (conditions === null || conditions === undefined) {
    return true;
  }
  const parsed = commissionRuleConditionsSchema.safeParse(conditions);
  if (!parsed.success) {
    return false;
  }
  if (parsed.data.currency && parsed.data.currency !== currency) {
    return false;
  }
  if (
    parsed.data.sourceTypes &&
    !parsed.data.sourceTypes.includes(sourceType)
  ) {
    return false;
  }
  return true;
}

export async function calculateAndCreateCommission(
  ctx: OrganizationContext,
  input: CalculateCommissionInput,
): Promise<SafePartnerCommissionResponse> {
  const scope = createTenantScope(ctx);
  const baseAmount = validateBaseAmount(input.baseAmount);
  const currency = validateCurrency(input.currency);
  const earnedAt = new Date(input.earnedAt);

  // 1. Validate Partner Eligibility (tenant-scoped)
  const partner = await prisma.partner.findUnique({
    where: {
      id_organizationId: {
        id: input.partnerId,
        organizationId: scope.organizationId,
      },
    },
    select: {
      id: true,
      status: true,
      verificationStatus: true,
      deletedAt: true,
    },
  });

  if (!partner) {
    throw new CommissionCalculationError(
      "PARTNER_NOT_FOUND",
      "Partner not found",
    );
  }

  if (partner.deletedAt !== null) {
    throw new CommissionCalculationError(
      "PARTNER_NOT_ELIGIBLE",
      "Archived partners are not eligible for commission calculation",
    );
  }

  if (partner.status !== "ACTIVE") {
    throw new CommissionCalculationError(
      "PARTNER_NOT_ELIGIBLE",
      `Partner with status ${partner.status} is not eligible for commission calculation`,
    );
  }

  if (partner.verificationStatus !== "VERIFIED") {
    throw new CommissionCalculationError(
      "PARTNER_NOT_ELIGIBLE",
      `Partner verification status ${partner.verificationStatus} does not satisfy commission eligibility`,
    );
  }

  // 2. Resolve Commission Plan
  let selectedPlan: {
    id: string;
    planCode: string;
    name: string;
    status: string;
    effectiveFrom: Date;
    effectiveTo: Date | null;
    deletedAt: Date | null;
  } | null = null;

  if (input.commissionPlanId) {
    const plan = await prisma.commissionPlan.findUnique({
      where: {
        id_organizationId: {
          id: input.commissionPlanId,
          organizationId: scope.organizationId,
        },
      },
      select: {
        id: true,
        planCode: true,
        name: true,
        status: true,
        effectiveFrom: true,
        effectiveTo: true,
        deletedAt: true,
      },
    });

    if (!plan) {
      throw new CommissionCalculationError(
        "COMMISSION_PLAN_NOT_FOUND",
        "Commission plan not found",
      );
    }

    if (plan.deletedAt !== null || plan.status !== "ACTIVE") {
      throw new CommissionCalculationError(
        "COMMISSION_PLAN_NOT_ACTIVE",
        "Commission plan is not active",
      );
    }

    if (
      earnedAt.getTime() < plan.effectiveFrom.getTime() ||
      (plan.effectiveTo !== null &&
        earnedAt.getTime() > plan.effectiveTo.getTime())
    ) {
      throw new CommissionCalculationError(
        "COMMISSION_PLAN_NOT_ACTIVE",
        "Commission plan is not effective for the specified earnedAt date",
      );
    }

    selectedPlan = plan;
  } else {
    const eligiblePlans = await prisma.commissionPlan.findMany({
      where: {
        organizationId: scope.organizationId,
        status: "ACTIVE",
        deletedAt: null,
        effectiveFrom: { lte: earnedAt },
        OR: [{ effectiveTo: null }, { effectiveTo: { gte: earnedAt } }],
      },
      orderBy: [{ createdAt: "asc" }, { id: "asc" }],
      select: {
        id: true,
        planCode: true,
        name: true,
        status: true,
        effectiveFrom: true,
        effectiveTo: true,
        deletedAt: true,
      },
    });

    if (eligiblePlans.length === 0) {
      throw new CommissionCalculationError(
        "COMMISSION_PLAN_NOT_FOUND",
        "No active commission plan covers the specified earnedAt date",
      );
    }

    if (eligiblePlans.length > 1) {
      throw new CommissionCalculationError(
        "INVALID_COMMISSION_CONFIGURATION",
        "Multiple active commission plans cover earnedAt; specify commissionPlanId explicitly",
      );
    }

    selectedPlan = eligiblePlans[0]!;
  }

  // 3. Resolve Highest-Priority Applicable Rule
  const activeRules = await prisma.commissionRule.findMany({
    where: {
      organizationId: scope.organizationId,
      commissionPlanId: selectedPlan.id,
      isActive: true,
    },
    orderBy: [{ priority: "asc" }, { id: "asc" }],
    select: {
      id: true,
      name: true,
      calculationType: true,
      commissionValue: true,
      minimumAmount: true,
      maximumAmount: true,
      priority: true,
      conditions: true,
    },
  });

  if (activeRules.length === 0) {
    throw new CommissionCalculationError(
      "NO_APPLICABLE_COMMISSION_RULE",
      "Selected commission plan has no active rules",
    );
  }

  const matchedRule = activeRules.find((r) =>
    ruleMatchesContext(r.conditions, currency, input.sourceType),
  );

  if (!matchedRule) {
    throw new CommissionCalculationError(
      "NO_APPLICABLE_COMMISSION_RULE",
      "No active commission rule matches the transaction currency and sourceType",
    );
  }

  // 4. Execute Pure Calculation Strategy
  let outcome: CalculationOutcome;
  if (matchedRule.calculationType === "FIXED_AMOUNT") {
    outcome = calculateFixedAmountCommission({
      baseAmount,
      commissionValue: matchedRule.commissionValue,
      minimumAmount: matchedRule.minimumAmount,
      maximumAmount: matchedRule.maximumAmount,
    });
  } else if (matchedRule.calculationType === "PERCENTAGE") {
    outcome = calculatePercentageCommission({
      baseAmount,
      commissionValue: matchedRule.commissionValue,
      minimumAmount: matchedRule.minimumAmount,
      maximumAmount: matchedRule.maximumAmount,
    });
  } else if (matchedRule.calculationType === "TIERED") {
    outcome = calculateTieredCommission({
      baseAmount,
      conditions: matchedRule.conditions,
      minimumAmount: matchedRule.minimumAmount,
      maximumAmount: matchedRule.maximumAmount,
    });
  } else {
    throw new CommissionCalculationError(
      "INVALID_COMMISSION_CONFIGURATION",
      "Unsupported commission calculationType",
    );
  }

  const calculatedAt = new Date();
  const calculationSnapshot = {
    calculationVersion: "1.0",
    calculationType: outcome.calculationType,
    baseAmount: outcome.baseAmount.toFixed(4),
    commissionRate: outcome.commissionRate
      ? outcome.commissionRate.toFixed(4)
      : null,
    rawCommissionAmount: outcome.rawCommissionAmount.toFixed(4),
    commissionAmount: outcome.commissionAmount.toFixed(2),
    currency,
    floorApplied: outcome.floorApplied,
    capApplied: outcome.capApplied,
    appliedTier: outcome.appliedTier,
    commissionPlan: {
      id: selectedPlan.id,
      planCode: selectedPlan.planCode,
      name: selectedPlan.name,
    },
    commissionRule: {
      id: matchedRule.id,
      name: matchedRule.name,
      calculationType: matchedRule.calculationType,
      priority: matchedRule.priority,
    },
    rounding: {
      precision: 2,
      mode: "HALF_UP",
    },
    calculatedAt: calculatedAt.toISOString(),
  };

  // 5. Idempotency Check + Transactional Persistence
  for (let attempt = 1; attempt <= MAX_REF_GENERATION_ATTEMPTS; attempt += 1) {
    try {
      const created = await prisma.$transaction(async (tx) => {
        const existingDuplicate = await tx.partnerCommission.findFirst({
          where: {
            organizationId: scope.organizationId,
            partnerId: partner.id,
            sourceType: input.sourceType,
            sourceReferenceId: input.sourceReferenceId,
            commissionRuleId: matchedRule.id,
          },
          select: { id: true, commissionReference: true },
        });

        if (existingDuplicate) {
          throw new CommissionCalculationError(
            "DUPLICATE_COMMISSION",
            `Commission already generated for source transaction (${existingDuplicate.commissionReference})`,
          );
        }

        const commissionReference = await generateNextCommissionReference(
          tx,
          scope.organizationId,
        );

        const commission = await tx.partnerCommission.create({
          data: {
            organizationId: scope.organizationId,
            partnerId: partner.id,
            commissionPlanId: selectedPlan.id,
            commissionRuleId: matchedRule.id,
            commissionReference,
            sourceType: input.sourceType,
            sourceReferenceId: input.sourceReferenceId,
            sourceReferenceCode: input.sourceReferenceCode ?? null,
            baseAmount: outcome.baseAmount.toFixed(4),
            commissionType: outcome.calculationType,
            commissionRate: outcome.commissionRate
              ? outcome.commissionRate.toFixed(4)
              : null,
            commissionAmount: outcome.commissionAmount.toFixed(4),
            paidAmount: "0.0000",
            currency,
            calculationSnapshot: calculationSnapshot as Prisma.InputJsonValue,
            status: "PENDING_REVIEW",
            earnedAt,
            submittedAt: calculatedAt,
            createdBy: ctx.userId,
            updatedBy: ctx.userId,
          },
          select: {
            id: true,
            commissionReference: true,
            partnerId: true,
            commissionPlanId: true,
            commissionRuleId: true,
            sourceType: true,
            sourceReferenceId: true,
            sourceReferenceCode: true,
            baseAmount: true,
            commissionType: true,
            commissionRate: true,
            commissionAmount: true,
            paidAmount: true,
            currency: true,
            status: true,
            calculationSnapshot: true,
            earnedAt: true,
            submittedAt: true,
            createdAt: true,
            updatedAt: true,
          },
        });

        await tx.commissionStatusHistory.create({
          data: {
            organizationId: scope.organizationId,
            partnerCommissionId: commission.id,
            previousStatus: null,
            newStatus: "PENDING_REVIEW",
            changedBy: ctx.userId,
            reason: "Commission calculated and submitted for review",
            metadata: {
              commissionReference,
              calculationType: outcome.calculationType,
              commissionAmount: outcome.commissionAmount.toFixed(2),
              currency,
            },
          },
        });

        await tx.commissionActivity.create({
          data: {
            organizationId: scope.organizationId,
            partnerCommissionId: commission.id,
            actorUserId: ctx.userId,
            activityType: "COMMISSION_CREATED",
            description: `Calculated commission ${commissionReference} (${currency} ${outcome.commissionAmount.toFixed(2)})`,
            metadata: {
              commissionReference,
              sourceType: input.sourceType,
              sourceReferenceId: input.sourceReferenceId,
              planCode: selectedPlan.planCode,
              ruleId: matchedRule.id,
            },
          },
        });

        return commission;
      });

      return {
        id: created.id,
        commissionReference: created.commissionReference,
        partnerId: created.partnerId,
        commissionPlanId: created.commissionPlanId,
        commissionRuleId: created.commissionRuleId,
        sourceType: created.sourceType,
        sourceReferenceId: created.sourceReferenceId,
        sourceReferenceCode: created.sourceReferenceCode,
        baseAmount: created.baseAmount.toFixed(4),
        commissionType: created.commissionType,
        commissionRate: created.commissionRate
          ? created.commissionRate.toFixed(4)
          : null,
        commissionAmount: created.commissionAmount.toFixed(4),
        paidAmount: created.paidAmount.toFixed(4),
        currency: created.currency,
        status: created.status,
        calculationSnapshot: created.calculationSnapshot,
        earnedAt: created.earnedAt,
        submittedAt: created.submittedAt,
        createdAt: created.createdAt,
        updatedAt: created.updatedAt,
      };
    } catch (error) {
      if (error instanceof CommissionCalculationError) {
        throw error;
      }

      if (isUniqueViolation(error)) {
        const targets = getUniqueViolationTarget(error);
        const isReferenceCollision = targets.some((t) =>
          t.includes("commissionReference"),
        );

        if (isReferenceCollision && attempt < MAX_REF_GENERATION_ATTEMPTS) {
          continue;
        }

        if (!isReferenceCollision) {
          throw new CommissionCalculationError(
            "DUPLICATE_COMMISSION",
            "Commission already generated for this partner, source transaction, and rule",
          );
        }
      }

      throw error;
    }
  }

  throw new CommissionCalculationError(
    "COMMISSION_CALCULATION_FAILED",
    "Unable to allocate a unique commission reference after multiple attempts",
    409,
  );
}
