import type { OrganizationContext } from "../../common/types/express.js";
import { Prisma } from "../../generated/prisma/client.js";
import type { PartnerCommissionStatus } from "../../generated/prisma/enums.js";
import { prisma } from "../../infrastructure/database/prisma.js";
import {
  TenantResourceNotFoundError,
  createTenantScope,
} from "../../infrastructure/database/tenant-scope.js";
import type {
  CommissionSummaryQuery,
  ListCommissionActivitiesQuery,
  ListCommissionHistoryQuery,
  ListCommissionsQuery,
} from "./commission-read.schemas.js";

const Decimal = Prisma.Decimal;
const ZERO = new Decimal(0);

function formatPartnerName(partner: {
  partnerType: string;
  firstName: string | null;
  lastName: string | null;
  businessName: string | null;
}): string {
  if (partner.partnerType === "BUSINESS" && partner.businessName) {
    return partner.businessName;
  }
  const full = [partner.firstName, partner.lastName]
    .filter((v): v is string => Boolean(v && v.trim()))
    .join(" ");
  return full || partner.businessName || "Unknown Partner";
}

export async function listCommissions(
  ctx: OrganizationContext,
  query: ListCommissionsQuery,
) {
  const scope = createTenantScope(ctx);
  const where: Prisma.PartnerCommissionWhereInput = {
    organizationId: scope.organizationId,
  };

  if (query.partnerId) {
    where.partnerId = query.partnerId;
  }
  if (query.commissionPlanId) {
    where.commissionPlanId = query.commissionPlanId;
  }
  if (query.status) {
    where.status = query.status;
  }
  if (query.calculationType) {
    where.commissionType = query.calculationType;
  }
  if (query.sourceType) {
    where.sourceType = query.sourceType;
  }
  if (query.currency) {
    where.currency = query.currency;
  }

  if (query.minAmount || query.maxAmount) {
    where.commissionAmount = {
      ...(query.minAmount ? { gte: query.minAmount } : {}),
      ...(query.maxAmount ? { lte: query.maxAmount } : {}),
    };
  }

  if (query.startDate || query.endDate) {
    where.earnedAt = {
      ...(query.startDate ? { gte: new Date(query.startDate) } : {}),
      ...(query.endDate ? { lte: new Date(query.endDate) } : {}),
    };
  }

  if (query.search && query.search.length > 0) {
    where.OR = [
      { commissionReference: { contains: query.search, mode: "insensitive" } },
      { sourceReferenceId: { contains: query.search, mode: "insensitive" } },
      { sourceReferenceCode: { contains: query.search, mode: "insensitive" } },
      {
        partner: {
          is: {
            organizationId: scope.organizationId,
            OR: [
              { partnerCode: { contains: query.search, mode: "insensitive" } },
              { businessName: { contains: query.search, mode: "insensitive" } },
              { firstName: { contains: query.search, mode: "insensitive" } },
              { lastName: { contains: query.search, mode: "insensitive" } },
            ],
          },
        },
      },
    ];
  }

  const skip = (query.page - 1) * query.limit;
  const orderBy: Prisma.PartnerCommissionOrderByWithRelationInput[] = [
    { [query.sortBy]: query.sortOrder },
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
        paidAmount: true,
        currency: true,
        status: true,
        earnedAt: true,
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
      partner: {
        id: row.partner.id,
        partnerCode: row.partner.partnerCode,
        partnerType: row.partner.partnerType,
        name: formatPartnerName(row.partner),
      },
      baseAmount: row.baseAmount.toFixed(4),
      commissionType: row.commissionType,
      commissionRate: row.commissionRate ? row.commissionRate.toFixed(4) : null,
      commissionAmount: row.commissionAmount.toFixed(4),
      paidAmount: row.paidAmount.toFixed(4),
      currency: row.currency,
      status: row.status,
      earnedAt: row.earnedAt,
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

export async function getCommissionDetails(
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
        select: {
          id: true,
          planCode: true,
          name: true,
          status: true,
        },
      },
      commissionRule: {
        select: {
          id: true,
          name: true,
          calculationType: true,
          commissionValue: true,
          priority: true,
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
        where: { status: "APPROVED" },
        select: {
          adjustmentType: true,
          amount: true,
        },
      },
    },
  });

  if (!commission) {
    throw new TenantResourceNotFoundError("Partner commission not found");
  }

  let approvedAdditions = ZERO;
  let approvedDeductions = ZERO;
  let approvedReversals = ZERO;

  for (const adj of commission.adjustments) {
    if (adj.adjustmentType === "ADDITION") {
      approvedAdditions = approvedAdditions.add(adj.amount);
    } else if (adj.adjustmentType === "DEDUCTION") {
      approvedDeductions = approvedDeductions.add(adj.amount);
    } else if (adj.adjustmentType === "REVERSAL") {
      approvedReversals = approvedReversals.add(adj.amount);
    }
  }

  const effectiveAdjustedAmount = commission.commissionAmount
    .add(approvedAdditions)
    .sub(approvedDeductions)
    .sub(approvedReversals);
  const remainingPayableAmount = effectiveAdjustedAmount.sub(
    commission.paidAmount,
  );

  const snapshotObj =
    typeof commission.calculationSnapshot === "object" &&
    commission.calculationSnapshot !== null
      ? (commission.calculationSnapshot as Record<string, unknown>)
      : {};

  return {
    id: commission.id,
    commissionReference: commission.commissionReference,
    sourceType: commission.sourceType,
    sourceReferenceId: commission.sourceReferenceId,
    sourceReferenceCode: commission.sourceReferenceCode,
    status: commission.status,
    earnedAt: commission.earnedAt,
    createdAt: commission.createdAt,
    updatedAt: commission.updatedAt,
    partner: {
      id: commission.partner.id,
      partnerCode: commission.partner.partnerCode,
      partnerType: commission.partner.partnerType,
      name: formatPartnerName(commission.partner),
    },
    calculation: {
      baseAmount: commission.baseAmount.toFixed(4),
      commissionType: commission.commissionType,
      commissionRate: commission.commissionRate
        ? commission.commissionRate.toFixed(4)
        : null,
      commissionAmount: commission.commissionAmount.toFixed(4),
      currency: commission.currency,
      calculationVersion:
        typeof snapshotObj.calculationVersion === "string"
          ? snapshotObj.calculationVersion
          : null,
      calculationSnapshot: commission.calculationSnapshot,
    },
    plan: commission.commissionPlan,
    rule: commission.commissionRule
      ? {
          id: commission.commissionRule.id,
          name: commission.commissionRule.name,
          calculationType: commission.commissionRule.calculationType,
          commissionValue: commission.commissionRule.commissionValue.toFixed(4),
          priority: commission.commissionRule.priority,
        }
      : null,
    review: {
      submittedAt: commission.submittedAt,
      reviewedAt: commission.reviewedAt,
      reviewedBy: commission.reviewedByUser,
      approvedAt: commission.approvedAt,
      approvedBy: commission.approvedByUser,
      rejectedAt: commission.rejectedAt,
      rejectedBy: commission.rejectedByUser,
      rejectionReason: commission.rejectionReason,
    },
    adjustmentSummary: {
      originalCommissionAmount: commission.commissionAmount.toFixed(4),
      approvedAdditions: approvedAdditions.toFixed(4),
      approvedDeductions: approvedDeductions.toFixed(4),
      approvedReversals: approvedReversals.toFixed(4),
      effectiveAdjustedAmount: effectiveAdjustedAmount.toFixed(4),
      paidAmount: commission.paidAmount.toFixed(4),
      remainingPayableAmount: remainingPayableAmount.toFixed(4),
    },
    payouts: [],
    payoutIntegrationStatus: "NOT_IMPLEMENTED",
  };
}

export async function listCommissionStatusHistory(
  ctx: OrganizationContext,
  commissionId: string,
  query: ListCommissionHistoryQuery,
) {
  const scope = createTenantScope(ctx);

  const commission = await prisma.partnerCommission.findUnique({
    where: {
      id_organizationId: {
        id: commissionId,
        organizationId: scope.organizationId,
      },
    },
    select: { id: true },
  });

  if (!commission) {
    throw new TenantResourceNotFoundError("Partner commission not found");
  }

  const where: Prisma.CommissionStatusHistoryWhereInput = {
    organizationId: scope.organizationId,
    partnerCommissionId: commissionId,
  };

  const skip = (query.page - 1) * query.limit;
  const [rows, total] = await Promise.all([
    prisma.commissionStatusHistory.findMany({
      where,
      skip,
      take: query.limit,
      orderBy: [{ createdAt: query.sortOrder }, { id: query.sortOrder }],
      select: {
        id: true,
        previousStatus: true,
        newStatus: true,
        reason: true,
        changedBy: true,
        metadata: true,
        createdAt: true,
        changedByUser: {
          select: { id: true, firstName: true, lastName: true },
        },
      },
    }),
    prisma.commissionStatusHistory.count({ where }),
  ]);

  const totalPages = total === 0 ? 0 : Math.ceil(total / query.limit);

  return {
    items: rows.map((row) => ({
      id: row.id,
      previousStatus: row.previousStatus,
      newStatus: row.newStatus,
      reason: row.reason,
      changedBy: row.changedBy,
      changedByName: row.changedByUser
        ? `${row.changedByUser.firstName} ${row.changedByUser.lastName}`
        : null,
      metadata: row.metadata,
      createdAt: row.createdAt,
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

export async function listCommissionActivities(
  ctx: OrganizationContext,
  commissionId: string,
  query: ListCommissionActivitiesQuery,
) {
  const scope = createTenantScope(ctx);

  const commission = await prisma.partnerCommission.findUnique({
    where: {
      id_organizationId: {
        id: commissionId,
        organizationId: scope.organizationId,
      },
    },
    select: { id: true },
  });

  if (!commission) {
    throw new TenantResourceNotFoundError("Partner commission not found");
  }

  const where: Prisma.CommissionActivityWhereInput = {
    organizationId: scope.organizationId,
    partnerCommissionId: commissionId,
    ...(query.activityType ? { activityType: query.activityType } : {}),
  };

  const skip = (query.page - 1) * query.limit;
  const [rows, total] = await Promise.all([
    prisma.commissionActivity.findMany({
      where,
      skip,
      take: query.limit,
      orderBy: [{ createdAt: query.sortOrder }, { id: query.sortOrder }],
      select: {
        id: true,
        activityType: true,
        description: true,
        metadata: true,
        createdAt: true,
        actorUser: {
          select: { id: true, firstName: true, lastName: true },
        },
      },
    }),
    prisma.commissionActivity.count({ where }),
  ]);

  const totalPages = total === 0 ? 0 : Math.ceil(total / query.limit);

  return {
    items: rows.map((row) => ({
      id: row.id,
      activityType: row.activityType,
      description: row.description,
      metadata: row.metadata,
      actor: row.actorUser,
      createdAt: row.createdAt,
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

export async function getCommissionSummary(
  ctx: OrganizationContext,
  query: CommissionSummaryQuery,
) {
  const scope = createTenantScope(ctx);
  const where: Prisma.PartnerCommissionWhereInput = {
    organizationId: scope.organizationId,
    ...(query.partnerId ? { partnerId: query.partnerId } : {}),
    ...(query.currency ? { currency: query.currency } : {}),
    ...(query.startDate || query.endDate
      ? {
          earnedAt: {
            ...(query.startDate ? { gte: new Date(query.startDate) } : {}),
            ...(query.endDate ? { lte: new Date(query.endDate) } : {}),
          },
        }
      : {}),
  };

  const rows = await prisma.partnerCommission.findMany({
    where,
    select: {
      status: true,
      currency: true,
      commissionAmount: true,
      paidAmount: true,
      adjustments: {
        where: { status: "APPROVED" },
        select: {
          adjustmentType: true,
          amount: true,
        },
      },
    },
  });

  const counts: Record<PartnerCommissionStatus, number> = {
    DRAFT: 0,
    PENDING_REVIEW: 0,
    APPROVED: 0,
    REJECTED: 0,
    ON_HOLD: 0,
    PARTIALLY_PAID: 0,
    PAID: 0,
    CANCELLED: 0,
  };

  const byCurrency = new Map<
    string,
    {
      totalCalculatedAmount: Prisma.Decimal;
      totalPendingAmount: Prisma.Decimal;
      totalApprovedOriginalAmount: Prisma.Decimal;
      totalApprovedAdjustmentsNet: Prisma.Decimal;
      totalEffectiveApprovedAmount: Prisma.Decimal;
      totalPaidAmount: Prisma.Decimal;
    }
  >();

  const getBucket = (currency: string) => {
    let bucket = byCurrency.get(currency);
    if (!bucket) {
      bucket = {
        totalCalculatedAmount: ZERO,
        totalPendingAmount: ZERO,
        totalApprovedOriginalAmount: ZERO,
        totalApprovedAdjustmentsNet: ZERO,
        totalEffectiveApprovedAmount: ZERO,
        totalPaidAmount: ZERO,
      };
      byCurrency.set(currency, bucket);
    }
    return bucket;
  };

  for (const row of rows) {
    counts[row.status] += 1;

    // Exclude CANCELLED commissions from monetary totals
    if (row.status === "CANCELLED") {
      continue;
    }

    const bucket = getBucket(row.currency);
    bucket.totalCalculatedAmount = bucket.totalCalculatedAmount.add(
      row.commissionAmount,
    );

    if (row.status === "PENDING_REVIEW" || row.status === "ON_HOLD") {
      bucket.totalPendingAmount = bucket.totalPendingAmount.add(
        row.commissionAmount,
      );
    }

    if (
      row.status === "APPROVED" ||
      row.status === "PARTIALLY_PAID" ||
      row.status === "PAID"
    ) {
      let adjNet = ZERO;
      for (const adj of row.adjustments) {
        if (adj.adjustmentType === "ADDITION") {
          adjNet = adjNet.add(adj.amount);
        } else {
          adjNet = adjNet.sub(adj.amount);
        }
      }

      bucket.totalApprovedOriginalAmount =
        bucket.totalApprovedOriginalAmount.add(row.commissionAmount);
      bucket.totalApprovedAdjustmentsNet =
        bucket.totalApprovedAdjustmentsNet.add(adjNet);
      bucket.totalEffectiveApprovedAmount =
        bucket.totalEffectiveApprovedAmount.add(
          row.commissionAmount.add(adjNet),
        );
      bucket.totalPaidAmount = bucket.totalPaidAmount.add(row.paidAmount);
    }
  }

  return {
    counts: {
      totalCommissions: rows.length,
      draftCount: counts.DRAFT,
      pendingReviewCount: counts.PENDING_REVIEW,
      approvedCount: counts.APPROVED,
      rejectedCount: counts.REJECTED,
      onHoldCount: counts.ON_HOLD,
      partiallyPaidCount: counts.PARTIALLY_PAID,
      paidCount: counts.PAID,
      cancelledCount: counts.CANCELLED,
    },
    totalsByCurrency: Array.from(byCurrency.entries())
      .sort(([a], [b]) => a.localeCompare(b))
      .map(([currency, totals]) => ({
        currency,
        totalCalculatedAmount: totals.totalCalculatedAmount.toFixed(4),
        totalPendingAmount: totals.totalPendingAmount.toFixed(4),
        totalApprovedOriginalAmount:
          totals.totalApprovedOriginalAmount.toFixed(4),
        totalApprovedAdjustmentsNet:
          totals.totalApprovedAdjustmentsNet.toFixed(4),
        totalEffectiveApprovedAmount:
          totals.totalEffectiveApprovedAmount.toFixed(4),
        totalPaidAmount: totals.totalPaidAmount.toFixed(4),
      })),
  };
}
