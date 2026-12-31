import { Prisma } from "../../generated/prisma/client.js";
import { prisma } from "../../infrastructure/database/prisma.js";
import { TenantResourceNotFoundError } from "../../infrastructure/database/tenant-scope.js";
import { PayoutBatchError } from "./payout-eligibility.service.js";
import type {
  PayoutActivitiesQuery,
  PayoutHistoryQuery,
  PayoutSummaryQuery,
} from "./payout-read.schemas.js";

function parseDateBoundary(
  value: string | undefined,
  endOfDay = false,
): Date | undefined {
  if (!value) {
    return undefined;
  }
  const dateOnlyMatch = /^\d{4}-\d{2}-\d{2}$/.test(value);
  const parsed = dateOnlyMatch
    ? new Date(`${value}T${endOfDay ? "23:59:59.999" : "00:00:00.000"}Z`)
    : new Date(value);
  if (Number.isNaN(parsed.getTime())) {
    throw new PayoutBatchError(
      "INVALID_DATE_FILTER",
      `Invalid date filter value: ${value}`,
      400,
    );
  }
  return parsed;
}

export async function getPayoutHistory(
  organizationId: string,
  payoutId: string,
  query: PayoutHistoryQuery,
) {
  const payout = await prisma.payout.findUnique({
    where: {
      id_organizationId: { id: payoutId, organizationId },
    },
    select: {
      id: true,
      payoutBatchId: true,
      payoutReference: true,
    },
  });

  if (!payout) {
    throw new TenantResourceNotFoundError("Payout not found");
  }

  const [statusRows, activityRows] = await Promise.all([
    prisma.payoutStatusHistory.findMany({
      where: {
        organizationId,
        OR: [
          { payoutId },
          { payoutBatchId: payout.payoutBatchId, payoutId: null },
        ],
      },
      orderBy: [{ createdAt: "asc" }, { id: "asc" }],
      select: {
        id: true,
        payoutId: true,
        payoutBatchId: true,
        previousStatus: true,
        newStatus: true,
        reason: true,
        createdAt: true,
        changedByUser: {
          select: { id: true, firstName: true, lastName: true },
        },
      },
    }),
    prisma.payoutActivity.findMany({
      where: {
        organizationId,
        OR: [
          { payoutId },
          { payoutBatchId: payout.payoutBatchId, payoutId: null },
        ],
      },
      orderBy: [{ createdAt: "asc" }, { id: "asc" }],
      select: {
        id: true,
        payoutId: true,
        payoutBatchId: true,
        activityType: true,
        description: true,
        metadata: true,
        createdAt: true,
        performedByUser: {
          select: { id: true, firstName: true, lastName: true },
        },
      },
    }),
  ]);

  type TimelineEvent = {
    id: string;
    source: "STATUS_HISTORY" | "ACTIVITY";
    scope: "PAYOUT" | "BATCH";
    eventType: string;
    previousStatus: string | null;
    newStatus: string | null;
    description: string;
    actor: { id: string; firstName: string; lastName: string } | null;
    timestamp: Date;
    metadata: unknown;
    _sourceOrder: number;
  };

  const combined: TimelineEvent[] = [
    ...statusRows.map((s) => ({
      id: `sh_${s.id}`,
      source: "STATUS_HISTORY" as const,
      scope: s.payoutId ? ("PAYOUT" as const) : ("BATCH" as const),
      eventType: s.payoutId
        ? `PAYOUT_STATUS_${s.newStatus}`
        : `BATCH_STATUS_${s.newStatus}`,
      previousStatus: s.previousStatus,
      newStatus: s.newStatus,
      description:
        s.reason ??
        `${s.payoutId ? "Payout" : "Batch"} transitioned from ${s.previousStatus ?? "INITIAL"} to ${s.newStatus}`,
      actor: s.changedByUser,
      timestamp: s.createdAt,
      metadata: null,
      _sourceOrder: 0,
    })),
    ...activityRows.map((a) => ({
      id: `act_${a.id}`,
      source: "ACTIVITY" as const,
      scope: a.payoutId ? ("PAYOUT" as const) : ("BATCH" as const),
      eventType: a.activityType,
      previousStatus: null,
      newStatus: null,
      description: a.description,
      actor: a.performedByUser,
      timestamp: a.createdAt,
      metadata: a.metadata ?? null,
      _sourceOrder: 1,
    })),
  ];

  combined.sort((a, b) => {
    const timeDiff = a.timestamp.getTime() - b.timestamp.getTime();
    if (timeDiff !== 0) {
      return query.sortOrder === "asc" ? timeDiff : -timeDiff;
    }
    const orderDiff = a._sourceOrder - b._sourceOrder;
    if (orderDiff !== 0) {
      return query.sortOrder === "asc" ? orderDiff : -orderDiff;
    }
    return query.sortOrder === "asc"
      ? a.id.localeCompare(b.id)
      : b.id.localeCompare(a.id);
  });

  const total = combined.length;
  const skip = (query.page - 1) * query.limit;
  const paged = combined
    .slice(skip, skip + query.limit)
    .map(({ _sourceOrder: _ignored, ...rest }) => rest);
  const totalPages = total === 0 ? 0 : Math.ceil(total / query.limit);

  return {
    payoutId: payout.id,
    payoutReference: payout.payoutReference,
    items: paged,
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

export async function listPayoutActivities(
  organizationId: string,
  payoutId: string,
  query: PayoutActivitiesQuery,
) {
  const payout = await prisma.payout.findUnique({
    where: {
      id_organizationId: { id: payoutId, organizationId },
    },
    select: { id: true },
  });

  if (!payout) {
    throw new TenantResourceNotFoundError("Payout not found");
  }

  const fromDate = parseDateBoundary(query.dateFrom, false);
  const toDate = parseDateBoundary(query.dateTo, true);
  if (fromDate && toDate && fromDate > toDate) {
    throw new PayoutBatchError(
      "INVALID_DATE_RANGE",
      "dateFrom must be earlier than or equal to dateTo",
      400,
    );
  }

  const where: Prisma.PayoutActivityWhereInput = {
    organizationId,
    payoutId,
    ...(query.activityType ? { activityType: query.activityType } : {}),
    ...((fromDate || toDate) && {
      createdAt: {
        ...(fromDate ? { gte: fromDate } : {}),
        ...(toDate ? { lte: toDate } : {}),
      },
    }),
  };

  const skip = (query.page - 1) * query.limit;
  const [rows, total] = await Promise.all([
    prisma.payoutActivity.findMany({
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
        performedByUser: {
          select: { id: true, firstName: true, lastName: true },
        },
      },
    }),
    prisma.payoutActivity.count({ where }),
  ]);

  const totalPages = total === 0 ? 0 : Math.ceil(total / query.limit);

  return {
    items: rows.map((row) => ({
      id: row.id,
      activityType: row.activityType,
      description: row.description,
      actor: row.performedByUser,
      timestamp: row.createdAt,
      metadata: row.metadata ?? null,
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

export async function getPayoutDashboardSummary(
  organizationId: string,
  query: PayoutSummaryQuery,
) {
  const fromDate = parseDateBoundary(query.dateFrom, false);
  const toDate = parseDateBoundary(query.dateTo, true);
  if (fromDate && toDate && fromDate > toDate) {
    throw new PayoutBatchError(
      "INVALID_DATE_RANGE",
      "dateFrom must be earlier than or equal to dateTo",
      400,
    );
  }

  const payoutWhere: Prisma.PayoutWhereInput = {
    organizationId,
    ...(query.currency ? { currency: query.currency } : {}),
    ...((fromDate || toDate) && {
      createdAt: {
        ...(fromDate ? { gte: fromDate } : {}),
        ...(toDate ? { lte: toDate } : {}),
      },
    }),
  };

  const reconWhere: Prisma.PayoutReconciliationWhereInput = {
    organizationId,
    ...(query.currency ? { currency: query.currency } : {}),
    ...((fromDate || toDate) && {
      reconciledAt: {
        ...(fromDate ? { gte: fromDate } : {}),
        ...(toDate ? { lte: toDate } : {}),
      },
    }),
  };

  const [
    payoutGroups,
    draftBatchCount,
    reconGroups,
    retryableFailureCount,
    nonRetryableFailureCount,
    pendingReconciliationCount,
    openDiscrepancyCount,
  ] = await Promise.all([
    prisma.payout.groupBy({
      by: ["status", "currency"],
      where: payoutWhere,
      _count: { _all: true },
      _sum: { netAmount: true },
    }),
    prisma.payoutBatch.count({
      where: {
        organizationId,
        deletedAt: null,
        status: "DRAFT",
        ...(query.currency ? { currency: query.currency } : {}),
      },
    }),
    prisma.payoutReconciliation.groupBy({
      by: ["status", "currency"],
      where: reconWhere,
      _count: { _all: true },
      _sum: {
        actualAmount: true,
        discrepancyAmount: true,
      },
    }),
    prisma.payoutFailure.count({
      where: {
        organizationId,
        retryable: true,
        resolvedAt: null,
        ...(query.currency
          ? { payout: { currency: query.currency } }
          : {}),
      },
    }),
    prisma.payoutFailure.count({
      where: {
        organizationId,
        retryable: false,
        resolvedAt: null,
        ...(query.currency
          ? { payout: { currency: query.currency } }
          : {}),
      },
    }),
    prisma.payout.count({
      where: {
        organizationId,
        status: "COMPLETED",
        reconciliations: { none: {} },
        ...(query.currency ? { currency: query.currency } : {}),
      },
    }),
    prisma.payoutReconciliation.count({
      where: {
        organizationId,
        status: { in: ["DISCREPANCY", "UNDER_REVIEW"] },
        ...(query.currency ? { currency: query.currency } : {}),
      },
    }),
  ]);

  const counts = {
    totalPayouts: 0,
    draftBatches: draftBatchCount,
    pendingReview: 0,
    approved: 0,
    processing: 0,
    completed: 0,
    failed: 0,
    cancelled: 0,
  };

  type CurrencyBucket = {
    currency: string;
    totalApproved: Prisma.Decimal;
    totalProcessing: Prisma.Decimal;
    totalCompleted: Prisma.Decimal;
    totalFailed: Prisma.Decimal;
    totalReconciled: Prisma.Decimal;
    totalDiscrepancyAmount: Prisma.Decimal;
  };

  const currencyMap = new Map<string, CurrencyBucket>();
  const getBucket = (curr: string): CurrencyBucket => {
    const existing = currencyMap.get(curr);
    if (existing) return existing;
    const created: CurrencyBucket = {
      currency: curr,
      totalApproved: new Prisma.Decimal(0),
      totalProcessing: new Prisma.Decimal(0),
      totalCompleted: new Prisma.Decimal(0),
      totalFailed: new Prisma.Decimal(0),
      totalReconciled: new Prisma.Decimal(0),
      totalDiscrepancyAmount: new Prisma.Decimal(0),
    };
    currencyMap.set(curr, created);
    return created;
  };

  for (const grp of payoutGroups) {
    const c = grp._count._all;
    const sum = grp._sum.netAmount ?? new Prisma.Decimal(0);
    counts.totalPayouts += c;
    const bucket = getBucket(grp.currency);

    if (grp.status === "PENDING_REVIEW") counts.pendingReview += c;
    else if (grp.status === "APPROVED") {
      counts.approved += c;
      bucket.totalApproved = bucket.totalApproved.plus(sum);
    } else if (grp.status === "PROCESSING") {
      counts.processing += c;
      bucket.totalProcessing = bucket.totalProcessing.plus(sum);
    } else if (grp.status === "COMPLETED") {
      counts.completed += c;
      bucket.totalCompleted = bucket.totalCompleted.plus(sum);
    } else if (grp.status === "FAILED") {
      counts.failed += c;
      bucket.totalFailed = bucket.totalFailed.plus(sum);
    } else if (grp.status === "CANCELLED") {
      counts.cancelled += c;
    }
  }

  for (const r of reconGroups) {
    const bucket = getBucket(r.currency);
    const actualSum = r._sum.actualAmount ?? new Prisma.Decimal(0);
    const discSum = r._sum.discrepancyAmount ?? new Prisma.Decimal(0);
    bucket.totalReconciled = bucket.totalReconciled.plus(actualSum);
    bucket.totalDiscrepancyAmount =
      bucket.totalDiscrepancyAmount.plus(discSum);
  }

  return {
    dateRange: {
      dateFrom: fromDate ? fromDate.toISOString() : null,
      dateTo: toDate ? toDate.toISOString() : null,
    },
    counts,
    amountsByCurrency: Array.from(currencyMap.values())
      .sort((a, b) => a.currency.localeCompare(b.currency))
      .map((b) => ({
        currency: b.currency,
        totalApproved: b.totalApproved.toFixed(4),
        totalProcessing: b.totalProcessing.toFixed(4),
        totalCompleted: b.totalCompleted.toFixed(4),
        totalFailed: b.totalFailed.toFixed(4),
        totalReconciled: b.totalReconciled.toFixed(4),
        totalDiscrepancyAmount: b.totalDiscrepancyAmount.toFixed(4),
      })),
    operationalMetrics: {
      retryableFailures: retryableFailureCount,
      nonRetryableFailures: nonRetryableFailureCount,
      pendingReconciliations: pendingReconciliationCount,
      openDiscrepancies: openDiscrepancyCount,
    },
  };
}
