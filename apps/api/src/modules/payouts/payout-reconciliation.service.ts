import { randomUUID } from "node:crypto";
import { Prisma } from "../../generated/prisma/client.js";
import { prisma } from "../../infrastructure/database/prisma.js";
import { TenantResourceNotFoundError } from "../../infrastructure/database/tenant-scope.js";
import { PayoutBatchError } from "./payout-eligibility.service.js";
import type {
  CreateReconciliationInput,
  ListPendingReconciliationQuery,
  ListReconciliationsQuery,
  ReconciliationSummaryQuery,
  ResolveReconciliationInput,
  ReviewReconciliationInput,
} from "./payout-reconciliation.schemas.js";

/**
 * Default tolerance policy: strict exact-match (0.0000).
 * No silent rounding or unapproved variance tolerance.
 */
export const RECONCILIATION_TOLERANCE_AMOUNT = new Prisma.Decimal("0.0000");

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

function formatPartnerDisplayName(partner: {
  partnerType: string;
  businessName: string | null;
  firstName: string | null;
  lastName: string | null;
}): string {
  if (partner.partnerType === "BUSINESS") {
    return partner.businessName ?? "Business Partner";
  }
  return `${partner.firstName ?? ""} ${partner.lastName ?? ""}`.trim() || "Partner";
}

function buildReconciliationReference(): string {
  return `REC-${Date.now().toString(36).toUpperCase()}-${randomUUID().slice(0, 6).toUpperCase()}`;
}

export async function listPendingReconciliations(
  organizationId: string,
  query: ListPendingReconciliationQuery,
) {
  const fromDate = parseDateBoundary(query.completedFrom, false);
  const toDate = parseDateBoundary(query.completedTo, true);
  if (fromDate && toDate && fromDate > toDate) {
    throw new PayoutBatchError(
      "INVALID_DATE_RANGE",
      "completedFrom must be earlier than or equal to completedTo",
      400,
    );
  }

  const where: Prisma.PayoutWhereInput = {
    organizationId,
    status: "COMPLETED",
    reconciliations: { none: {} },
    ...(query.batchId ? { payoutBatchId: query.batchId } : {}),
    ...(query.partnerId ? { partnerId: query.partnerId } : {}),
    ...(query.currency ? { currency: query.currency } : {}),
    ...((fromDate || toDate) && {
      completedAt: {
        ...(fromDate ? { gte: fromDate } : {}),
        ...(toDate ? { lte: toDate } : {}),
      },
    }),
  };

  const skip = (query.page - 1) * query.limit;

  const [total, payouts] = await Promise.all([
    prisma.payout.count({ where }),
    prisma.payout.findMany({
      where,
      skip,
      take: query.limit,
      orderBy: [{ [query.sortBy]: query.sortOrder }, { id: "asc" }],
      select: {
        id: true,
        payoutReference: true,
        payoutBatchId: true,
        partnerId: true,
        currency: true,
        grossAmount: true,
        adjustmentAmount: true,
        netAmount: true,
        status: true,
        externalReference: true,
        completedAt: true,
        createdAt: true,
        payoutBatch: {
          select: {
            id: true,
            batchReference: true,
            batchName: true,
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
          },
        },
        processingAttempts: {
          where: { status: "SUCCEEDED" },
          orderBy: { attemptNumber: "desc" },
          take: 1,
          select: {
            id: true,
            attemptNumber: true,
            providerName: true,
            providerReference: true,
            requestReference: true,
            isSimulated: true,
            completedAt: true,
          },
        },
      },
    }),
  ]);

  return {
    items: payouts.map((p) => {
      const latestAttempt = p.processingAttempts[0] ?? null;
      return {
        payoutId: p.id,
        payoutReference: p.payoutReference,
        batch: p.payoutBatch,
        partner: {
          id: p.partner.id,
          partnerCode: p.partner.partnerCode,
          displayName: formatPartnerDisplayName(p.partner),
        },
        currency: p.currency,
        expectedAmount: p.netAmount.toFixed(4),
        grossAmount: p.grossAmount.toFixed(4),
        adjustmentAmount: p.adjustmentAmount.toFixed(4),
        status: p.status,
        externalReference: p.externalReference,
        completedAt: p.completedAt,
        latestProcessingAttempt: latestAttempt,
      };
    }),
    pagination: {
      page: query.page,
      limit: query.limit,
      total,
      totalPages: Math.max(1, Math.ceil(total / query.limit)),
    },
  };
}

export async function createPayoutReconciliation(params: {
  organizationId: string;
  payoutId: string;
  userId: string;
  input: CreateReconciliationInput;
}) {
  const { organizationId, payoutId, userId, input } = params;
  const statementDate = parseDateBoundary(input.statementDate, false) ?? new Date();
  const actualAmount = new Prisma.Decimal(input.actualAmount);

  try {
    return await prisma.$transaction(async (tx) => {
      const payout = await tx.payout.findFirst({
        where: { id: payoutId, organizationId },
        select: {
          id: true,
          payoutBatchId: true,
          payoutReference: true,
          currency: true,
          netAmount: true,
          status: true,
          externalReference: true,
          processingAttempts: {
            where: { status: "SUCCEEDED" },
            orderBy: { attemptNumber: "desc" },
            take: 1,
            select: {
              id: true,
              providerReference: true,
              requestReference: true,
            },
          },
          reconciliations: {
            select: { id: true, reconciliationReference: true },
            take: 1,
          },
        },
      });

      if (!payout) {
        throw new TenantResourceNotFoundError("Payout not found");
      }

      if (payout.status !== "COMPLETED") {
        throw new PayoutBatchError(
          "PAYOUT_NOT_RECONCILABLE",
          `Only COMPLETED payouts can be reconciled (current status: ${payout.status})`,
          409,
        );
      }

      if (payout.reconciliations.length > 0) {
        throw new PayoutBatchError(
          "RECONCILIATION_ALREADY_EXISTS",
          `Payout ${payout.payoutReference} already has reconciliation ${payout.reconciliations[0].reconciliationReference}`,
          409,
        );
      }

      if (payout.currency !== input.currency) {
        throw new PayoutBatchError(
          "CURRENCY_MISMATCH",
          `Currency mismatch: expected ${payout.currency}, received ${input.currency}`,
          400,
        );
      }

      const expectedAmount = new Prisma.Decimal(payout.netAmount.toString());
      const difference = actualAmount.minus(expectedAmount);
      const isMatched = difference
        .abs()
        .lte(RECONCILIATION_TOLERANCE_AMOUNT);
      const status = isMatched ? "MATCHED" : "DISCREPANCY";

      const latestAttempt = payout.processingAttempts[0] ?? null;
      const resolvedExternalRef =
        input.externalReference ??
        latestAttempt?.providerReference ??
        payout.externalReference ??
        null;

      const reconciliationReference = buildReconciliationReference();
      const now = new Date();

      const created = await tx.payoutReconciliation.create({
        data: {
          organizationId,
          payoutId: payout.id,
          processingAttemptId: latestAttempt?.id ?? null,
          reconciliationReference,
          externalReference: resolvedExternalRef,
          reconciliationSource: input.reconciliationSource,
          statementDate,
          expectedAmount,
          actualAmount,
          currency: payout.currency,
          status,
          discrepancyAmount: difference,
          notes: input.notes ?? null,
          reconciledById: userId,
          reconciledAt: now,
        },
        select: {
          id: true,
          reconciliationReference: true,
          payoutId: true,
          processingAttemptId: true,
          externalReference: true,
          reconciliationSource: true,
          statementDate: true,
          expectedAmount: true,
          actualAmount: true,
          discrepancyAmount: true,
          currency: true,
          status: true,
          notes: true,
          reconciledById: true,
          reconciledAt: true,
          createdAt: true,
        },
      });

      await tx.payoutActivity.create({
        data: {
          organizationId,
          payoutBatchId: payout.payoutBatchId,
          payoutId: payout.id,
          activityType: isMatched
            ? "PAYOUT_RECONCILED"
            : "PAYOUT_RECONCILIATION_DISCREPANCY",
          description: isMatched
            ? `Payout ${payout.payoutReference} reconciled and matched (${payout.currency} ${actualAmount.toFixed(4)})`
            : `Payout ${payout.payoutReference} reconciliation discrepancy detected (expected ${payout.currency} ${expectedAmount.toFixed(4)}, actual ${actualAmount.toFixed(4)}, difference ${difference.toFixed(4)})`,
          metadata: {
            reconciliationId: created.id,
            reconciliationReference: created.reconciliationReference,
            status: created.status,
            expectedAmount: expectedAmount.toFixed(4),
            actualAmount: actualAmount.toFixed(4),
            discrepancyAmount: difference.toFixed(4),
            currency: payout.currency,
            reconciliationSource: input.reconciliationSource,
          },
          performedById: userId,
        },
      });

      return {
        ...created,
        expectedAmount: created.expectedAmount.toFixed(4),
        actualAmount: created.actualAmount.toFixed(4),
        discrepancyAmount: created.discrepancyAmount.toFixed(4),
      };
    });
  } catch (error) {
    if (
      error instanceof Prisma.PrismaClientKnownRequestError &&
      error.code === "P2002"
    ) {
      throw new PayoutBatchError(
        "RECONCILIATION_ALREADY_EXISTS",
        "Payout has already been reconciled",
        409,
      );
    }
    throw error;
  }
}

export async function listReconciliations(
  organizationId: string,
  query: ListReconciliationsQuery,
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

  const minAmt = query.minAmount ? new Prisma.Decimal(query.minAmount) : undefined;
  const maxAmt = query.maxAmount ? new Prisma.Decimal(query.maxAmount) : undefined;
  if (minAmt && maxAmt && minAmt.gt(maxAmt)) {
    throw new PayoutBatchError(
      "INVALID_AMOUNT_RANGE",
      "minAmount must be less than or equal to maxAmount",
      400,
    );
  }

  const where: Prisma.PayoutReconciliationWhereInput = {
    organizationId,
    ...(query.status ? { status: query.status } : {}),
    ...(query.currency ? { currency: query.currency } : {}),
    ...((fromDate || toDate) && {
      reconciledAt: {
        ...(fromDate ? { gte: fromDate } : {}),
        ...(toDate ? { lte: toDate } : {}),
      },
    }),
    ...((minAmt || maxAmt) && {
      actualAmount: {
        ...(minAmt ? { gte: minAmt } : {}),
        ...(maxAmt ? { lte: maxAmt } : {}),
      },
    }),
    ...((query.partnerId || query.batchId) && {
      payout: {
        ...(query.partnerId ? { partnerId: query.partnerId } : {}),
        ...(query.batchId ? { payoutBatchId: query.batchId } : {}),
      },
    }),
    ...(query.search
      ? {
          OR: [
            {
              reconciliationReference: {
                contains: query.search,
                mode: "insensitive",
              },
            },
            {
              externalReference: {
                contains: query.search,
                mode: "insensitive",
              },
            },
            {
              payout: {
                payoutReference: {
                  contains: query.search,
                  mode: "insensitive",
                },
              },
            },
            {
              payout: {
                payoutBatch: {
                  batchReference: {
                    contains: query.search,
                    mode: "insensitive",
                  },
                },
              },
            },
          ],
        }
      : {}),
  };

  const skip = (query.page - 1) * query.limit;

  const [total, rows] = await Promise.all([
    prisma.payoutReconciliation.count({ where }),
    prisma.payoutReconciliation.findMany({
      where,
      skip,
      take: query.limit,
      orderBy: [{ [query.sortBy]: query.sortOrder }, { id: "asc" }],
      select: {
        id: true,
        reconciliationReference: true,
        externalReference: true,
        reconciliationSource: true,
        statementDate: true,
        expectedAmount: true,
        actualAmount: true,
        discrepancyAmount: true,
        currency: true,
        status: true,
        reconciledAt: true,
        createdAt: true,
        reconciledByUser: {
          select: {
            id: true,
            firstName: true,
            lastName: true,
          },
        },
        payout: {
          select: {
            id: true,
            payoutReference: true,
            payoutBatch: {
              select: {
                id: true,
                batchReference: true,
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
              },
            },
          },
        },
      },
    }),
  ]);

  return {
    items: rows.map((row) => ({
      id: row.id,
      reconciliationReference: row.reconciliationReference,
      payoutId: row.payout.id,
      payoutReference: row.payout.payoutReference,
      batchId: row.payout.payoutBatch.id,
      batchReference: row.payout.payoutBatch.batchReference,
      partner: {
        id: row.payout.partner.id,
        partnerCode: row.payout.partner.partnerCode,
        displayName: formatPartnerDisplayName(row.payout.partner),
      },
      expectedAmount: row.expectedAmount.toFixed(4),
      actualAmount: row.actualAmount.toFixed(4),
      difference: row.discrepancyAmount.toFixed(4),
      currency: row.currency,
      status: row.status,
      externalReference: row.externalReference,
      reconciliationSource: row.reconciliationSource,
      statementDate: row.statementDate,
      reconciledAt: row.reconciledAt,
      reconciledBy: row.reconciledByUser,
    })),
    pagination: {
      page: query.page,
      limit: query.limit,
      total,
      totalPages: Math.max(1, Math.ceil(total / query.limit)),
    },
  };
}

export async function getReconciliationDetails(
  organizationId: string,
  reconciliationId: string,
) {
  const row = await prisma.payoutReconciliation.findFirst({
    where: { id: reconciliationId, organizationId },
    select: {
      id: true,
      reconciliationReference: true,
      externalReference: true,
      reconciliationSource: true,
      statementDate: true,
      expectedAmount: true,
      actualAmount: true,
      discrepancyAmount: true,
      currency: true,
      status: true,
      notes: true,
      reconciledAt: true,
      reviewedAt: true,
      reviewComments: true,
      resolvedAt: true,
      resolutionType: true,
      resolutionReason: true,
      resolutionNotes: true,
      supportingReference: true,
      createdAt: true,
      updatedAt: true,
      reconciledByUser: {
        select: { id: true, firstName: true, lastName: true },
      },
      reviewedByUser: {
        select: { id: true, firstName: true, lastName: true },
      },
      resolvedByUser: {
        select: { id: true, firstName: true, lastName: true },
      },
      processingAttempt: {
        select: {
          id: true,
          attemptNumber: true,
          providerName: true,
          providerReference: true,
          requestReference: true,
          isSimulated: true,
          completedAt: true,
        },
      },
      payout: {
        select: {
          id: true,
          payoutReference: true,
          status: true,
          currency: true,
          grossAmount: true,
          adjustmentAmount: true,
          netAmount: true,
          completedAt: true,
          payoutBatch: {
            select: {
              id: true,
              batchReference: true,
              batchName: true,
              status: true,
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
            },
          },
          activities: {
            where: {
              activityType: {
                in: [
                  "PAYOUT_RECONCILED",
                  "PAYOUT_RECONCILIATION_DISCREPANCY",
                  "PAYOUT_RECONCILIATION_REVIEWED",
                  "PAYOUT_RECONCILIATION_RESOLVED",
                  "PAYOUT_RECONCILIATION_REJECTED",
                ],
              },
            },
            orderBy: { createdAt: "desc" },
            take: 25,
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
          },
        },
      },
    },
  });

  if (!row) {
    throw new TenantResourceNotFoundError("Payout reconciliation not found");
  }

  return {
    id: row.id,
    reconciliationReference: row.reconciliationReference,
    status: row.status,
    expectedAmount: row.expectedAmount.toFixed(4),
    actualAmount: row.actualAmount.toFixed(4),
    difference: row.discrepancyAmount.toFixed(4),
    currency: row.currency,
    externalReference: row.externalReference,
    reconciliationSource: row.reconciliationSource,
    statementDate: row.statementDate,
    notes: row.notes,
    reconciledAt: row.reconciledAt,
    reconciledBy: row.reconciledByUser,
    reviewedAt: row.reviewedAt,
    reviewedBy: row.reviewedByUser,
    reviewComments: row.reviewComments,
    resolvedAt: row.resolvedAt,
    resolvedBy: row.resolvedByUser,
    resolutionType: row.resolutionType,
    resolutionReason: row.resolutionReason,
    resolutionNotes: row.resolutionNotes,
    supportingReference: row.supportingReference,
    processingAttempt: row.processingAttempt,
    payout: {
      id: row.payout.id,
      payoutReference: row.payout.payoutReference,
      status: row.payout.status,
      currency: row.payout.currency,
      grossAmount: row.payout.grossAmount.toFixed(4),
      adjustmentAmount: row.payout.adjustmentAmount.toFixed(4),
      netAmount: row.payout.netAmount.toFixed(4),
      completedAt: row.payout.completedAt,
      partner: {
        id: row.payout.partner.id,
        partnerCode: row.payout.partner.partnerCode,
        displayName: formatPartnerDisplayName(row.payout.partner),
      },
    },
    batch: row.payout.payoutBatch,
    activities: row.payout.activities,
    createdAt: row.createdAt,
    updatedAt: row.updatedAt,
  };
}

export async function reviewReconciliationDiscrepancy(params: {
  organizationId: string;
  reconciliationId: string;
  userId: string;
  input: ReviewReconciliationInput;
}) {
  const { organizationId, reconciliationId, userId, input } = params;

  return prisma.$transaction(async (tx) => {
    const existing = await tx.payoutReconciliation.findFirst({
      where: { id: reconciliationId, organizationId },
      select: {
        id: true,
        reconciliationReference: true,
        status: true,
        payoutId: true,
        payout: {
          select: {
            payoutBatchId: true,
            payoutReference: true,
          },
        },
      },
    });

    if (!existing) {
      throw new TenantResourceNotFoundError("Payout reconciliation not found");
    }

    const allowedFrom: Array<"DISCREPANCY" | "UNDER_REVIEW"> =
      input.action === "START_REVIEW"
        ? ["DISCREPANCY"]
        : ["DISCREPANCY", "UNDER_REVIEW"];

    if (
      !allowedFrom.includes(
        existing.status as "DISCREPANCY" | "UNDER_REVIEW",
      )
    ) {
      throw new PayoutBatchError(
        "INVALID_RECONCILIATION_TRANSITION",
        `Cannot ${input.action} reconciliation in status ${existing.status}`,
        409,
      );
    }

    const targetStatus =
      input.action === "START_REVIEW" ? "UNDER_REVIEW" : "REJECTED";
    const now = new Date();

    const updated = await tx.payoutReconciliation.updateMany({
      where: {
        id: reconciliationId,
        organizationId,
        status: { in: allowedFrom },
      },
      data: {
        status: targetStatus,
        reviewedById: userId,
        reviewedAt: now,
        reviewComments: input.comments,
        ...(input.action === "REJECT" && input.reason
          ? { resolutionReason: input.reason }
          : {}),
      },
    });

    if (updated.count !== 1) {
      throw new PayoutBatchError(
        "CONCURRENT_RECONCILIATION_MODIFICATION",
        "Reconciliation status was modified concurrently",
        409,
      );
    }

    await tx.payoutActivity.create({
      data: {
        organizationId,
        payoutBatchId: existing.payout.payoutBatchId,
        payoutId: existing.payoutId,
        activityType:
          targetStatus === "UNDER_REVIEW"
            ? "PAYOUT_RECONCILIATION_REVIEWED"
            : "PAYOUT_RECONCILIATION_REJECTED",
        description:
          targetStatus === "UNDER_REVIEW"
            ? `Reconciliation ${existing.reconciliationReference} moved to UNDER_REVIEW`
            : `Reconciliation ${existing.reconciliationReference} discrepancy rejected: ${input.reason}`,
        metadata: {
          reconciliationId: existing.id,
          reconciliationReference: existing.reconciliationReference,
          previousStatus: existing.status,
          newStatus: targetStatus,
          comments: input.comments,
          reason: input.reason ?? null,
        },
        performedById: userId,
      },
    });

    return tx.payoutReconciliation.findFirstOrThrow({
      where: { id: reconciliationId, organizationId },
      select: {
        id: true,
        reconciliationReference: true,
        status: true,
        expectedAmount: true,
        actualAmount: true,
        discrepancyAmount: true,
        currency: true,
        reviewedById: true,
        reviewedAt: true,
        reviewComments: true,
        resolutionReason: true,
      },
    });
  });
}

export async function resolveReconciliationDiscrepancy(params: {
  organizationId: string;
  reconciliationId: string;
  userId: string;
  input: ResolveReconciliationInput;
}) {
  const { organizationId, reconciliationId, userId, input } = params;

  return prisma.$transaction(async (tx) => {
    const existing = await tx.payoutReconciliation.findFirst({
      where: { id: reconciliationId, organizationId },
      select: {
        id: true,
        reconciliationReference: true,
        status: true,
        payoutId: true,
        payout: {
          select: {
            payoutBatchId: true,
            payoutReference: true,
          },
        },
      },
    });

    if (!existing) {
      throw new TenantResourceNotFoundError("Payout reconciliation not found");
    }

    const allowedFrom: Array<"DISCREPANCY" | "UNDER_REVIEW"> = [
      "DISCREPANCY",
      "UNDER_REVIEW",
    ];

    if (
      !allowedFrom.includes(
        existing.status as "DISCREPANCY" | "UNDER_REVIEW",
      )
    ) {
      throw new PayoutBatchError(
        "INVALID_RECONCILIATION_TRANSITION",
        `Cannot resolve reconciliation in status ${existing.status}`,
        409,
      );
    }

    const now = new Date();
    const updated = await tx.payoutReconciliation.updateMany({
      where: {
        id: reconciliationId,
        organizationId,
        status: { in: allowedFrom },
      },
      data: {
        status: "RESOLVED",
        resolvedById: userId,
        resolvedAt: now,
        resolutionType: input.resolutionType,
        resolutionReason: input.resolutionReason,
        resolutionNotes: input.resolutionNotes ?? null,
        supportingReference: input.supportingReference ?? null,
      },
    });

    if (updated.count !== 1) {
      throw new PayoutBatchError(
        "CONCURRENT_RECONCILIATION_MODIFICATION",
        "Reconciliation status was modified concurrently",
        409,
      );
    }

    await tx.payoutActivity.create({
      data: {
        organizationId,
        payoutBatchId: existing.payout.payoutBatchId,
        payoutId: existing.payoutId,
        activityType: "PAYOUT_RECONCILIATION_RESOLVED",
        description: `Reconciliation ${existing.reconciliationReference} resolved (${input.resolutionType}): ${input.resolutionReason}`,
        metadata: {
          reconciliationId: existing.id,
          reconciliationReference: existing.reconciliationReference,
          previousStatus: existing.status,
          newStatus: "RESOLVED",
          resolutionType: input.resolutionType,
          resolutionReason: input.resolutionReason,
          supportingReference: input.supportingReference ?? null,
        },
        performedById: userId,
      },
    });

    return tx.payoutReconciliation.findFirstOrThrow({
      where: { id: reconciliationId, organizationId },
      select: {
        id: true,
        reconciliationReference: true,
        status: true,
        expectedAmount: true,
        actualAmount: true,
        discrepancyAmount: true,
        currency: true,
        resolvedById: true,
        resolvedAt: true,
        resolutionType: true,
        resolutionReason: true,
        resolutionNotes: true,
        supportingReference: true,
      },
    });
  });
}

export async function getReconciliationSummary(
  organizationId: string,
  query: ReconciliationSummaryQuery,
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

  const completedPayoutWhere: Prisma.PayoutWhereInput = {
    organizationId,
    status: "COMPLETED",
    ...(query.currency ? { currency: query.currency } : {}),
    ...((fromDate || toDate) && {
      completedAt: {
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

  const [totalEligiblePayouts, reconciliations] = await Promise.all([
    prisma.payout.count({ where: completedPayoutWhere }),
    prisma.payoutReconciliation.findMany({
      where: reconWhere,
      select: {
        status: true,
        currency: true,
        expectedAmount: true,
        actualAmount: true,
        discrepancyAmount: true,
      },
    }),
  ]);

  let matchedCount = 0;
  let discrepancyCount = 0;
  let underReviewCount = 0;
  let resolvedCount = 0;
  let rejectedCount = 0;

  const currencyMap = new Map<
    string,
    {
      currency: string;
      count: number;
      expectedAmount: Prisma.Decimal;
      actualAmount: Prisma.Decimal;
      discrepancyAmount: Prisma.Decimal;
    }
  >();

  for (const r of reconciliations) {
    if (r.status === "MATCHED") matchedCount += 1;
    else if (r.status === "DISCREPANCY") discrepancyCount += 1;
    else if (r.status === "UNDER_REVIEW") underReviewCount += 1;
    else if (r.status === "RESOLVED") resolvedCount += 1;
    else if (r.status === "REJECTED") rejectedCount += 1;

    const existing = currencyMap.get(r.currency) ?? {
      currency: r.currency,
      count: 0,
      expectedAmount: new Prisma.Decimal(0),
      actualAmount: new Prisma.Decimal(0),
      discrepancyAmount: new Prisma.Decimal(0),
    };
    existing.count += 1;
    existing.expectedAmount = existing.expectedAmount.plus(
      new Prisma.Decimal(r.expectedAmount.toString()),
    );
    existing.actualAmount = existing.actualAmount.plus(
      new Prisma.Decimal(r.actualAmount.toString()),
    );
    existing.discrepancyAmount = existing.discrepancyAmount.plus(
      new Prisma.Decimal(r.discrepancyAmount.toString()),
    );
    currencyMap.set(r.currency, existing);
  }

  return {
    dateRange: {
      dateFrom: fromDate ? fromDate.toISOString() : null,
      dateTo: toDate ? toDate.toISOString() : null,
    },
    counts: {
      totalEligiblePayouts,
      totalReconciledPayouts: reconciliations.length,
      matchedCount,
      discrepancyCount,
      underReviewCount,
      resolvedCount,
      rejectedCount,
    },
    totalsByCurrency: Array.from(currencyMap.values())
      .sort((a, b) => a.currency.localeCompare(b.currency))
      .map((entry) => ({
        currency: entry.currency,
        count: entry.count,
        totalExpectedAmount: entry.expectedAmount.toFixed(4),
        totalActualAmount: entry.actualAmount.toFixed(4),
        totalDifference: entry.discrepancyAmount.toFixed(4),
      })),
  };
}
