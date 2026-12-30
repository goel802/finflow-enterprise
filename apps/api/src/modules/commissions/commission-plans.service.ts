import type { OrganizationContext } from "../../common/types/express.js";
import { Prisma } from "../../generated/prisma/client.js";
import type {
  CommissionCalculationType,
  CommissionPlanStatus,
} from "../../generated/prisma/enums.js";
import { prisma } from "../../infrastructure/database/prisma.js";
import {
  TenantResourceNotFoundError,
  createTenantScope,
} from "../../infrastructure/database/tenant-scope.js";
import type {
  CreateCommissionPlanInput,
  CreateCommissionRuleInput,
  ListCommissionPlansQuery,
  UpdateCommissionPlanInput,
  UpdateCommissionPlanStatusInput,
  UpdateCommissionRuleInput,
  UpdateCommissionRuleStatusInput,
} from "./commission-plans.schemas.js";

const PLAN_CODE_PREFIX = "PLN-";
const PLAN_CODE_PAD = 6;
const MAX_CODE_GENERATION_ATTEMPTS = 5;

const ALLOWED_PLAN_TRANSITIONS: Record<
  CommissionPlanStatus,
  readonly CommissionPlanStatus[]
> = {
  DRAFT: ["ACTIVE", "ARCHIVED"],
  ACTIVE: ["INACTIVE"],
  INACTIVE: ["ACTIVE", "ARCHIVED"],
  ARCHIVED: [],
};

export class CommissionPlanConflictError extends Error {
  public readonly statusCode = 409;

  constructor(message: string) {
    super(message);
    this.name = "CommissionPlanConflictError";
  }
}

export class CommissionPlanValidationError extends Error {
  public readonly statusCode = 400;

  constructor(message: string) {
    super(message);
    this.name = "CommissionPlanValidationError";
  }
}

export interface SafeUserRef {
  id: string;
  firstName: string;
  lastName: string;
}

export interface SafeCommissionRuleResponse {
  id: string;
  commissionPlanId: string;
  name: string;
  description: string | null;
  calculationType: CommissionCalculationType;
  commissionValue: string;
  minimumAmount: string | null;
  maximumAmount: string | null;
  priority: number;
  conditions: Prisma.JsonValue | null;
  isActive: boolean;
  createdAt: Date;
  updatedAt: Date;
}

export interface SafeCommissionPlanListItem {
  id: string;
  planCode: string;
  name: string;
  description: string | null;
  status: CommissionPlanStatus;
  effectiveFrom: Date;
  effectiveTo: Date | null;
  ruleCount: number;
  createdAt: Date;
  updatedAt: Date;
}

export interface SafeCommissionPlanDetails extends SafeCommissionPlanListItem {
  deletedAt: Date | null;
  createdBy: SafeUserRef | null;
  updatedBy: SafeUserRef | null;
  rules: SafeCommissionRuleResponse[];
}

export function formatPlanCode(sequenceNumber: number): string {
  return `${PLAN_CODE_PREFIX}${String(sequenceNumber).padStart(PLAN_CODE_PAD, "0")}`;
}

export function parsePlanCodeSequence(code: string): number {
  if (!code.startsWith(PLAN_CODE_PREFIX)) {
    return 0;
  }
  const numericPart = code.slice(PLAN_CODE_PREFIX.length);
  if (!/^\d+$/.test(numericPart)) {
    return 0;
  }
  const parsed = Number.parseInt(numericPart, 10);
  return Number.isSafeInteger(parsed) && parsed > 0 ? parsed : 0;
}

function isUniqueViolation(error: unknown): boolean {
  return (
    typeof error === "object" &&
    error !== null &&
    "code" in error &&
    (error as { code?: string }).code === "P2002"
  );
}

async function generateNextPlanCode(
  tx: Prisma.TransactionClient,
  organizationId: string,
): Promise<string> {
  await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${`commission_plan_code:${organizationId}`}))`;

  const existing = await tx.commissionPlan.findMany({
    where: {
      organizationId,
      planCode: { startsWith: PLAN_CODE_PREFIX },
    },
    select: { planCode: true },
  });

  let maxSeq = 0;
  for (const row of existing) {
    const seq = parsePlanCodeSequence(row.planCode);
    if (seq > maxSeq) {
      maxSeq = seq;
    }
  }

  return formatPlanCode(maxSeq + 1);
}

function mapRuleResponse(rule: {
  id: string;
  commissionPlanId: string;
  name: string;
  description: string | null;
  calculationType: CommissionCalculationType;
  commissionValue: Prisma.Decimal;
  minimumAmount: Prisma.Decimal | null;
  maximumAmount: Prisma.Decimal | null;
  priority: number;
  conditions: Prisma.JsonValue | null;
  isActive: boolean;
  createdAt: Date;
  updatedAt: Date;
}): SafeCommissionRuleResponse {
  return {
    id: rule.id,
    commissionPlanId: rule.commissionPlanId,
    name: rule.name,
    description: rule.description,
    calculationType: rule.calculationType,
    commissionValue: rule.commissionValue.toFixed(4),
    minimumAmount: rule.minimumAmount ? rule.minimumAmount.toFixed(4) : null,
    maximumAmount: rule.maximumAmount ? rule.maximumAmount.toFixed(4) : null,
    priority: rule.priority,
    conditions: rule.conditions,
    isActive: rule.isActive,
    createdAt: rule.createdAt,
    updatedAt: rule.updatedAt,
  };
}

export async function createCommissionPlan(
  ctx: OrganizationContext,
  input: CreateCommissionPlanInput,
): Promise<SafeCommissionPlanDetails> {
  const scope = createTenantScope(ctx);
  const effectiveFrom = new Date(input.effectiveFrom);
  const effectiveTo = input.effectiveTo ? new Date(input.effectiveTo) : null;

  for (let attempt = 1; attempt <= MAX_CODE_GENERATION_ATTEMPTS; attempt += 1) {
    try {
      const created = await prisma.$transaction(async (tx) => {
        const planCode = await generateNextPlanCode(tx, scope.organizationId);
        return tx.commissionPlan.create({
          data: {
            organizationId: scope.organizationId,
            planCode,
            name: input.name,
            description: input.description ?? null,
            status: "DRAFT",
            effectiveFrom,
            effectiveTo,
            createdBy: ctx.userId,
            updatedBy: ctx.userId,
          },
          select: {
            id: true,
            planCode: true,
            name: true,
            description: true,
            status: true,
            effectiveFrom: true,
            effectiveTo: true,
            deletedAt: true,
            createdAt: true,
            updatedAt: true,
            createdByUser: {
              select: { id: true, firstName: true, lastName: true },
            },
            updatedByUser: {
              select: { id: true, firstName: true, lastName: true },
            },
          },
        });
      });

      return {
        id: created.id,
        planCode: created.planCode,
        name: created.name,
        description: created.description,
        status: created.status,
        effectiveFrom: created.effectiveFrom,
        effectiveTo: created.effectiveTo,
        ruleCount: 0,
        deletedAt: created.deletedAt,
        createdBy: created.createdByUser,
        updatedBy: created.updatedByUser,
        rules: [],
        createdAt: created.createdAt,
        updatedAt: created.updatedAt,
      };
    } catch (error) {
      if (isUniqueViolation(error) && attempt < MAX_CODE_GENERATION_ATTEMPTS) {
        continue;
      }
      if (isUniqueViolation(error)) {
        throw new CommissionPlanConflictError(
          "Unable to allocate a unique commission plan code after multiple attempts",
        );
      }
      throw error;
    }
  }

  throw new CommissionPlanConflictError(
    "Unable to allocate a unique commission plan code",
  );
}

export async function listCommissionPlans(
  ctx: OrganizationContext,
  query: ListCommissionPlansQuery,
): Promise<{
  items: SafeCommissionPlanListItem[];
  pagination: {
    page: number;
    limit: number;
    total: number;
    totalPages: number;
    hasNextPage: boolean;
    hasPreviousPage: boolean;
  };
}> {
  const scope = createTenantScope(ctx);
  const where: Prisma.CommissionPlanWhereInput = {
    organizationId: scope.organizationId,
  };

  if (query.status) {
    where.status = query.status;
  } else if (!query.includeArchived) {
    where.deletedAt = null;
  }

  if (query.search && query.search.length > 0) {
    where.OR = [
      { planCode: { contains: query.search, mode: "insensitive" } },
      { name: { contains: query.search, mode: "insensitive" } },
    ];
  }

  if (query.effectiveFrom) {
    where.effectiveFrom = { gte: new Date(query.effectiveFrom) };
  }

  if (query.effectiveTo) {
    where.AND = [
      {
        OR: [
          { effectiveTo: null },
          { effectiveTo: { lte: new Date(query.effectiveTo) } },
        ],
      },
    ];
  }

  const skip = (query.page - 1) * query.limit;
  const orderBy: Prisma.CommissionPlanOrderByWithRelationInput[] = [
    { [query.sortBy]: query.sortOrder },
    { id: query.sortOrder },
  ];

  const [rows, total] = await Promise.all([
    prisma.commissionPlan.findMany({
      where,
      skip,
      take: query.limit,
      orderBy,
      select: {
        id: true,
        planCode: true,
        name: true,
        description: true,
        status: true,
        effectiveFrom: true,
        effectiveTo: true,
        createdAt: true,
        updatedAt: true,
        _count: {
          select: { rules: true },
        },
      },
    }),
    prisma.commissionPlan.count({ where }),
  ]);

  const totalPages = total === 0 ? 0 : Math.ceil(total / query.limit);

  return {
    items: rows.map((row) => ({
      id: row.id,
      planCode: row.planCode,
      name: row.name,
      description: row.description,
      status: row.status,
      effectiveFrom: row.effectiveFrom,
      effectiveTo: row.effectiveTo,
      ruleCount: row._count.rules,
      createdAt: row.createdAt,
      updatedAt: row.updatedAt,
    })),
    pagination: {
      page: query.page,
      limit: query.limit,
      total,
      totalPages,
      hasNextPage: query.page < totalPages,
      hasPreviousPage: query.page > 1 && totalPages > 0,
    },
  };
}

export async function getCommissionPlanById(
  ctx: OrganizationContext,
  planId: string,
): Promise<SafeCommissionPlanDetails> {
  const scope = createTenantScope(ctx);

  const plan = await prisma.commissionPlan.findUnique({
    where: {
      id_organizationId: {
        id: planId,
        organizationId: scope.organizationId,
      },
    },
    select: {
      id: true,
      planCode: true,
      name: true,
      description: true,
      status: true,
      effectiveFrom: true,
      effectiveTo: true,
      deletedAt: true,
      createdAt: true,
      updatedAt: true,
      createdByUser: {
        select: { id: true, firstName: true, lastName: true },
      },
      updatedByUser: {
        select: { id: true, firstName: true, lastName: true },
      },
      rules: {
        orderBy: [{ priority: "asc" }, { id: "asc" }],
        select: {
          id: true,
          commissionPlanId: true,
          name: true,
          description: true,
          calculationType: true,
          commissionValue: true,
          minimumAmount: true,
          maximumAmount: true,
          priority: true,
          conditions: true,
          isActive: true,
          createdAt: true,
          updatedAt: true,
        },
      },
    },
  });

  if (!plan) {
    throw new TenantResourceNotFoundError("Commission plan not found");
  }

  return {
    id: plan.id,
    planCode: plan.planCode,
    name: plan.name,
    description: plan.description,
    status: plan.status,
    effectiveFrom: plan.effectiveFrom,
    effectiveTo: plan.effectiveTo,
    ruleCount: plan.rules.length,
    deletedAt: plan.deletedAt,
    createdBy: plan.createdByUser,
    updatedBy: plan.updatedByUser,
    rules: plan.rules.map(mapRuleResponse),
    createdAt: plan.createdAt,
    updatedAt: plan.updatedAt,
  };
}

export async function updateCommissionPlan(
  ctx: OrganizationContext,
  planId: string,
  input: UpdateCommissionPlanInput,
): Promise<SafeCommissionPlanDetails> {
  const scope = createTenantScope(ctx);

  await prisma.$transaction(async (tx) => {
    const existing = await tx.commissionPlan.findUnique({
      where: {
        id_organizationId: {
          id: planId,
          organizationId: scope.organizationId,
        },
      },
      select: {
        id: true,
        status: true,
        deletedAt: true,
        effectiveFrom: true,
        effectiveTo: true,
        _count: { select: { commissions: true } },
      },
    });

    if (!existing) {
      throw new TenantResourceNotFoundError("Commission plan not found");
    }

    if (existing.status === "ARCHIVED" || existing.deletedAt !== null) {
      throw new CommissionPlanConflictError(
        "Archived commission plans cannot be modified",
      );
    }

    const nextEffectiveFrom = input.effectiveFrom
      ? new Date(input.effectiveFrom)
      : existing.effectiveFrom;
    const nextEffectiveTo =
      input.effectiveTo !== undefined
        ? input.effectiveTo === null
          ? null
          : new Date(input.effectiveTo)
        : existing.effectiveTo;

    if (
      nextEffectiveTo !== null &&
      nextEffectiveTo.getTime() < nextEffectiveFrom.getTime()
    ) {
      throw new CommissionPlanValidationError(
        "effectiveTo must be on or after effectiveFrom",
      );
    }

    if (
      input.effectiveFrom !== undefined &&
      (existing.status === "ACTIVE" || existing._count.commissions > 0)
    ) {
      throw new CommissionPlanConflictError(
        "effectiveFrom cannot be modified on an active or referenced commission plan",
      );
    }

    await tx.commissionPlan.update({
      where: {
        id_organizationId: {
          id: planId,
          organizationId: scope.organizationId,
        },
      },
      data: {
        ...(input.name !== undefined ? { name: input.name } : {}),
        ...(input.description !== undefined
          ? { description: input.description }
          : {}),
        ...(input.effectiveFrom !== undefined
          ? { effectiveFrom: nextEffectiveFrom }
          : {}),
        ...(input.effectiveTo !== undefined
          ? { effectiveTo: nextEffectiveTo }
          : {}),
        updatedBy: ctx.userId,
      },
    });
  });

  return getCommissionPlanById(ctx, planId);
}

export async function updateCommissionPlanStatus(
  ctx: OrganizationContext,
  planId: string,
  input: UpdateCommissionPlanStatusInput,
): Promise<{
  plan: SafeCommissionPlanDetails;
  changed: boolean;
}> {
  const scope = createTenantScope(ctx);
  let changed = false;

  await prisma.$transaction(async (tx) => {
    const existing = await tx.commissionPlan.findUnique({
      where: {
        id_organizationId: {
          id: planId,
          organizationId: scope.organizationId,
        },
      },
      select: {
        id: true,
        status: true,
        effectiveFrom: true,
        effectiveTo: true,
        rules: {
          where: { isActive: true },
          select: { id: true },
        },
      },
    });

    if (!existing) {
      throw new TenantResourceNotFoundError("Commission plan not found");
    }

    if (existing.status === input.status) {
      return;
    }

    const allowed = ALLOWED_PLAN_TRANSITIONS[existing.status] ?? [];
    if (!allowed.includes(input.status)) {
      throw new CommissionPlanConflictError(
        `Invalid commission plan status transition from ${existing.status} to ${input.status}`,
      );
    }

    if (input.status === "ACTIVE") {
      if (existing.rules.length === 0) {
        throw new CommissionPlanConflictError(
          "Cannot activate a commission plan without at least one active rule",
        );
      }
      if (
        existing.effectiveTo !== null &&
        existing.effectiveTo.getTime() < existing.effectiveFrom.getTime()
      ) {
        throw new CommissionPlanValidationError(
          "Cannot activate a commission plan with invalid effective dates",
        );
      }
    }

    const updated = await tx.commissionPlan.updateMany({
      where: {
        id: planId,
        organizationId: scope.organizationId,
        status: existing.status,
      },
      data: {
        status: input.status,
        deletedAt: input.status === "ARCHIVED" ? new Date() : null,
        updatedBy: ctx.userId,
      },
    });

    if (updated.count === 0) {
      throw new CommissionPlanConflictError(
        "Commission plan status was modified concurrently; please retry",
      );
    }

    changed = true;
  });

  const plan = await getCommissionPlanById(ctx, planId);
  return { plan, changed };
}

export async function archiveCommissionPlan(
  ctx: OrganizationContext,
  planId: string,
): Promise<{
  plan: SafeCommissionPlanDetails;
  archived: boolean;
}> {
  const scope = createTenantScope(ctx);
  let archived = false;

  await prisma.$transaction(async (tx) => {
    const existing = await tx.commissionPlan.findUnique({
      where: {
        id_organizationId: {
          id: planId,
          organizationId: scope.organizationId,
        },
      },
      select: {
        id: true,
        status: true,
        deletedAt: true,
      },
    });

    if (!existing) {
      throw new TenantResourceNotFoundError("Commission plan not found");
    }

    if (existing.status === "ARCHIVED" && existing.deletedAt !== null) {
      return;
    }

    if (existing.status === "ACTIVE") {
      throw new CommissionPlanConflictError(
        "Deactivate an active commission plan before archiving it",
      );
    }

    await tx.commissionPlan.update({
      where: {
        id_organizationId: {
          id: planId,
          organizationId: scope.organizationId,
        },
      },
      data: {
        status: "ARCHIVED",
        deletedAt: new Date(),
        updatedBy: ctx.userId,
      },
    });

    archived = true;
  });

  const plan = await getCommissionPlanById(ctx, planId);
  return { plan, archived };
}

export async function listCommissionRules(
  ctx: OrganizationContext,
  planId: string,
): Promise<SafeCommissionRuleResponse[]> {
  const scope = createTenantScope(ctx);

  const plan = await prisma.commissionPlan.findUnique({
    where: {
      id_organizationId: {
        id: planId,
        organizationId: scope.organizationId,
      },
    },
    select: { id: true },
  });

  if (!plan) {
    throw new TenantResourceNotFoundError("Commission plan not found");
  }

  const rules = await prisma.commissionRule.findMany({
    where: {
      organizationId: scope.organizationId,
      commissionPlanId: planId,
    },
    orderBy: [{ priority: "asc" }, { id: "asc" }],
    select: {
      id: true,
      commissionPlanId: true,
      name: true,
      description: true,
      calculationType: true,
      commissionValue: true,
      minimumAmount: true,
      maximumAmount: true,
      priority: true,
      conditions: true,
      isActive: true,
      createdAt: true,
      updatedAt: true,
    },
  });

  return rules.map(mapRuleResponse);
}

export async function createCommissionRule(
  ctx: OrganizationContext,
  planId: string,
  input: CreateCommissionRuleInput,
): Promise<SafeCommissionRuleResponse> {
  const scope = createTenantScope(ctx);

  const rule = await prisma.$transaction(async (tx) => {
    const plan = await tx.commissionPlan.findUnique({
      where: {
        id_organizationId: {
          id: planId,
          organizationId: scope.organizationId,
        },
      },
      select: { id: true, status: true, deletedAt: true },
    });

    if (!plan) {
      throw new TenantResourceNotFoundError("Commission plan not found");
    }

    if (plan.status === "ARCHIVED" || plan.deletedAt !== null) {
      throw new CommissionPlanConflictError(
        "Cannot add rules to an archived commission plan",
      );
    }

    return tx.commissionRule.create({
      data: {
        organizationId: scope.organizationId,
        commissionPlanId: planId,
        name: input.name,
        description: input.description ?? null,
        calculationType: input.calculationType,
        commissionValue: input.commissionValue ?? "0.0000",
        minimumAmount: input.minimumAmount ?? null,
        maximumAmount: input.maximumAmount ?? null,
        priority: input.priority,
        conditions:
          input.conditions !== undefined && input.conditions !== null
            ? (input.conditions as Prisma.InputJsonValue)
            : undefined,
        isActive: true,
      },
      select: {
        id: true,
        commissionPlanId: true,
        name: true,
        description: true,
        calculationType: true,
        commissionValue: true,
        minimumAmount: true,
        maximumAmount: true,
        priority: true,
        conditions: true,
        isActive: true,
        createdAt: true,
        updatedAt: true,
      },
    });
  });

  return mapRuleResponse(rule);
}

export async function getCommissionRuleById(
  ctx: OrganizationContext,
  planId: string,
  ruleId: string,
): Promise<SafeCommissionRuleResponse> {
  const scope = createTenantScope(ctx);

  const rule = await prisma.commissionRule.findFirst({
    where: {
      id: ruleId,
      commissionPlanId: planId,
      organizationId: scope.organizationId,
    },
    select: {
      id: true,
      commissionPlanId: true,
      name: true,
      description: true,
      calculationType: true,
      commissionValue: true,
      minimumAmount: true,
      maximumAmount: true,
      priority: true,
      conditions: true,
      isActive: true,
      createdAt: true,
      updatedAt: true,
    },
  });

  if (!rule) {
    throw new TenantResourceNotFoundError("Commission rule not found");
  }

  return mapRuleResponse(rule);
}

export async function updateCommissionRule(
  ctx: OrganizationContext,
  planId: string,
  ruleId: string,
  input: UpdateCommissionRuleInput,
): Promise<SafeCommissionRuleResponse> {
  const scope = createTenantScope(ctx);

  const updated = await prisma.$transaction(async (tx) => {
    const existing = await tx.commissionRule.findFirst({
      where: {
        id: ruleId,
        commissionPlanId: planId,
        organizationId: scope.organizationId,
      },
      select: {
        id: true,
        calculationType: true,
        commissionValue: true,
        minimumAmount: true,
        maximumAmount: true,
        conditions: true,
        commissionPlan: {
          select: { status: true, deletedAt: true },
        },
        _count: {
          select: { commissions: true },
        },
      },
    });

    if (!existing) {
      throw new TenantResourceNotFoundError("Commission rule not found");
    }

    if (
      existing.commissionPlan.status === "ARCHIVED" ||
      existing.commissionPlan.deletedAt !== null
    ) {
      throw new CommissionPlanConflictError(
        "Cannot modify rules under an archived commission plan",
      );
    }

    const modifiesCalculation =
      input.calculationType !== undefined ||
      input.commissionValue !== undefined ||
      input.minimumAmount !== undefined ||
      input.maximumAmount !== undefined ||
      input.conditions !== undefined;

    if (modifiesCalculation && existing._count.commissions > 0) {
      throw new CommissionPlanConflictError(
        "Calculation parameters cannot be modified on a rule referenced by generated commissions; create a new rule instead",
      );
    }

    const nextCalculationType =
      input.calculationType ?? existing.calculationType;
    const nextCommissionValue =
      input.commissionValue ?? existing.commissionValue.toFixed(4);
    const nextMin =
      input.minimumAmount !== undefined
        ? input.minimumAmount
        : existing.minimumAmount?.toFixed(4) ?? null;
    const nextMax =
      input.maximumAmount !== undefined
        ? input.maximumAmount
        : existing.maximumAmount?.toFixed(4) ?? null;
    const nextConditions =
      input.conditions !== undefined ? input.conditions : existing.conditions;

    if (
      nextCalculationType === "PERCENTAGE" &&
      Number.parseFloat(nextCommissionValue) > 100
    ) {
      throw new CommissionPlanValidationError(
        "Percentage commissionValue cannot exceed 100.0000",
      );
    }

    if (nextCalculationType === "TIERED") {
      const condObj = nextConditions as { tiers?: unknown[] } | null;
      if (!condObj?.tiers || condObj.tiers.length === 0) {
        throw new CommissionPlanValidationError(
          "TIERED rules require conditions.tiers with at least one tier",
        );
      }
    }

    if (
      nextMin !== null &&
      nextMax !== null &&
      Number.parseFloat(nextMax) < Number.parseFloat(nextMin)
    ) {
      throw new CommissionPlanValidationError(
        "maximumAmount must be greater than or equal to minimumAmount",
      );
    }

    return tx.commissionRule.update({
      where: {
        id_organizationId: {
          id: ruleId,
          organizationId: scope.organizationId,
        },
      },
      data: {
        ...(input.name !== undefined ? { name: input.name } : {}),
        ...(input.description !== undefined
          ? { description: input.description }
          : {}),
        ...(input.calculationType !== undefined
          ? { calculationType: input.calculationType }
          : {}),
        ...(input.commissionValue !== undefined
          ? { commissionValue: input.commissionValue }
          : {}),
        ...(input.minimumAmount !== undefined
          ? { minimumAmount: input.minimumAmount }
          : {}),
        ...(input.maximumAmount !== undefined
          ? { maximumAmount: input.maximumAmount }
          : {}),
        ...(input.priority !== undefined ? { priority: input.priority } : {}),
        ...(input.conditions !== undefined
          ? {
              conditions:
                input.conditions === null
                  ? Prisma.JsonNull
                  : (input.conditions as Prisma.InputJsonValue),
            }
          : {}),
      },
      select: {
        id: true,
        commissionPlanId: true,
        name: true,
        description: true,
        calculationType: true,
        commissionValue: true,
        minimumAmount: true,
        maximumAmount: true,
        priority: true,
        conditions: true,
        isActive: true,
        createdAt: true,
        updatedAt: true,
      },
    });
  });

  return mapRuleResponse(updated);
}

export async function updateCommissionRuleStatus(
  ctx: OrganizationContext,
  planId: string,
  ruleId: string,
  input: UpdateCommissionRuleStatusInput,
): Promise<SafeCommissionRuleResponse> {
  const scope = createTenantScope(ctx);

  const updated = await prisma.$transaction(async (tx) => {
    const existing = await tx.commissionRule.findFirst({
      where: {
        id: ruleId,
        commissionPlanId: planId,
        organizationId: scope.organizationId,
      },
      select: {
        id: true,
        isActive: true,
        commissionPlan: {
          select: { status: true, deletedAt: true },
        },
      },
    });

    if (!existing) {
      throw new TenantResourceNotFoundError("Commission rule not found");
    }

    if (
      existing.commissionPlan.status === "ARCHIVED" ||
      existing.commissionPlan.deletedAt !== null
    ) {
      throw new CommissionPlanConflictError(
        "Cannot change rule status under an archived commission plan",
      );
    }

    if (existing.isActive === input.isActive) {
      return tx.commissionRule.findUniqueOrThrow({
        where: {
          id_organizationId: {
            id: ruleId,
            organizationId: scope.organizationId,
          },
        },
        select: {
          id: true,
          commissionPlanId: true,
          name: true,
          description: true,
          calculationType: true,
          commissionValue: true,
          minimumAmount: true,
          maximumAmount: true,
          priority: true,
          conditions: true,
          isActive: true,
          createdAt: true,
          updatedAt: true,
        },
      });
    }

    if (!input.isActive && existing.commissionPlan.status === "ACTIVE") {
      const otherActiveCount = await tx.commissionRule.count({
        where: {
          organizationId: scope.organizationId,
          commissionPlanId: planId,
          isActive: true,
          id: { not: ruleId },
        },
      });

      if (otherActiveCount === 0) {
        throw new CommissionPlanConflictError(
          "Cannot deactivate the last active rule of an active commission plan",
        );
      }
    }

    return tx.commissionRule.update({
      where: {
        id_organizationId: {
          id: ruleId,
          organizationId: scope.organizationId,
        },
      },
      data: {
        isActive: input.isActive,
      },
      select: {
        id: true,
        commissionPlanId: true,
        name: true,
        description: true,
        calculationType: true,
        commissionValue: true,
        minimumAmount: true,
        maximumAmount: true,
        priority: true,
        conditions: true,
        isActive: true,
        createdAt: true,
        updatedAt: true,
      },
    });
  });

  return mapRuleResponse(updated);
}

export async function archiveCommissionRule(
  ctx: OrganizationContext,
  planId: string,
  ruleId: string,
): Promise<SafeCommissionRuleResponse> {
  return updateCommissionRuleStatus(ctx, planId, ruleId, { isActive: false });
}
