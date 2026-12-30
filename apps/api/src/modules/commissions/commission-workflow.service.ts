import type { OrganizationContext } from "../../common/types/express.js";
import { Prisma } from "../../generated/prisma/client.js";
import type {
  CommissionAdjustmentStatus,
  CommissionAdjustmentType,
  CommissionCalculationType,
  CommissionSourceType,
  PartnerCommissionStatus,
  PartnerType,
} from "../../generated/prisma/enums.js";
import { prisma } from "../../infrastructure/database/prisma.js";
import {
  TenantResourceNotFoundError,
  createTenantScope,
} from "../../infrastructure/database/tenant-scope.js";
import type {
  ApproveAdjustmentInput,
  ApproveCommissionInput,
  CreateCommissionAdjustmentInput,
  HoldCommissionInput,
  ListPendingReviewQuery,
  RejectAdjustmentInput,
  RejectCommissionInput,
  ReleaseHoldCommissionInput,
  ReviewDecisionInput,
} from "./commission-workflow.schemas.js";

const Decimal = Prisma.Decimal;
const ZERO = new Decimal(0);
const ADJUSTMENT_REF_PREFIX = "ADJ-";
const ADJUSTMENT_REF_PAD = 6;
const MAX_REF_GENERATION_ATTEMPTS = 5;

export class CommissionWorkflowConflictError extends Error {
  public readonly statusCode = 409;

  constructor(message: string) {
    super(message);
    this.name = "CommissionWorkflowConflictError";
  }
}

export class CommissionWorkflowValidationError extends Error {
  public readonly statusCode = 400;

  constructor(message: string) {
    super(message);
    this.name = "CommissionWorkflowValidationError";
  }
}

export interface SafePartnerSummary {
  id: string;
  partnerCode: string;
  partnerType: PartnerType;
  firstName: string | null;
  lastName: string | null;
  businessName: string | null;
}

export interface SafeAdjustmentResponse {
  id: string;
  partnerCommissionId: string;
  adjustmentReference: string;
  adjustmentType: CommissionAdjustmentType;
  amount: string;
  reason: string;
  status: CommissionAdjustmentStatus;
  requestedBy: { id: string; firstName: string; lastName: string } | null;
  reviewedBy: { id: string; firstName: string; lastName: string } | null;
  reviewedAt: Date | null;
  createdAt: Date;
  updatedAt: Date;
}

export interface CommissionBalanceSummary {
  originalAmount: string;
  approvedAdditions: string;
  approvedDeductions: string;
  netCommissionAmount: string;
  paidAmount: string;
  remainingPayableAmount: string;
}

function formatAdjustmentReference(seq: number): string {
  return `${ADJUSTMENT_REF_PREFIX}${String(seq).padStart(ADJUSTMENT_REF_PAD, "0")}`;
}

function parseAdjustmentReferenceSequence(ref: string): number {
  if (!ref.startsWith(ADJUSTMENT_REF_PREFIX)) {
    return 0;
  }
  const numericPart = ref.slice(ADJUSTMENT_REF_PREFIX.length);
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

async function generateNextAdjustmentReference(
  tx: Prisma.TransactionClient,
  organizationId: string,
): Promise<string> {
  await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${`commission_adj_ref:${organizationId}`}))`;

  const existing = await tx.commissionAdjustment.findMany({
    where: {
      organizationId,
      adjustmentReference: { startsWith: ADJUSTMENT_REF_PREFIX },
    },
    select: { adjustmentReference: true },
  });

  let maxSeq = 0;
  for (const row of existing) {
    const seq = parseAdjustmentReferenceSequence(row.adjustmentReference);
    if (seq > maxSeq) {
      maxSeq = seq;
    }
  }

  return formatAdjustmentReference(maxSeq + 1);
}

function computeBalanceSummary(
  originalAmount: Prisma.Decimal,
  paidAmount: Prisma.Decimal,
  adjustments: Array<{
    adjustmentType: CommissionAdjustmentType;
    amount: Prisma.Decimal;
    status: CommissionAdjustmentStatus;
  }>,
): {
  summary: CommissionBalanceSummary;
  netDecimal: Prisma.Decimal;
} {
  let additions = ZERO;
  let deductions = ZERO;

  for (const adj of adjustments) {
    if (adj.status !== "APPROVED") {
      continue;
    }
    if (adj.adjustmentType === "ADDITION") {
      additions = additions.add(adj.amount);
    } else {
      deductions = deductions.add(adj.amount);
    }
  }

  const netDecimal = originalAmount.add(additions).sub(deductions);
  const remaining = netDecimal.sub(paidAmount);

  return {
    netDecimal,
    summary: {
      originalAmount: originalAmount.toFixed(4),
      approvedAdditions: additions.toFixed(4),
      approvedDeductions: deductions.toFixed(4),
      netCommissionAmount: netDecimal.toFixed(4),
      paidAmount: paidAmount.toFixed(4),
      remainingPayableAmount: remaining.toFixed(4),
    },
  };
}

function hasValidCalculationSnapshot(snapshot: unknown): boolean {
  if (typeof snapshot !== "object" || snapshot === null) {
    return false;
  }
  const obj = snapshot as Record<string, unknown>;
  return (
    typeof obj.calculationVersion === "string" &&
    typeof obj.calculationType === "string" &&
    typeof obj.commissionAmount === "string"
  );
}

export async function listPendingReviewCommissions(
  ctx: OrganizationContext,
  query: ListPendingReviewQuery,
) {
  const scope = createTenantScope(ctx);
  const where: Prisma.PartnerCommissionWhereInput = {
    organizationId: scope.organizationId,
    status: "PENDING_REVIEW",
    ...(query.partnerId ? { partnerId: query.partnerId } : {}),
  };

  const skip = (query.page - 1) * query.limit;
  const orderBy: Prisma.PartnerCommissionOrderByWithRelationInput[] = [
    { earnedAt: query.sortOrder },
    { id: query.sortOrder },
  ];

  const [rows, total] = await Promise.all([
    prisma.partnerCommission.findMany({
      where,
      skip,
      take: query.limit,
      orderBy,
      select: {
        id: true,
        commissionReference: true,
        sourceType: true,
        sourceReferenceId: true,
        sourceReferenceCode: true,
        baseAmount: true,
        commissionType: true,
        commissionRate: true,
        commissionAmount: true,
        currency: true,
        status: true,
        earnedAt: true,
        submittedAt: true,
        partner: {
          select: {
            id: true,
            partnerCode: true,
            partnerType: true,
            firstName: true,
            lastName: true,
            businessName: true,
          },
        },
        commissionPlan: {
          select: { id: true, planCode: true, name: true },
        },
        commissionRule: {
          select: { id: true, name: true, calculationType: true },
        },
      },
    }),
    prisma.partnerCommission.count({ where }),
  ]);

  const totalPages = total === 0 ? 0 : Math.ceil(total / query.limit);

  return {
    items: rows.map((row) => ({
      id: row.id,
      commissionReference: row.commissionReference,
      sourceType: row.sourceType,
      sourceReferenceId: row.sourceReferenceId,
      sourceReferenceCode: row.sourceReferenceCode,
      baseAmount: row.baseAmount.toFixed(4),
      commissionType: row.commissionType,
      commissionRate: row.commissionRate ? row.commissionRate.toFixed(4) : null,
      commissionAmount: row.commissionAmount.toFixed(4),
      currency: row.currency,
      status: row.status,
      earnedAt: row.earnedAt,
      submittedAt: row.submittedAt,
      partner: row.partner,
      commissionPlan: row.commissionPlan,
      commissionRule: row.commissionRule,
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

export async function getCommissionReviewDetails(
  ctx: OrganizationContext,
  commissionId: string,
) {
  const scope = createTenantScope(ctx);

  const commission = await prisma.partnerCommission.findUnique({
    where: {
      id_organizationId: {
        id: commissionId,
        organizationId: scope.organizationId,
      },
    },
    select: {
      id: true,
      commissionReference: true,
      sourceType: true,
      sourceReferenceId: true,
      sourceReferenceCode: true,
      baseAmount: true,
      commissionType: true,
      commissionRate: true,
      commissionAmount: true,
      paidAmount: true,
      currency: true,
      calculationSnapshot: true,
      status: true,
      earnedAt: true,
      submittedAt: true,
      reviewedAt: true,
      approvedAt: true,
      rejectedAt: true,
      rejectionReason: true,
      createdAt: true,
      updatedAt: true,
      partner: {
        select: {
          id: true,
          partnerCode: true,
          partnerType: true,
          firstName: true,
          lastName: true,
          businessName: true,
        },
      },
      commissionPlan: {
        select: { id: true, planCode: true, name: true, status: true },
      },
      commissionRule: {
        select: {
          id: true,
          name: true,
          calculationType: true,
          commissionValue: true,
        },
      },
      reviewedByUser: {
        select: { id: true, firstName: true, lastName: true },
      },
      approvedByUser: {
        select: { id: true, firstName: true, lastName: true },
      },
      rejectedByUser: {
        select: { id: true, firstName: true, lastName: true },
      },
      adjustments: {
        select: {
          adjustmentType: true,
          amount: true,
          status: true,
        },
      },
      statusHistory: {
        orderBy: [{ createdAt: "desc" }, { id: "desc" }],
        take: 20,
        select: {
          id: true,
          previousStatus: true,
          newStatus: true,
          reason: true,
          createdAt: true,
          changedByUser: {
            select: { id: true, firstName: true, lastName: true },
          },
        },
      },
    },
  });

  if (!commission) {
    throw new TenantResourceNotFoundError("Partner commission not found");
  }

  const { summary } = computeBalanceSummary(
    commission.commissionAmount,
    commission.paidAmount,
    commission.adjustments,
  );

  return {
    id: commission.id,
    commissionReference: commission.commissionReference,
    sourceType: commission.sourceType,
    sourceReferenceId: commission.sourceReferenceId,
    sourceReferenceCode: commission.sourceReferenceCode,
    baseAmount: commission.baseAmount.toFixed(4),
    commissionType: commission.commissionType,
    commissionRate: commission.commissionRate
      ? commission.commissionRate.toFixed(4)
      : null,
    commissionAmount: commission.commissionAmount.toFixed(4),
    paidAmount: commission.paidAmount.toFixed(4),
    balance: summary,
    currency: commission.currency,
    calculationSnapshot: commission.calculationSnapshot,
    status: commission.status,
    earnedAt: commission.earnedAt,
    submittedAt: commission.submittedAt,
    reviewedAt: commission.reviewedAt,
    reviewedBy: commission.reviewedByUser,
    approvedAt: commission.approvedAt,
    approvedBy: commission.approvedByUser,
    rejectedAt: commission.rejectedAt,
    rejectedBy: commission.rejectedByUser,
    rejectionReason: commission.rejectionReason,
    partner: commission.partner,
    commissionPlan: commission.commissionPlan,
    commissionRule: commission.commissionRule
      ? {
          id: commission.commissionRule.id,
          name: commission.commissionRule.name,
          calculationType: commission.commissionRule.calculationType,
          commissionValue: commission.commissionRule.commissionValue.toFixed(4),
        }
      : null,
    statusHistory: commission.statusHistory,
    createdAt: commission.createdAt,
    updatedAt: commission.updatedAt,
  };
}

export async function approveCommission(
  ctx: OrganizationContext,
  commissionId: string,
  input: ApproveCommissionInput,
) {
  const scope = createTenantScope(ctx);
  const now = new Date();

  await prisma.$transaction(async (tx) => {
    const existing = await tx.partnerCommission.findUnique({
      where: {
        id_organizationId: {
          id: commissionId,
          organizationId: scope.organizationId,
        },
      },
      select: {
        id: true,
        commissionReference: true,
        status: true,
        commissionAmount: true,
        calculationSnapshot: true,
      },
    });

    if (!existing) {
      throw new TenantResourceNotFoundError("Partner commission not found");
    }

    if (existing.status !== "PENDING_REVIEW") {
      throw new CommissionWorkflowConflictError(
        `Commission in status ${existing.status} cannot be approved; must be PENDING_REVIEW`,
      );
    }

    if (
      existing.commissionAmount.lt(ZERO) ||
      !hasValidCalculationSnapshot(existing.calculationSnapshot)
    ) {
      throw new CommissionWorkflowValidationError(
        "Commission has invalid financial data or missing calculation snapshot",
      );
    }

    const updated = await tx.partnerCommission.updateMany({
      where: {
        id: commissionId,
        organizationId: scope.organizationId,
        status: "PENDING_REVIEW",
      },
      data: {
        status: "APPROVED",
        reviewedAt: now,
        reviewedBy: ctx.userId,
        approvedAt: now,
        approvedBy: ctx.userId,
        updatedBy: ctx.userId,
      },
    });

    if (updated.count === 0) {
      throw new CommissionWorkflowConflictError(
        "Commission status changed concurrently; please retry",
      );
    }

    await tx.commissionStatusHistory.create({
      data: {
        organizationId: scope.organizationId,
        partnerCommissionId: commissionId,
        previousStatus: "PENDING_REVIEW",
        newStatus: "APPROVED",
        changedBy: ctx.userId,
        reason: input.remarks ?? "Commission approved",
      },
    });

    await tx.commissionActivity.create({
      data: {
        organizationId: scope.organizationId,
        partnerCommissionId: commissionId,
        actorUserId: ctx.userId,
        activityType: "COMMISSION_APPROVED",
        description: `Approved commission ${existing.commissionReference}`,
        metadata: input.remarks ? { remarks: input.remarks } : undefined,
      },
    });
  });

  return getCommissionReviewDetails(ctx, commissionId);
}

export async function rejectCommission(
  ctx: OrganizationContext,
  commissionId: string,
  input: RejectCommissionInput,
) {
  const scope = createTenantScope(ctx);
  const now = new Date();

  await prisma.$transaction(async (tx) => {
    const existing = await tx.partnerCommission.findUnique({
      where: {
        id_organizationId: {
          id: commissionId,
          organizationId: scope.organizationId,
        },
      },
      select: {
        id: true,
        commissionReference: true,
        status: true,
      },
    });

    if (!existing) {
      throw new TenantResourceNotFoundError("Partner commission not found");
    }

    if (existing.status !== "PENDING_REVIEW") {
      throw new CommissionWorkflowConflictError(
        `Commission in status ${existing.status} cannot be rejected; must be PENDING_REVIEW`,
      );
    }

    const updated = await tx.partnerCommission.updateMany({
      where: {
        id: commissionId,
        organizationId: scope.organizationId,
        status: "PENDING_REVIEW",
      },
      data: {
        status: "REJECTED",
        reviewedAt: now,
        reviewedBy: ctx.userId,
        rejectedAt: now,
        rejectedBy: ctx.userId,
        rejectionReason: input.reason,
        updatedBy: ctx.userId,
      },
    });

    if (updated.count === 0) {
      throw new CommissionWorkflowConflictError(
        "Commission status changed concurrently; please retry",
      );
    }

    await tx.commissionStatusHistory.create({
      data: {
        organizationId: scope.organizationId,
        partnerCommissionId: commissionId,
        previousStatus: "PENDING_REVIEW",
        newStatus: "REJECTED",
        changedBy: ctx.userId,
        reason: input.reason,
        metadata: input.remarks ? { remarks: input.remarks } : undefined,
      },
    });

    await tx.commissionActivity.create({
      data: {
        organizationId: scope.organizationId,
        partnerCommissionId: commissionId,
        actorUserId: ctx.userId,
        activityType: "COMMISSION_REJECTED",
        description: `Rejected commission ${existing.commissionReference}`,
        metadata: { reason: input.reason },
      },
    });
  });

  return getCommissionReviewDetails(ctx, commissionId);
}

export async function holdCommission(
  ctx: OrganizationContext,
  commissionId: string,
  input: HoldCommissionInput,
) {
  const scope = createTenantScope(ctx);
  const now = new Date();

  await prisma.$transaction(async (tx) => {
    const existing = await tx.partnerCommission.findUnique({
      where: {
        id_organizationId: {
          id: commissionId,
          organizationId: scope.organizationId,
        },
      },
      select: {
        id: true,
        commissionReference: true,
        status: true,
      },
    });

    if (!existing) {
      throw new TenantResourceNotFoundError("Partner commission not found");
    }

    if (existing.status !== "PENDING_REVIEW") {
      throw new CommissionWorkflowConflictError(
        `Commission in status ${existing.status} cannot be placed on hold; must be PENDING_REVIEW`,
      );
    }

    const updated = await tx.partnerCommission.updateMany({
      where: {
        id: commissionId,
        organizationId: scope.organizationId,
        status: "PENDING_REVIEW",
      },
      data: {
        status: "ON_HOLD",
        reviewedAt: now,
        reviewedBy: ctx.userId,
        updatedBy: ctx.userId,
      },
    });

    if (updated.count === 0) {
      throw new CommissionWorkflowConflictError(
        "Commission status changed concurrently; please retry",
      );
    }

    await tx.commissionStatusHistory.create({
      data: {
        organizationId: scope.organizationId,
        partnerCommissionId: commissionId,
        previousStatus: "PENDING_REVIEW",
        newStatus: "ON_HOLD",
        changedBy: ctx.userId,
        reason: input.reason,
      },
    });

    await tx.commissionActivity.create({
      data: {
        organizationId: scope.organizationId,
        partnerCommissionId: commissionId,
        actorUserId: ctx.userId,
        activityType: "COMMISSION_PUT_ON_HOLD",
        description: `Placed commission ${existing.commissionReference} on hold`,
        metadata: { reason: input.reason },
      },
    });
  });

  return getCommissionReviewDetails(ctx, commissionId);
}

export async function releaseCommissionHold(
  ctx: OrganizationContext,
  commissionId: string,
  input: ReleaseHoldCommissionInput,
) {
  const scope = createTenantScope(ctx);

  await prisma.$transaction(async (tx) => {
    const existing = await tx.partnerCommission.findUnique({
      where: {
        id_organizationId: {
          id: commissionId,
          organizationId: scope.organizationId,
        },
      },
      select: {
        id: true,
        commissionReference: true,
        status: true,
      },
    });

    if (!existing) {
      throw new TenantResourceNotFoundError("Partner commission not found");
    }

    if (existing.status !== "ON_HOLD") {
      throw new CommissionWorkflowConflictError(
        `Commission in status ${existing.status} is not on hold`,
      );
    }

    const updated = await tx.partnerCommission.updateMany({
      where: {
        id: commissionId,
        organizationId: scope.organizationId,
        status: "ON_HOLD",
      },
      data: {
        status: "PENDING_REVIEW",
        updatedBy: ctx.userId,
      },
    });

    if (updated.count === 0) {
      throw new CommissionWorkflowConflictError(
        "Commission status changed concurrently; please retry",
      );
    }

    await tx.commissionStatusHistory.create({
      data: {
        organizationId: scope.organizationId,
        partnerCommissionId: commissionId,
        previousStatus: "ON_HOLD",
        newStatus: "PENDING_REVIEW",
        changedBy: ctx.userId,
        reason: input.remarks ?? "Hold released back to pending review",
      },
    });

    await tx.commissionActivity.create({
      data: {
        organizationId: scope.organizationId,
        partnerCommissionId: commissionId,
        actorUserId: ctx.userId,
        activityType: "COMMISSION_RELEASED",
        description: `Released hold on commission ${existing.commissionReference}`,
        metadata: input.remarks ? { remarks: input.remarks } : undefined,
      },
    });
  });

  return getCommissionReviewDetails(ctx, commissionId);
}

export async function recordCommissionReviewDecision(
  ctx: OrganizationContext,
  commissionId: string,
  input: ReviewDecisionInput,
) {
  if (input.decision === "APPROVE") {
    return approveCommission(ctx, commissionId, { remarks: input.remarks });
  }
  if (input.decision === "REJECT") {
    return rejectCommission(ctx, commissionId, {
      reason: input.reason!,
      remarks: input.remarks,
    });
  }
  return holdCommission(ctx, commissionId, { reason: input.reason! });
}

function mapAdjustmentResponse(adj: {
  id: string;
  partnerCommissionId: string;
  adjustmentReference: string;
  adjustmentType: CommissionAdjustmentType;
  amount: Prisma.Decimal;
  reason: string;
  status: CommissionAdjustmentStatus;
  requestedByUser: { id: string; firstName: string; lastName: string } | null;
  reviewedByUser: { id: string; firstName: string; lastName: string } | null;
  reviewedAt: Date | null;
  createdAt: Date;
  updatedAt: Date;
}): SafeAdjustmentResponse {
  return {
    id: adj.id,
    partnerCommissionId: adj.partnerCommissionId,
    adjustmentReference: adj.adjustmentReference,
    adjustmentType: adj.adjustmentType,
    amount: adj.amount.toFixed(4),
    reason: adj.reason,
    status: adj.status,
    requestedBy: adj.requestedByUser,
    reviewedBy: adj.reviewedByUser,
    reviewedAt: adj.reviewedAt,
    createdAt: adj.createdAt,
    updatedAt: adj.updatedAt,
  };
}

export async function createCommissionAdjustment(
  ctx: OrganizationContext,
  commissionId: string,
  input: CreateCommissionAdjustmentInput,
): Promise<SafeAdjustmentResponse> {
  const scope = createTenantScope(ctx);
  const amount = new Decimal(input.amount);

  if (!amount.isFinite() || amount.lte(ZERO)) {
    throw new CommissionWorkflowValidationError(
      "Adjustment amount must be greater than zero",
    );
  }

  for (let attempt = 1; attempt <= MAX_REF_GENERATION_ATTEMPTS; attempt += 1) {
    try {
      const created = await prisma.$transaction(async (tx) => {
        const commission = await tx.partnerCommission.findUnique({
          where: {
            id_organizationId: {
              id: commissionId,
              organizationId: scope.organizationId,
            },
          },
          select: {
            id: true,
            commissionReference: true,
            status: true,
          },
        });

        if (!commission) {
          throw new TenantResourceNotFoundError("Partner commission not found");
        }

        if (
          commission.status !== "APPROVED" &&
          commission.status !== "PARTIALLY_PAID"
        ) {
          throw new CommissionWorkflowConflictError(
            `Adjustments are only permitted on APPROVED or PARTIALLY_PAID commissions (current: ${commission.status})`,
          );
        }

        const adjustmentReference = await generateNextAdjustmentReference(
          tx,
          scope.organizationId,
        );

        const adjustment = await tx.commissionAdjustment.create({
          data: {
            organizationId: scope.organizationId,
            partnerCommissionId: commission.id,
            adjustmentReference,
            adjustmentType: input.adjustmentType,
            amount: amount.toFixed(4),
            reason: input.reason,
            status: "PENDING",
            requestedBy: ctx.userId,
          },
          select: {
            id: true,
            partnerCommissionId: true,
            adjustmentReference: true,
            adjustmentType: true,
            amount: true,
            reason: true,
            status: true,
            reviewedAt: true,
            createdAt: true,
            updatedAt: true,
            requestedByUser: {
              select: { id: true, firstName: true, lastName: true },
            },
            reviewedByUser: {
              select: { id: true, firstName: true, lastName: true },
            },
          },
        });

        await tx.commissionActivity.create({
          data: {
            organizationId: scope.organizationId,
            partnerCommissionId: commission.id,
            actorUserId: ctx.userId,
            activityType: "COMMISSION_ADJUSTMENT_REQUESTED",
            description: `Requested ${input.adjustmentType} adjustment ${adjustmentReference} on ${commission.commissionReference}`,
            metadata: {
              adjustmentReference,
              adjustmentType: input.adjustmentType,
              amount: amount.toFixed(4),
            },
          },
        });

        return adjustment;
      });

      return mapAdjustmentResponse(created);
    } catch (error) {
      if (isUniqueViolation(error) && attempt < MAX_REF_GENERATION_ATTEMPTS) {
        continue;
      }
      if (isUniqueViolation(error)) {
        throw new CommissionWorkflowConflictError(
          "Unable to allocate a unique adjustment reference",
        );
      }
      throw error;
    }
  }

  throw new CommissionWorkflowConflictError(
    "Unable to allocate a unique adjustment reference",
  );
}

export async function listCommissionAdjustments(
  ctx: OrganizationContext,
  commissionId: string,
) {
  const scope = createTenantScope(ctx);

  const commission = await prisma.partnerCommission.findUnique({
    where: {
      id_organizationId: {
        id: commissionId,
        organizationId: scope.organizationId,
      },
    },
    select: {
      id: true,
      commissionAmount: true,
      paidAmount: true,
      adjustments: {
        orderBy: [{ createdAt: "desc" }, { id: "desc" }],
        select: {
          id: true,
          partnerCommissionId: true,
          adjustmentReference: true,
          adjustmentType: true,
          amount: true,
          reason: true,
          status: true,
          reviewedAt: true,
          createdAt: true,
          updatedAt: true,
          requestedByUser: {
            select: { id: true, firstName: true, lastName: true },
          },
          reviewedByUser: {
            select: { id: true, firstName: true, lastName: true },
          },
        },
      },
    },
  });

  if (!commission) {
    throw new TenantResourceNotFoundError("Partner commission not found");
  }

  const { summary } = computeBalanceSummary(
    commission.commissionAmount,
    commission.paidAmount,
    commission.adjustments,
  );

  return {
    balance: summary,
    items: commission.adjustments.map(mapAdjustmentResponse),
  };
}

export async function getCommissionAdjustmentById(
  ctx: OrganizationContext,
  commissionId: string,
  adjustmentId: string,
): Promise<SafeAdjustmentResponse> {
  const scope = createTenantScope(ctx);

  const adjustment = await prisma.commissionAdjustment.findFirst({
    where: {
      id: adjustmentId,
      partnerCommissionId: commissionId,
      organizationId: scope.organizationId,
    },
    select: {
      id: true,
      partnerCommissionId: true,
      adjustmentReference: true,
      adjustmentType: true,
      amount: true,
      reason: true,
      status: true,
      reviewedAt: true,
      createdAt: true,
      updatedAt: true,
      requestedByUser: {
        select: { id: true, firstName: true, lastName: true },
      },
      reviewedByUser: {
        select: { id: true, firstName: true, lastName: true },
      },
    },
  });

  if (!adjustment) {
    throw new TenantResourceNotFoundError("Commission adjustment not found");
  }

  return mapAdjustmentResponse(adjustment);
}

export async function approveCommissionAdjustment(
  ctx: OrganizationContext,
  commissionId: string,
  adjustmentId: string,
  input: ApproveAdjustmentInput,
): Promise<SafeAdjustmentResponse> {
  const scope = createTenantScope(ctx);
  const now = new Date();

  await prisma.$transaction(async (tx) => {
    const adjustment = await tx.commissionAdjustment.findFirst({
      where: {
        id: adjustmentId,
        partnerCommissionId: commissionId,
        organizationId: scope.organizationId,
      },
      select: {
        id: true,
        adjustmentReference: true,
        adjustmentType: true,
        amount: true,
        status: true,
      },
    });

    if (!adjustment) {
      throw new TenantResourceNotFoundError("Commission adjustment not found");
    }

    if (adjustment.status !== "PENDING") {
      throw new CommissionWorkflowConflictError(
        `Adjustment in status ${adjustment.status} cannot be approved`,
      );
    }

    const commission = await tx.partnerCommission.findUnique({
      where: {
        id_organizationId: {
          id: commissionId,
          organizationId: scope.organizationId,
        },
      },
      select: {
        id: true,
        commissionReference: true,
        status: true,
        commissionAmount: true,
        paidAmount: true,
        adjustments: {
          where: { status: "APPROVED" },
          select: {
            adjustmentType: true,
            amount: true,
            status: true,
          },
        },
      },
    });

    if (!commission) {
      throw new TenantResourceNotFoundError("Partner commission not found");
    }

    if (
      commission.status !== "APPROVED" &&
      commission.status !== "PARTIALLY_PAID"
    ) {
      throw new CommissionWorkflowConflictError(
        `Cannot approve adjustment on commission in status ${commission.status}`,
      );
    }

    // Simulate post-adjustment balance to guarantee non-negative and >= paidAmount
    const simulatedAdjustments = [
      ...commission.adjustments,
      {
        adjustmentType: adjustment.adjustmentType,
        amount: adjustment.amount,
        status: "APPROVED" as const,
      },
    ];
    const { netDecimal } = computeBalanceSummary(
      commission.commissionAmount,
      commission.paidAmount,
      simulatedAdjustments,
    );

    if (netDecimal.lt(ZERO)) {
      throw new CommissionWorkflowConflictError(
        "Adjustment would result in a negative net commission balance",
      );
    }

    if (netDecimal.lt(commission.paidAmount)) {
      throw new CommissionWorkflowConflictError(
        "Adjustment would reduce net commission below already paidAmount",
      );
    }

    const updated = await tx.commissionAdjustment.updateMany({
      where: {
        id: adjustmentId,
        partnerCommissionId: commissionId,
        organizationId: scope.organizationId,
        status: "PENDING",
      },
      data: {
        status: "APPROVED",
        reviewedBy: ctx.userId,
        reviewedAt: now,
      },
    });

    if (updated.count === 0) {
      throw new CommissionWorkflowConflictError(
        "Adjustment status changed concurrently; please retry",
      );
    }

    await tx.commissionActivity.create({
      data: {
        organizationId: scope.organizationId,
        partnerCommissionId: commission.id,
        actorUserId: ctx.userId,
        activityType: "COMMISSION_ADJUSTMENT_APPROVED",
        description: `Approved adjustment ${adjustment.adjustmentReference} on ${commission.commissionReference}`,
        metadata: {
          adjustmentReference: adjustment.adjustmentReference,
          adjustmentType: adjustment.adjustmentType,
          amount: adjustment.amount.toFixed(4),
          ...(input.remarks ? { remarks: input.remarks } : {}),
        },
      },
    });
  });

  return getCommissionAdjustmentById(ctx, commissionId, adjustmentId);
}

export async function rejectCommissionAdjustment(
  ctx: OrganizationContext,
  commissionId: string,
  adjustmentId: string,
  input: RejectAdjustmentInput,
): Promise<SafeAdjustmentResponse> {
  const scope = createTenantScope(ctx);
  const now = new Date();

  await prisma.$transaction(async (tx) => {
    const adjustment = await tx.commissionAdjustment.findFirst({
      where: {
        id: adjustmentId,
        partnerCommissionId: commissionId,
        organizationId: scope.organizationId,
      },
      select: {
        id: true,
        adjustmentReference: true,
        status: true,
      },
    });

    if (!adjustment) {
      throw new TenantResourceNotFoundError("Commission adjustment not found");
    }

    if (adjustment.status !== "PENDING") {
      throw new CommissionWorkflowConflictError(
        `Adjustment in status ${adjustment.status} cannot be rejected`,
      );
    }

    const updated = await tx.commissionAdjustment.updateMany({
      where: {
        id: adjustmentId,
        partnerCommissionId: commissionId,
        organizationId: scope.organizationId,
        status: "PENDING",
      },
      data: {
        status: "REJECTED",
        reviewedBy: ctx.userId,
        reviewedAt: now,
      },
    });

    if (updated.count === 0) {
      throw new CommissionWorkflowConflictError(
        "Adjustment status changed concurrently; please retry",
      );
    }

    await tx.commissionActivity.create({
      data: {
        organizationId: scope.organizationId,
        partnerCommissionId: commissionId,
        actorUserId: ctx.userId,
        activityType: "COMMISSION_ADJUSTMENT_REJECTED",
        description: `Rejected adjustment ${adjustment.adjustmentReference}`,
        metadata: {
          adjustmentReference: adjustment.adjustmentReference,
          reason: input.reason,
        },
      },
    });
  });

  return getCommissionAdjustmentById(ctx, commissionId, adjustmentId);
}
