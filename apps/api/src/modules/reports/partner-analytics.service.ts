import type { OrganizationContext } from "../../common/types/express.js";
import { Prisma } from "../../generated/prisma/client.js";
import { prisma } from "../../infrastructure/database/prisma.js";
import { TenantResourceNotFoundError } from "../../infrastructure/database/tenant-scope.js";
import type {
  PartnerOperationsQuery,
  PartnerOverviewQuery,
  PartnerPerformanceQuery,
  PartnerRankingsQuery,
  PartnerSummaryQuery,
} from "./partner-analytics.schemas.js";

const Decimal = Prisma.Decimal;
const ZERO = new Decimal(0);

function fmt(val: Prisma.Decimal | null | undefined): string {
  return (val ?? ZERO).toDecimalPlaces(4, Decimal.ROUND_HALF_UP).toFixed(4);
}

function resolveDateRange(startDate?: string, endDate?: string) {
  const now = new Date();
  const to = endDate ?? now.toISOString().slice(0, 10);
  const from =
    startDate ??
    new Date(now.getTime() - 365 * 24 * 60 * 60 * 1000)
      .toISOString()
      .slice(0, 10);

  return {
    startDate: from,
    endDate: to,
    fromDate: new Date(`${from}T00:00:00.000Z`),
    toDate: new Date(`${to}T23:59:59.999Z`),
  };
}

function partnerDisplayName(p: {
  businessName: string | null;
  firstName: string | null;
  lastName: string | null;
}): string {
  if (p.businessName && p.businessName.trim()) {
    return p.businessName;
  }
  return (
    [p.firstName, p.lastName]
      .filter((v): v is string => Boolean(v && v.trim()))
      .join(" ") || "Unknown Partner"
  );
}

/**
 * GET /api/v1/reports/partners/overview
 * Uses only real Partner schema fields (status, verificationStatus, onboardingDate, createdAt).
 */
export async function getPartnerOverviewAnalytics(
  ctx: OrganizationContext,
  query: PartnerOverviewQuery,
) {
  const period = resolveDateRange(query.startDate, query.endDate);
  const baseWhere: Prisma.PartnerWhereInput = {
    organizationId: ctx.organizationId,
    deletedAt: null,
  };

  const [statusCounts, verificationCounts, createdInPeriod, onboardedInPeriod] =
    await Promise.all([
      prisma.partner.groupBy({
        by: ["status"],
        where: baseWhere,
        _count: { _all: true },
      }),
      prisma.partner.groupBy({
        by: ["verificationStatus"],
        where: baseWhere,
        _count: { _all: true },
      }),
      prisma.partner.count({
        where: {
          ...baseWhere,
          createdAt: { gte: period.fromDate, lte: period.toDate },
        },
      }),
      prisma.partner.count({
        where: {
          ...baseWhere,
          onboardingDate: { gte: period.fromDate, lte: period.toDate },
        },
      }),
    ]);

  const byStatus: Record<string, number> = {};
  let totalPartners = 0;
  for (const s of statusCounts) {
    byStatus[s.status] = s._count._all;
    totalPartners += s._count._all;
  }

  const byVerification: Record<string, number> = {};
  for (const v of verificationCounts) {
    byVerification[v.verificationStatus] = v._count._all;
  }

  return {
    period: { startDate: period.startDate, endDate: period.endDate, timezone: "UTC" },
    counts: {
      totalPartners,
      activePartners: byStatus.ACTIVE ?? 0,
      inactivePartners: byStatus.INACTIVE ?? 0,
      pendingPartners: byStatus.PENDING ?? 0,
      draftPartners: byStatus.DRAFT ?? 0,
      suspendedPartners: byStatus.SUSPENDED ?? 0,
      archivedPartners: byStatus.ARCHIVED ?? 0,
      verificationPending: byVerification.PENDING ?? 0,
      verificationInReview: byVerification.IN_REVIEW ?? 0,
      verificationVerified: byVerification.VERIFIED ?? 0,
      verificationRejected: byVerification.REJECTED ?? 0,
    },
    lifecycleInPeriod: {
      partnersCreated: createdInPeriod,
      partnersOnboarded: onboardedInPeriod,
    },
  };
}

/**
 * GET /api/v1/reports/partners/performance
 * Separate queries for commissions and payouts to prevent join multiplication.
 */
export async function getPartnerPerformanceAnalytics(
  ctx: OrganizationContext,
  query: PartnerPerformanceQuery,
) {
  const period = resolveDateRange(query.startDate, query.endDate);
  const partnerWhere: Prisma.PartnerWhereInput = {
    organizationId: ctx.organizationId,
    deletedAt: null,
    ...(query.partnerId ? { id: query.partnerId } : {}),
    ...(query.partnerStatus ? { status: query.partnerStatus } : {}),
  };

  const partners = await prisma.partner.findMany({
    where: partnerWhere,
    orderBy: [{ partnerCode: "asc" }, { id: "asc" }],
    select: {
      id: true,
      partnerCode: true,
      businessName: true,
      firstName: true,
      lastName: true,
      status: true,
      createdAt: true,
    },
  });

  if (partners.length === 0) {
    return {
      period: { startDate: period.startDate, endDate: period.endDate, timezone: "UTC" },
      items: [],
      pagination: { page: query.page, limit: query.limit, total: 0, totalPages: 0 },
    };
  }

  const partnerIds = partners.map((p) => p.id);

  const [commAgg, payoutAgg] = await Promise.all([
    prisma.partnerCommission.groupBy({
      by: ["partnerId", "currency", "status"],
      where: {
        organizationId: ctx.organizationId,
        partnerId: { in: partnerIds },
        earnedAt: { gte: period.fromDate, lte: period.toDate },
        ...(query.currency ? { currency: query.currency } : {}),
      },
      _sum: { commissionAmount: true, paidAmount: true },
      _count: { _all: true },
    }),
    prisma.payout.groupBy({
      by: ["partnerId", "currency", "status"],
      where: {
        organizationId: ctx.organizationId,
        partnerId: { in: partnerIds },
        createdAt: { gte: period.fromDate, lte: period.toDate },
        ...(query.currency ? { currency: query.currency } : {}),
      },
      _sum: { netAmount: true },
      _count: { _all: true },
    }),
  ]);

  const rows = partners.map((p) => {
    const ccyMap = new Map<
      string,
      {
        commissionEarned: Prisma.Decimal;
        commissionApproved: Prisma.Decimal;
        commissionPaid: Prisma.Decimal;
        commissionCount: number;
        successfulPayoutAmount: Prisma.Decimal;
        pendingPayoutAmount: Prisma.Decimal;
        failedPayoutAmount: Prisma.Decimal;
      }
    >();
    const ensure = (ccy: string) => {
      let e = ccyMap.get(ccy);
      if (!e) {
        e = {
          commissionEarned: ZERO,
          commissionApproved: ZERO,
          commissionPaid: ZERO,
          commissionCount: 0,
          successfulPayoutAmount: ZERO,
          pendingPayoutAmount: ZERO,
          failedPayoutAmount: ZERO,
        };
        ccyMap.set(ccy, e);
      }
      return e;
    };

    for (const c of commAgg) {
      if (c.partnerId !== p.id) continue;
      const e = ensure(c.currency);
      if (c.status !== "CANCELLED" && c.status !== "REJECTED") {
        e.commissionEarned = e.commissionEarned.add(c._sum.commissionAmount ?? ZERO);
        e.commissionPaid = e.commissionPaid.add(c._sum.paidAmount ?? ZERO);
        e.commissionCount += c._count._all;
      }
      if (
        c.status === "APPROVED" ||
        c.status === "PARTIALLY_PAID" ||
        c.status === "PAID"
      ) {
        e.commissionApproved = e.commissionApproved.add(
          c._sum.commissionAmount ?? ZERO,
        );
      }
    }

    for (const po of payoutAgg) {
      if (po.partnerId !== p.id) continue;
      const e = ensure(po.currency);
      if (po.status === "COMPLETED") {
        e.successfulPayoutAmount = e.successfulPayoutAmount.add(
          po._sum.netAmount ?? ZERO,
        );
      } else if (
        po.status === "PENDING_REVIEW" ||
        po.status === "APPROVED" ||
        po.status === "PROCESSING"
      ) {
        e.pendingPayoutAmount = e.pendingPayoutAmount.add(
          po._sum.netAmount ?? ZERO,
        );
      } else if (po.status === "FAILED") {
        e.failedPayoutAmount = e.failedPayoutAmount.add(
          po._sum.netAmount ?? ZERO,
        );
      }
    }

    // Sort key uses requested currency only (never sums across currencies)
    const primaryCcy = query.currency ? ccyMap.get(query.currency) : undefined;

    return {
      partnerId: p.id,
      partnerCode: p.partnerCode,
      displayName: partnerDisplayName(p),
      status: p.status,
      createdAt: p.createdAt,
      _sortCommission: primaryCcy?.commissionEarned ?? ZERO,
      _sortPayout: primaryCcy?.successfulPayoutAmount ?? ZERO,
      metricsByCurrency: Array.from(ccyMap.entries())
        .sort(([a], [b]) => a.localeCompare(b))
        .map(([currency, v]) => ({
          currency,
          commissionCount: v.commissionCount,
          commissionEarned: fmt(v.commissionEarned),
          commissionApproved: fmt(v.commissionApproved),
          commissionPaid: fmt(v.commissionPaid),
          outstandingCommission: fmt(
            v.commissionApproved.sub(v.commissionPaid).gte(ZERO)
              ? v.commissionApproved.sub(v.commissionPaid)
              : ZERO,
          ),
          successfulPayoutAmount: fmt(v.successfulPayoutAmount),
          pendingPayoutAmount: fmt(v.pendingPayoutAmount),
          failedPayoutAmount: fmt(v.failedPayoutAmount),
        })),
    };
  });

  const dir = query.sortOrder === "asc" ? 1 : -1;
  rows.sort((a, b) => {
    let cmp = 0;
    if (query.sortBy === "partnerCode") {
      cmp = a.partnerCode.localeCompare(b.partnerCode);
    } else if (query.sortBy === "status") {
      cmp = a.status.localeCompare(b.status);
    } else if (query.sortBy === "createdAt") {
      cmp = a.createdAt.getTime() - b.createdAt.getTime();
    } else if (query.sortBy === "successfulPayoutAmount") {
      cmp = a._sortPayout.cmp(b._sortPayout);
    } else {
      cmp = a._sortCommission.cmp(b._sortCommission);
    }
    return cmp !== 0 ? cmp * dir : a.partnerId.localeCompare(b.partnerId);
  });

  const total = rows.length;
  const skip = (query.page - 1) * query.limit;
  const paged = rows
    .slice(skip, skip + query.limit)
    .map(({ _sortCommission, _sortPayout, ...rest }) => rest);

  return {
    period: { startDate: period.startDate, endDate: period.endDate, timezone: "UTC" },
    items: paged,
    pagination: {
      page: query.page,
      limit: query.limit,
      total,
      totalPages: total === 0 ? 0 : Math.ceil(total / query.limit),
    },
  };
}

/**
 * GET /api/v1/reports/partners/rankings
 * Deterministic single-currency rankings with partnerId tie-breaker.
 */
export async function getPartnerRankingsAnalytics(
  ctx: OrganizationContext,
  query: PartnerRankingsQuery,
) {
  const period = resolveDateRange(query.startDate, query.endDate);
  const partners = await prisma.partner.findMany({
    where: { organizationId: ctx.organizationId, deletedAt: null },
    select: {
      id: true,
      partnerCode: true,
      businessName: true,
      firstName: true,
      lastName: true,
      status: true,
    },
  });

  const partnerMap = new Map(partners.map((p) => [p.id, p]));
  const scoreMap = new Map<string, Prisma.Decimal>();

  if (query.metric === "successfulPayoutAmount") {
    const agg = await prisma.payout.groupBy({
      by: ["partnerId"],
      where: {
        organizationId: ctx.organizationId,
        status: "COMPLETED",
        currency: query.currency,
        completedAt: { gte: period.fromDate, lte: period.toDate },
      },
      _sum: { netAmount: true },
    });
    for (const r of agg) {
      scoreMap.set(r.partnerId, r._sum.netAmount ?? ZERO);
    }
  } else {
    const statusFilter: Prisma.PartnerCommissionWhereInput["status"] =
      query.metric === "commissionApproved"
        ? { in: ["APPROVED", "PARTIALLY_PAID", "PAID"] }
        : query.metric === "commissionPaid"
          ? { in: ["PARTIALLY_PAID", "PAID"] }
          : { notIn: ["CANCELLED", "REJECTED"] };

    const agg = await prisma.partnerCommission.groupBy({
      by: ["partnerId"],
      where: {
        organizationId: ctx.organizationId,
        status: statusFilter,
        earnedAt: { gte: period.fromDate, lte: period.toDate },
        ...(query.currency ? { currency: query.currency } : {}),
      },
      _sum: { commissionAmount: true, paidAmount: true },
      _count: { _all: true },
    });

    for (const r of agg) {
      if (query.metric === "commissionCount") {
        scoreMap.set(r.partnerId, new Decimal(r._count._all));
      } else if (query.metric === "commissionPaid") {
        scoreMap.set(r.partnerId, r._sum.paidAmount ?? ZERO);
      } else {
        scoreMap.set(r.partnerId, r._sum.commissionAmount ?? ZERO);
      }
    }
  }

  const dir = query.sortOrder === "asc" ? 1 : -1;
  const ranked = Array.from(scoreMap.entries())
    .filter(([id]) => partnerMap.has(id))
    .sort(([idA, valA], [idB, valB]) => {
      const cmp = valA.cmp(valB);
      return cmp !== 0 ? cmp * dir : idA.localeCompare(idB);
    })
    .slice(0, query.limit)
    .map(([partnerId, value], idx) => {
      const p = partnerMap.get(partnerId)!;
      return {
        rank: idx + 1,
        partnerId,
        partnerCode: p.partnerCode,
        displayName: partnerDisplayName(p),
        status: p.status,
        value:
          query.metric === "commissionCount"
            ? String(value.toNumber())
            : fmt(value),
      };
    });

  return {
    period: { startDate: period.startDate, endDate: period.endDate, timezone: "UTC" },
    metric: query.metric,
    currency: query.currency ?? null,
    sortOrder: query.sortOrder,
    items: ranked,
  };
}

/**
 * GET /api/v1/reports/partners/operations
 * Operational queue snapshot; avoids fabricating duration metrics when timestamps lack guaranteed semantics.
 */
export async function getPartnerOperationsAnalytics(
  ctx: OrganizationContext,
  query: PartnerOperationsQuery,
) {
  const period = resolveDateRange(query.startDate, query.endDate);

  const [
    partnersOnboarded,
    pendingApprovalPartners,
    rejectedVerifications,
    commissionsAwaitingApproval,
    commissionsAwaitingPayout,
    payoutsAwaitingProcessing,
    completedPayouts,
    failedPayouts,
    activePartnerIdsWithComm,
  ] = await Promise.all([
    prisma.partner.count({
      where: {
        organizationId: ctx.organizationId,
        deletedAt: null,
        onboardingDate: { gte: period.fromDate, lte: period.toDate },
      },
    }),
    prisma.partner.count({
      where: {
        organizationId: ctx.organizationId,
        deletedAt: null,
        status: "PENDING",
      },
    }),
    prisma.partner.count({
      where: {
        organizationId: ctx.organizationId,
        deletedAt: null,
        verificationStatus: "REJECTED",
      },
    }),
    prisma.partnerCommission.count({
      where: {
        organizationId: ctx.organizationId,
        status: "PENDING_REVIEW",
        ...(query.currency ? { currency: query.currency } : {}),
      },
    }),
    prisma.partnerCommission.count({
      where: {
        organizationId: ctx.organizationId,
        status: { in: ["APPROVED", "PARTIALLY_PAID"] },
        ...(query.currency ? { currency: query.currency } : {}),
      },
    }),
    prisma.payout.count({
      where: {
        organizationId: ctx.organizationId,
        status: { in: ["PENDING_REVIEW", "APPROVED", "PROCESSING"] },
        ...(query.currency ? { currency: query.currency } : {}),
      },
    }),
    prisma.payout.count({
      where: {
        organizationId: ctx.organizationId,
        status: "COMPLETED",
        completedAt: { gte: period.fromDate, lte: period.toDate },
        ...(query.currency ? { currency: query.currency } : {}),
      },
    }),
    prisma.payout.count({
      where: {
        organizationId: ctx.organizationId,
        status: "FAILED",
        createdAt: { gte: period.fromDate, lte: period.toDate },
        ...(query.currency ? { currency: query.currency } : {}),
      },
    }),
    prisma.partnerCommission.findMany({
      where: {
        organizationId: ctx.organizationId,
        earnedAt: { gte: period.fromDate, lte: period.toDate },
      },
      distinct: ["partnerId"],
      select: { partnerId: true },
    }),
  ]);

  return {
    period: { startDate: period.startDate, endDate: period.endDate, timezone: "UTC" },
    onboarding: {
      partnersOnboarded,
      pendingApprovalCount: pendingApprovalPartners,
      rejectedVerificationCount: rejectedVerifications,
      averageApprovalProcessingHours: null,
    },
    commissions: {
      awaitingApprovalCount: commissionsAwaitingApproval,
      approvedAwaitingPayoutCount: commissionsAwaitingPayout,
    },
    payouts: {
      awaitingProcessingCount: payoutsAwaitingProcessing,
      completedCount: completedPayouts,
      failedCount: failedPayouts,
    },
    activity: {
      partnersWithCommissionActivityCount: activePartnerIdsWithComm.length,
    },
  };
}

/**
 * GET /api/v1/reports/partners/:partnerId/summary
 * Consolidated read-only summary for a single tenant-owned partner.
 */
export async function getPartnerDetailSummary(
  ctx: OrganizationContext,
  partnerId: string,
  query: PartnerSummaryQuery,
) {
  const partner = await prisma.partner.findFirst({
    where: {
      id: partnerId,
      organizationId: ctx.organizationId,
      deletedAt: null,
    },
    select: {
      id: true,
      partnerCode: true,
      partnerType: true,
      businessName: true,
      firstName: true,
      lastName: true,
      status: true,
      verificationStatus: true,
      onboardingDate: true,
      createdAt: true,
    },
  });

  if (!partner) {
    throw new TenantResourceNotFoundError("Partner not found");
  }

  const perf = await getPartnerPerformanceAnalytics(ctx, {
    startDate: query.startDate,
    endDate: query.endDate,
    partnerId: partner.id,
    currency: query.currency,
    sortBy: "partnerCode",
    sortOrder: "asc",
    page: 1,
    limit: 1,
  });

  return {
    period: perf.period,
    partner: {
      id: partner.id,
      partnerCode: partner.partnerCode,
      partnerType: partner.partnerType,
      displayName: partnerDisplayName(partner),
      status: partner.status,
      verificationStatus: partner.verificationStatus,
      onboardingDate: partner.onboardingDate,
      createdAt: partner.createdAt,
    },
    financialByCurrency: perf.items[0]?.metricsByCurrency ?? [],
  };
}
