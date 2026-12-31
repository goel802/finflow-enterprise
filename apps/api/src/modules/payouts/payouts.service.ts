import type { OrganizationContext } from "../../common/types/express.js";
import { Prisma } from "../../generated/prisma/client.js";
import { prisma } from "../../infrastructure/database/prisma.js";
import {
  TenantResourceNotFoundError,
  createTenantScope,
} from "../../infrastructure/database/tenant-scope.js";
import { PayoutBatchError } from "./payout-eligibility.service.js";
import type {
  CancelPayoutInput,
  ListPayoutItemsQuery,
  ListPayoutsQuery,
  UpdatePayoutInput,
} from "./payouts.schemas.js";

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

export async function listPayouts(
  ctx: OrganizationContext,
  query: ListPayoutsQuery,
) {
  const scope = createTenantScope(ctx);
  const where: Prisma.PayoutWhereInput = {
    organizationId: scope.organizationId,
  };

  if (query.status) {
    where.status = query.status;
  }
  if (query.batchId) {
    where.payoutBatchId = query.batchId;
  }
  if (query.partnerId) {
    where.partnerId = query.partnerId;
  }
  if (query.currency) {
    where.currency = query.currency;
  }
  if (query.paymentMethod) {
    where.paymentMethod = query.paymentMethod;
  }
  if (query.processingStatus) {
    where.processingAttempts = {
      some: { status: query.processingStatus },
    };
  }
  if (query.reconciliationStatus) {
    where.reconciliations = {
      some: { status: query.reconciliationStatus },
    };
  }
  if (query.hasRetryableFailure === "true") {
    where.failures = {
      some: { retryable: true, resolvedAt: null },
    };
  } else if (query.hasRetryableFailure === "false") {
    where.failures = {
      none: { retryable: true, resolvedAt: null },
    };
  }
  const createdFrom = parseDateBoundary(query.dateFrom, false);
  const createdTo = parseDateBoundary(query.dateTo, true);
  if (createdFrom && createdTo && createdFrom > createdTo) {
    throw new PayoutBatchError(
      "INVALID_DATE_RANGE",
      "dateFrom must be earlier than or equal to dateTo",
      400,
    );
  }
  if (createdFrom || createdTo) {
    where.createdAt = {
      ...(createdFrom ? { gte: createdFrom } : {}),
      ...(createdTo ? { lte: createdTo } : {}),
    };
  }
  if (query.scheduledDateFrom || query.scheduledDateTo) {
    where.scheduledDate = {
      ...(query.scheduledDateFrom
        ? { gte: new Date(query.scheduledDateFrom) }
        : {}),
      ...(query.scheduledDateTo
        ? { lte: new Date(query.scheduledDateTo) }
        : {}),
    };
  }
  if (query.minAmount || query.maxAmount) {
    where.netAmount = {
      ...(query.minAmount ? { gte: query.minAmount } : {}),
      ...(query.maxAmount ? { lte: query.maxAmount } : {}),
    };
  }
  if (query.search && query.search.length > 0) {
    where.OR = [
      { payoutReference: { contains: query.search, mode: "insensitive" } },
      { externalReference: { contains: query.search, mode: "insensitive" } },
      {
        payoutBatch: {
          is: {
            organizationId: scope.organizationId,
            batchReference: { contains: query.search, mode: "insensitive" },
          },
        },
      },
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
  const sortField =
    query.sortBy === "scheduledAt" ? "scheduledDate" : query.sortBy;
  const orderBy: Prisma.PayoutOrderByWithRelationInput[] = [
    { [sortField]: query.sortOrder },
    { id: query.sortOrder },
  ];

  const [rows, total] = await Promise.all([
    prisma.payout.findMany({
      where,
      skip,
      take: query.limit,
      orderBy,
      select: {
        id: true,
        payoutReference: true,
        currency: true,
        grossAmount: true,
        adjustmentAmount: true,
        netAmount: true,
        status: true,
        paymentMethod: true,
        scheduledDate: true,
        completedAt: true,
        externalReference: true,
        createdAt: true,
        updatedAt: true,
        payoutBatch: {
          select: { id: true, batchReference: true },
        },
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
        reconciliations: {
          take: 1,
          select: { status: true },
        },
      },
    }),
    prisma.payout.count({ where }),
  ]);

  const totalPages = total === 0 ? 0 : Math.ceil(total / query.limit);

  return {
    items: rows.map((row) => ({
      id: row.id,
      payoutReference: row.payoutReference,
      batch: row.payoutBatch,
      partner: {
        id: row.partner.id,
        partnerCode: row.partner.partnerCode,
        name: formatPartnerName(row.partner),
      },
      currency: row.currency,
      grossAmount: row.grossAmount.toFixed(4),
      adjustmentAmount: row.adjustmentAmount.toFixed(4),
      netAmount: row.netAmount.toFixed(4),
      status: row.status,
      paymentMethod: row.paymentMethod,
      scheduledDate: row.scheduledDate,
      completedAt: row.completedAt,
      externalReference: row.externalReference,
      reconciliationStatus: row.reconciliations[0]?.status ?? null,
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

export async function getPayoutById(
  ctx: OrganizationContext,
  payoutId: string,
) {
  const scope = createTenantScope(ctx);

  const payout = await prisma.payout.findUnique({
    where: {
      id_organizationId: {
        id: payoutId,
        organizationId: scope.organizationId,
      },
    },
    select: {
      id: true,
      payoutReference: true,
      status: true,
      currency: true,
      grossAmount: true,
      adjustmentAmount: true,
      netAmount: true,
      paymentMethod: true,
      scheduledDate: true,
      createdAt: true,
      updatedAt: true,
      createdByUser: {
        select: { id: true, firstName: true, lastName: true },
      },
      updatedByUser: {
        select: { id: true, firstName: true, lastName: true },
      },
      payoutBatch: {
        select: {
          id: true,
          batchReference: true,
          batchName: true,
          status: true,
          submittedAt: true,
          approvedAt: true,
        },
      },
      partner: {
        select: {
          id: true,
          partnerCode: true,
          partnerType: true,
          firstName: true,
          lastName: true,
          businessName: true,
          email: true,
          phone: true,
          status: true,
          bankAccounts: {
            where: { deletedAt: null },
            orderBy: [{ isPrimary: "desc" }, { createdAt: "asc" }],
            take: 1,
            select: {
              id: true,
              bankName: true,
              accountHolderName: true,
              accountNumberLast4: true,
              accountType: true,
              verificationStatus: true,
            },
          },
        },
      },
      completedAt: true,
      failedAt: true,
      failureReason: true,
      externalReference: true,
      processingAttempts: {
        orderBy: [{ attemptNumber: "desc" }],
        take: 1,
        select: {
          id: true,
          attemptNumber: true,
          providerName: true,
          providerReference: true,
          requestReference: true,
          status: true,
          responseCode: true,
          responseMessage: true,
          isSimulated: true,
          startedAt: true,
          completedAt: true,
        },
      },
      failures: {
        orderBy: [{ occurredAt: "desc" }],
        take: 1,
        select: {
          id: true,
          failureCode: true,
          failureMessage: true,
          failureCategory: true,
          retryable: true,
          retryCount: true,
          occurredAt: true,
          resolvedAt: true,
        },
      },
      reconciliations: {
        take: 1,
        select: {
          id: true,
          reconciliationReference: true,
          status: true,
          expectedAmount: true,
          actualAmount: true,
          discrepancyAmount: true,
          currency: true,
          externalReference: true,
          reconciliationSource: true,
          statementDate: true,
          resolutionType: true,
          resolutionReason: true,
          reconciledAt: true,
          reconciledByUser: {
            select: { id: true, firstName: true, lastName: true },
          },
        },
      },
      items: {
        take: 50,
        orderBy: [{ createdAt: "asc" }],
        select: {
          id: true,
          commissionAmount: true,
          adjustmentAmount: true,
          payableAmount: true,
          currency: true,
          partnerCommission: {
            select: {
              id: true,
              commissionReference: true,
              sourceType: true,
              sourceReferenceId: true,
              status: true,
            },
          },
        },
      },
      _count: {
        select: { items: true },
      },
      statusHistory: {
        take: 20,
        orderBy: [{ createdAt: "desc" }, { id: "desc" }],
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
      activities: {
        take: 20,
        orderBy: [{ createdAt: "desc" }, { id: "desc" }],
        select: {
          id: true,
          activityType: true,
          description: true,
          createdAt: true,
          performedByUser: {
            select: { id: true, firstName: true, lastName: true },
          },
        },
      },
    },
  });

  if (!payout) {
    throw new TenantResourceNotFoundError("Payout not found");
  }

  const latestAttempt = payout.processingAttempts[0] ?? null;
  const latestFailure = payout.failures[0] ?? null;
  const recon = payout.reconciliations[0] ?? null;

  return {
    id: payout.id,
    payoutReference: payout.payoutReference,
    status: payout.status,
    currency: payout.currency,
    grossAmount: payout.grossAmount.toFixed(4),
    adjustmentAmount: payout.adjustmentAmount.toFixed(4),
    netAmount: payout.netAmount.toFixed(4),
    paymentMethod: payout.paymentMethod,
    scheduledDate: payout.scheduledDate,
    completedAt: payout.completedAt,
    createdAt: payout.createdAt,
    updatedAt: payout.updatedAt,
    batch: payout.payoutBatch,
    partner: {
      id: payout.partner.id,
      partnerCode: payout.partner.partnerCode,
      name: formatPartnerName(payout.partner),
      status: payout.partner.status,
      contact: {
        email: payout.partner.email,
        phone: payout.partner.phone,
      },
      maskedBankAccount: payout.partner.bankAccounts[0] ?? null,
    },
    processing: {
      currentStatus: latestAttempt?.status ?? null,
      latestAttempt,
      providerReference:
        latestAttempt?.providerReference ?? payout.externalReference ?? null,
      completedAt: payout.completedAt,
      failureSummary: latestFailure ?? (payout.failureReason ? {
        failureMessage: payout.failureReason,
        occurredAt: payout.failedAt,
      } : null),
    },
    reconciliation: recon
      ? {
          id: recon.id,
          reconciliationReference: recon.reconciliationReference,
          status: recon.status,
          expectedAmount: recon.expectedAmount.toFixed(4),
          actualAmount: recon.actualAmount.toFixed(4),
          difference: recon.discrepancyAmount.toFixed(4),
          currency: recon.currency,
          externalReference: recon.externalReference,
          reconciliationSource: recon.reconciliationSource,
          statementDate: recon.statementDate,
          resolutionType: recon.resolutionType,
          resolutionReason: recon.resolutionReason,
          reconciledAt: recon.reconciledAt,
          reconciledBy: recon.reconciledByUser,
        }
      : null,
    financial: {
      commissionItemCount: payout._count.items,
      grossAmount: payout.grossAmount.toFixed(4),
      adjustmentAmount: payout.adjustmentAmount.toFixed(4),
      payableAmount: payout.netAmount.toFixed(4),
      items: payout.items.map((item) => ({
        id: item.id,
        commissionId: item.partnerCommission.id,
        commissionReference: item.partnerCommission.commissionReference,
        sourceType: item.partnerCommission.sourceType,
        sourceReferenceId: item.partnerCommission.sourceReferenceId,
        commissionStatus: item.partnerCommission.status,
        commissionAmount: item.commissionAmount.toFixed(4),
        adjustmentAmount: item.adjustmentAmount.toFixed(4),
        payableAmount: item.payableAmount.toFixed(4),
        currency: item.currency,
      })),
    },
    audit: {
      createdBy: payout.createdByUser,
      updatedBy: payout.updatedByUser,
      statusHistory: payout.statusHistory,
      activities: payout.activities,
    },
  };
}

export async function listPayoutItems(
  ctx: OrganizationContext,
  payoutId: string,
  query: ListPayoutItemsQuery,
) {
  const scope = createTenantScope(ctx);

  const payout = await prisma.payout.findUnique({
    where: {
      id_organizationId: {
        id: payoutId,
        organizationId: scope.organizationId,
      },
    },
    select: { id: true },
  });

  if (!payout) {
    throw new TenantResourceNotFoundError("Payout not found");
  }

  const dateFrom = parseDateBoundary(query.dateFrom, false);
  const dateTo = parseDateBoundary(query.dateTo, true);
  if (dateFrom && dateTo && dateFrom > dateTo) {
    throw new PayoutBatchError(
      "INVALID_DATE_RANGE",
      "dateFrom must be earlier than or equal to dateTo",
      400,
    );
  }

  const where: Prisma.PayoutItemWhereInput = {
    organizationId: scope.organizationId,
    payoutId,
    ...((dateFrom || dateTo) && {
      createdAt: {
        ...(dateFrom ? { gte: dateFrom } : {}),
        ...(dateTo ? { lte: dateTo } : {}),
      },
    }),
    ...((query.minAmount || query.maxAmount) && {
      payableAmount: {
        ...(query.minAmount ? { gte: query.minAmount } : {}),
        ...(query.maxAmount ? { lte: query.maxAmount } : {}),
      },
    }),
    ...((query.search || query.commissionStatus || query.sourceType) && {
      partnerCommission: {
        is: {
          organizationId: scope.organizationId,
          ...(query.commissionStatus
            ? { status: query.commissionStatus }
            : {}),
          ...(query.sourceType ? { sourceType: query.sourceType } : {}),
          ...(query.search && query.search.length > 0
            ? {
                commissionReference: {
                  contains: query.search,
                  mode: "insensitive",
                },
              }
            : {}),
        },
      },
    }),
  };

  const skip = (query.page - 1) * query.limit;
  const orderBy: Prisma.PayoutItemOrderByWithRelationInput[] = [
    { [query.sortBy]: query.sortOrder },
    { id: query.sortOrder },
  ];

  const [rows, total] = await Promise.all([
    prisma.payoutItem.findMany({
      where,
      skip,
      take: query.limit,
      orderBy,
      select: {
        id: true,
        commissionAmount: true,
        adjustmentAmount: true,
        payableAmount: true,
        currency: true,
        isActive: true,
        createdAt: true,
        partnerCommission: {
          select: {
            id: true,
            commissionReference: true,
            sourceType: true,
            sourceReferenceId: true,
            sourceReferenceCode: true,
            status: true,
            approvedAt: true,
          },
        },
      },
    }),
    prisma.payoutItem.count({ where }),
  ]);

  const totalPages = total === 0 ? 0 : Math.ceil(total / query.limit);

  return {
    items: rows.map((row) => ({
      id: row.id,
      commissionId: row.partnerCommission.id,
      commissionReference: row.partnerCommission.commissionReference,
      sourceType: row.partnerCommission.sourceType,
      sourceReferenceId: row.partnerCommission.sourceReferenceId,
      sourceReferenceCode: row.partnerCommission.sourceReferenceCode,
      commissionStatus: row.partnerCommission.status,
      originalCommissionAmount: row.commissionAmount.toFixed(4),
      adjustmentAmount: row.adjustmentAmount.toFixed(4),
      payableAmount: row.payableAmount.toFixed(4),
      currency: row.currency,
      isActive: row.isActive,
      commissionApprovedAt: row.partnerCommission.approvedAt,
      allocatedAt: row.createdAt,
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

export async function updateIndividualPayout(
  ctx: OrganizationContext,
  payoutId: string,
  input: UpdatePayoutInput,
) {
  const scope = createTenantScope(ctx);

  await prisma.$transaction(async (tx) => {
    const existing = await tx.payout.findUnique({
      where: {
        id_organizationId: {
          id: payoutId,
          organizationId: scope.organizationId,
        },
      },
      select: {
        id: true,
        payoutReference: true,
        status: true,
        payoutBatch: {
          select: { status: true },
        },
      },
    });

    if (!existing) {
      throw new TenantResourceNotFoundError("Payout not found");
    }

    if (
      existing.status !== "PENDING_REVIEW" ||
      existing.payoutBatch.status !== "DRAFT"
    ) {
      throw new PayoutBatchError(
        "INVALID_PAYOUT_STATUS",
        `Payout in status ${existing.status} (batch ${existing.payoutBatch.status}) cannot be updated`,
        409,
      );
    }

    const updated = await tx.payout.updateMany({
      where: {
        id: payoutId,
        organizationId: scope.organizationId,
        status: "PENDING_REVIEW",
      },
      data: {
        ...(input.scheduledDate !== undefined
          ? {
              scheduledDate:
                input.scheduledDate === null
                  ? null
                  : new Date(input.scheduledDate),
            }
          : {}),
        updatedById: ctx.userId,
      },
    });

    if (updated.count === 0) {
      throw new PayoutBatchError(
        "CONCURRENT_MODIFICATION",
        "Payout was modified concurrently; please retry",
        409,
      );
    }

    await tx.payoutActivity.create({
      data: {
        organizationId: scope.organizationId,
        payoutId,
        activityType: "PAYOUT_UPDATED",
        description: `Updated payout ${existing.payoutReference}`,
        metadata: {
          scheduledDate: input.scheduledDate ?? null,
        },
        performedById: ctx.userId,
      },
    });
  });

  return getPayoutById(ctx, payoutId);
}

export async function cancelIndividualPayout(
  ctx: OrganizationContext,
  payoutId: string,
  input: CancelPayoutInput,
) {
  const scope = createTenantScope(ctx);

  await prisma.$transaction(async (tx) => {
    const existing = await tx.payout.findUnique({
      where: {
        id_organizationId: {
          id: payoutId,
          organizationId: scope.organizationId,
        },
      },
      select: {
        id: true,
        payoutReference: true,
        payoutBatchId: true,
        status: true,
        payoutBatch: {
          select: { status: true },
        },
      },
    });

    if (!existing) {
      throw new TenantResourceNotFoundError("Payout not found");
    }

    if (existing.status === "COMPLETED") {
      throw new PayoutBatchError(
        "INVALID_PAYOUT_STATUS",
        "Completed payouts cannot be cancelled",
        409,
      );
    }

    if (existing.status === "PROCESSING") {
      throw new PayoutBatchError(
        "INVALID_PAYOUT_STATUS",
        "Payouts with execution in progress cannot be cancelled",
        409,
      );
    }

    if (existing.status === "CANCELLED") {
      throw new PayoutBatchError(
        "INVALID_PAYOUT_STATUS",
        "Payout is already cancelled",
        409,
      );
    }

    if (
      existing.payoutBatch.status === "PROCESSING" ||
      existing.payoutBatch.status === "COMPLETED" ||
      existing.payoutBatch.status === "PARTIALLY_COMPLETED"
    ) {
      throw new PayoutBatchError(
        "INVALID_BATCH_STATUS",
        `Cannot cancel individual payout when parent batch is ${existing.payoutBatch.status}`,
        409,
      );
    }

    const updated = await tx.payout.updateMany({
      where: {
        id: payoutId,
        organizationId: scope.organizationId,
        status: existing.status,
      },
      data: {
        status: "CANCELLED",
        updatedById: ctx.userId,
      },
    });

    if (updated.count === 0) {
      throw new PayoutBatchError(
        "CONCURRENT_MODIFICATION",
        "Payout was modified concurrently; please retry",
        409,
      );
    }

    // Preserve PayoutItem financial history while releasing commissions for future batches
    await tx.payoutItem.updateMany({
      where: {
        organizationId: scope.organizationId,
        payoutId,
        isActive: true,
      },
      data: {
        isActive: false,
      },
    });

    // Recompute parent batch totals across remaining non-cancelled payouts without altering batch status
    const remainingPayouts = await tx.payout.findMany({
      where: {
        organizationId: scope.organizationId,
        payoutBatchId: existing.payoutBatchId,
        status: { not: "CANCELLED" },
      },
      select: {
        netAmount: true,
        _count: { select: { items: true } },
      },
    });

    let batchTotal = ZERO;
    let totalItems = 0;
    for (const p of remainingPayouts) {
      batchTotal = batchTotal.add(p.netAmount);
      totalItems += p._count.items;
    }

    await tx.payoutBatch.update({
      where: {
        id_organizationId: {
          id: existing.payoutBatchId,
          organizationId: scope.organizationId,
        },
      },
      data: {
        totalAmount: batchTotal.toFixed(4),
        totalPayouts: remainingPayouts.length,
        totalCommissionItems: totalItems,
        updatedById: ctx.userId,
      },
    });

    await tx.payoutStatusHistory.create({
      data: {
        organizationId: scope.organizationId,
        payoutId,
        previousStatus: existing.status,
        newStatus: "CANCELLED",
        reason: input.reason,
        changedById: ctx.userId,
      },
    });

    await tx.payoutActivity.create({
      data: {
        organizationId: scope.organizationId,
        payoutId,
        activityType: "PAYOUT_CANCELLED",
        description: `Cancelled payout ${existing.payoutReference}`,
        metadata: { reason: input.reason },
        performedById: ctx.userId,
      },
    });
  });

  return getPayoutById(ctx, payoutId);
}
