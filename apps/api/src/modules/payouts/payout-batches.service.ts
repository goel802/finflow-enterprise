import { createHash } from "node:crypto";
import type { OrganizationContext } from "../../common/types/express.js";
import { Prisma } from "../../generated/prisma/client.js";
import { prisma } from "../../infrastructure/database/prisma.js";
import {
  TenantResourceNotFoundError,
  createTenantScope,
} from "../../infrastructure/database/tenant-scope.js";
import {
  PayoutBatchError,
  validateAndLockEligibleCommissions,
  type EligibleCommissionForPayout,
} from "./payout-eligibility.service.js";
import type {
  CancelDraftPayoutBatchInput,
  CreatePayoutBatchInput,
  ListPayoutBatchesQuery,
  UpdateDraftPayoutBatchInput,
} from "./payout-batches.schemas.js";

const Decimal = Prisma.Decimal;
const ZERO = new Decimal(0);
const BATCH_REF_PREFIX = "BAT-";
const PAYOUT_REF_PREFIX = "PAY-";
const REF_PAD = 6;
const IDEMPOTENCY_TTL_MS = 24 * 60 * 60 * 1000;

function formatRef(prefix: string, seq: number): string {
  return `${prefix}${String(seq).padStart(REF_PAD, "0")}`;
}

function parseRefSeq(prefix: string, ref: string): number {
  if (!ref.startsWith(prefix)) {
    return 0;
  }
  const num = ref.slice(prefix.length);
  if (!/^\d+$/.test(num)) {
    return 0;
  }
  const parsed = Number.parseInt(num, 10);
  return Number.isSafeInteger(parsed) && parsed > 0 ? parsed : 0;
}

async function generateNextBatchReference(
  tx: Prisma.TransactionClient,
  organizationId: string,
): Promise<string> {
  await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${`payout_batch_ref:${organizationId}`}))`;

  const existing = await tx.payoutBatch.findMany({
    where: {
      organizationId,
      batchReference: { startsWith: BATCH_REF_PREFIX },
    },
    select: { batchReference: true },
  });

  let maxSeq = 0;
  for (const row of existing) {
    const seq = parseRefSeq(BATCH_REF_PREFIX, row.batchReference);
    if (seq > maxSeq) {
      maxSeq = seq;
    }
  }
  return formatRef(BATCH_REF_PREFIX, maxSeq + 1);
}

async function getNextPayoutSequenceStart(
  tx: Prisma.TransactionClient,
  organizationId: string,
): Promise<number> {
  await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${`payout_ref:${organizationId}`}))`;

  const existing = await tx.payout.findMany({
    where: {
      organizationId,
      payoutReference: { startsWith: PAYOUT_REF_PREFIX },
    },
    select: { payoutReference: true },
  });

  let maxSeq = 0;
  for (const row of existing) {
    const seq = parseRefSeq(PAYOUT_REF_PREFIX, row.payoutReference);
    if (seq > maxSeq) {
      maxSeq = seq;
    }
  }
  return maxSeq + 1;
}

function hashBatchRequest(input: CreatePayoutBatchInput): string {
  const canonical = JSON.stringify({
    batchName: input.batchName,
    currency: input.currency,
    scheduledDate: input.scheduledDate ?? null,
    commissionIds: input.commissionIds,
  });
  return createHash("sha256").update(canonical).digest("hex");
}

export async function createPayoutBatch(
  ctx: OrganizationContext,
  input: CreatePayoutBatchInput,
  idempotencyKey?: string,
) {
  const scope = createTenantScope(ctx);
  const scheduledDate = input.scheduledDate
    ? new Date(input.scheduledDate)
    : null;
  const requestHash = idempotencyKey ? hashBatchRequest(input) : null;

  const outcome = await prisma.$transaction(async (tx) => {
    if (idempotencyKey && requestHash) {
      await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${`payout_batch_idem:${scope.organizationId}:${idempotencyKey}`}))`;

      const existingKey = await tx.payoutIdempotencyKey.findUnique({
        where: {
          organizationId_idempotencyKey: {
            organizationId: scope.organizationId,
            idempotencyKey,
          },
        },
      });

      if (existingKey) {
        if (existingKey.expiresAt.getTime() > Date.now()) {
          if (existingKey.requestHash !== requestHash) {
            throw new PayoutBatchError(
              "IDEMPOTENCY_KEY_CONFLICT",
              "Idempotency-Key was already used with a different request payload",
              409,
            );
          }
          return {
            batchId: existingKey.payoutBatchId,
            idempotentReplay: true,
          };
        }

        await tx.payoutIdempotencyKey.delete({
          where: { id: existingKey.id },
        });
      }
    }

    const eligible = await validateAndLockEligibleCommissions(
      tx,
      scope.organizationId,
      input.currency,
      input.commissionIds,
    );

    const groupedByPartner = new Map<string, EligibleCommissionForPayout[]>();
    for (const comm of eligible) {
      const list = groupedByPartner.get(comm.partnerId) ?? [];
      list.push(comm);
      groupedByPartner.set(comm.partnerId, list);
    }

    let batchTotal = ZERO;
    const partnerGroups = Array.from(groupedByPartner.entries()).map(
      ([partnerId, items]) => {
        let grossAmount = ZERO;
        let adjustmentAmount = ZERO;
        let netAmount = ZERO;
        for (const item of items) {
          grossAmount = grossAmount.add(item.commissionAmount);
          adjustmentAmount = adjustmentAmount.add(item.adjustmentAmount);
          netAmount = netAmount.add(item.payableAmount);
        }
        batchTotal = batchTotal.add(netAmount);
        return {
          partnerId,
          items,
          grossAmount,
          adjustmentAmount,
          netAmount,
        };
      },
    );

    const batchReference = await generateNextBatchReference(
      tx,
      scope.organizationId,
    );
    let payoutSeq = await getNextPayoutSequenceStart(tx, scope.organizationId);

    const batch = await tx.payoutBatch.create({
      data: {
        organizationId: scope.organizationId,
        batchReference,
        batchName: input.batchName,
        currency: input.currency,
        totalAmount: batchTotal.toFixed(4),
        totalPayouts: partnerGroups.length,
        totalCommissionItems: eligible.length,
        status: "DRAFT",
        scheduledDate,
        createdById: ctx.userId,
        updatedById: ctx.userId,
      },
      select: { id: true, batchReference: true },
    });

    for (const group of partnerGroups) {
      const payoutReference = formatRef(PAYOUT_REF_PREFIX, payoutSeq);
      payoutSeq += 1;

      const payout = await tx.payout.create({
        data: {
          organizationId: scope.organizationId,
          payoutBatchId: batch.id,
          partnerId: group.partnerId,
          payoutReference,
          currency: input.currency,
          grossAmount: group.grossAmount.toFixed(4),
          adjustmentAmount: group.adjustmentAmount.toFixed(4),
          netAmount: group.netAmount.toFixed(4),
          status: "PENDING_REVIEW",
          scheduledDate,
          createdById: ctx.userId,
          updatedById: ctx.userId,
        },
        select: { id: true },
      });

      await tx.payoutItem.createMany({
        data: group.items.map((item) => ({
          organizationId: scope.organizationId,
          payoutId: payout.id,
          partnerCommissionId: item.id,
          commissionAmount: item.commissionAmount.toFixed(4),
          adjustmentAmount: item.adjustmentAmount.toFixed(4),
          payableAmount: item.payableAmount.toFixed(4),
          currency: input.currency,
          isActive: true,
        })),
      });
    }

    await tx.payoutStatusHistory.create({
      data: {
        organizationId: scope.organizationId,
        payoutBatchId: batch.id,
        previousStatus: null,
        newStatus: "DRAFT",
        reason: "Payout batch created",
        changedById: ctx.userId,
      },
    });

    await tx.payoutActivity.create({
      data: {
        organizationId: scope.organizationId,
        payoutBatchId: batch.id,
        activityType: "BATCH_CREATED",
        description: `Created payout batch ${batchReference} (${input.currency} ${batchTotal.toFixed(2)})`,
        metadata: {
          batchReference,
          currency: input.currency,
          totalPayouts: partnerGroups.length,
          totalCommissionItems: eligible.length,
        },
        performedById: ctx.userId,
      },
    });

    if (idempotencyKey && requestHash) {
      await tx.payoutIdempotencyKey.create({
        data: {
          organizationId: scope.organizationId,
          idempotencyKey,
          requestHash,
          payoutBatchId: batch.id,
          expiresAt: new Date(Date.now() + IDEMPOTENCY_TTL_MS),
        },
      });
    }

    return {
      batchId: batch.id,
      idempotentReplay: false,
    };
  });

  const batchDetails = await getPayoutBatchById(ctx, outcome.batchId);
  return {
    batch: batchDetails,
    idempotentReplay: outcome.idempotentReplay,
  };
}

export async function listPayoutBatches(
  ctx: OrganizationContext,
  query: ListPayoutBatchesQuery,
) {
  const scope = createTenantScope(ctx);
  const where: Prisma.PayoutBatchWhereInput = {
    organizationId: scope.organizationId,
    deletedAt: null,
  };

  if (query.status) {
    where.status = query.status;
  }
  if (query.currency) {
    where.currency = query.currency;
  }
  if (query.createdById) {
    where.createdById = query.createdById;
  }
  if (query.dateFrom || query.dateTo) {
    const fromD = query.dateFrom ? new Date(query.dateFrom) : undefined;
    const toD = query.dateTo ? new Date(query.dateTo) : undefined;
    where.createdAt = {
      ...(fromD ? { gte: fromD } : {}),
      ...(toD ? { lte: toD } : {}),
    };
  }
  if (query.minAmount || query.maxAmount) {
    where.totalAmount = {
      ...(query.minAmount ? { gte: query.minAmount } : {}),
      ...(query.maxAmount ? { lte: query.maxAmount } : {}),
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
  if (query.search && query.search.length > 0) {
    where.OR = [
      { batchReference: { contains: query.search, mode: "insensitive" } },
      { batchName: { contains: query.search, mode: "insensitive" } },
    ];
  }

  const skip = (query.page - 1) * query.limit;
  const orderBy: Prisma.PayoutBatchOrderByWithRelationInput[] = [
    { [query.sortBy]: query.sortOrder },
    { id: query.sortOrder },
  ];

  const [rows, total] = await Promise.all([
    prisma.payoutBatch.findMany({
      where,
      skip,
      take: query.limit,
      orderBy,
      select: {
        id: true,
        batchReference: true,
        batchName: true,
        currency: true,
        totalAmount: true,
        totalPayouts: true,
        totalCommissionItems: true,
        status: true,
        scheduledDate: true,
        createdAt: true,
        updatedAt: true,
      },
    }),
    prisma.payoutBatch.count({ where }),
  ]);

  const totalPages = total === 0 ? 0 : Math.ceil(total / query.limit);

  return {
    items: rows.map((r) => ({
      id: r.id,
      batchReference: r.batchReference,
      batchName: r.batchName,
      currency: r.currency,
      totalAmount: r.totalAmount.toFixed(4),
      totalPayouts: r.totalPayouts,
      totalCommissionItems: r.totalCommissionItems,
      status: r.status,
      scheduledDate: r.scheduledDate,
      createdAt: r.createdAt,
      updatedAt: r.updatedAt,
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

export async function getPayoutBatchById(
  ctx: OrganizationContext,
  batchId: string,
) {
  const scope = createTenantScope(ctx);

  const batch = await prisma.payoutBatch.findUnique({
    where: {
      id_organizationId: {
        id: batchId,
        organizationId: scope.organizationId,
      },
    },
    select: {
      id: true,
      batchReference: true,
      batchName: true,
      currency: true,
      totalAmount: true,
      totalPayouts: true,
      totalCommissionItems: true,
      status: true,
      scheduledDate: true,
      submittedAt: true,
      approvedAt: true,
      processedAt: true,
      completedAt: true,
      rejectedAt: true,
      rejectionReason: true,
      createdAt: true,
      updatedAt: true,
      createdByUser: {
        select: { id: true, firstName: true, lastName: true },
      },
      updatedByUser: {
        select: { id: true, firstName: true, lastName: true },
      },
      payouts: {
        take: 100,
        orderBy: [{ payoutReference: "asc" }],
        select: {
          id: true,
          payoutReference: true,
          currency: true,
          grossAmount: true,
          adjustmentAmount: true,
          netAmount: true,
          status: true,
          reconciliations: {
            take: 1,
            select: {
              status: true,
              actualAmount: true,
              discrepancyAmount: true,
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
          items: {
            take: 100,
            orderBy: [{ createdAt: "asc" }],
            select: {
              id: true,
              commissionAmount: true,
              adjustmentAmount: true,
              payableAmount: true,
              currency: true,
              isActive: true,
              partnerCommission: {
                select: {
                  id: true,
                  commissionReference: true,
                  earnedAt: true,
                },
              },
            },
          },
        },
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
      approvals: {
        take: 10,
        orderBy: [{ createdAt: "desc" }],
        select: {
          id: true,
          action: true,
          previousStatus: true,
          newStatus: true,
          comments: true,
          createdAt: true,
          performedByUser: {
            select: { id: true, firstName: true, lastName: true },
          },
        },
      },
    },
  });

  if (!batch) {
    throw new TenantResourceNotFoundError("Payout batch not found");
  }

  let completedCount = 0;
  let failedCount = 0;
  let processingCount = 0;
  let pendingCount = 0;
  let totalReconciled = 0;
  let matchedCount = 0;
  let discrepancyCount = 0;
  let underReviewCount = 0;
  let resolvedCount = 0;
  let rejectedCount = 0;

  const currencyTotals = new Map<
    string,
    {
      currency: string;
      expectedAmount: Prisma.Decimal;
      actualProcessedAmount: Prisma.Decimal;
    }
  >();

  for (const p of batch.payouts) {
    if (p.status === "COMPLETED") completedCount += 1;
    else if (p.status === "FAILED") failedCount += 1;
    else if (p.status === "PROCESSING") processingCount += 1;
    else if (p.status === "PENDING_REVIEW" || p.status === "APPROVED") {
      pendingCount += 1;
    }

    const curr = currencyTotals.get(p.currency) ?? {
      currency: p.currency,
      expectedAmount: new Decimal(0),
      actualProcessedAmount: new Decimal(0),
    };
    curr.expectedAmount = curr.expectedAmount.plus(p.netAmount);
    if (p.status === "COMPLETED") {
      curr.actualProcessedAmount = curr.actualProcessedAmount.plus(p.netAmount);
    }
    currencyTotals.set(p.currency, curr);

    const rec = p.reconciliations[0];
    if (rec) {
      totalReconciled += 1;
      if (rec.status === "MATCHED") matchedCount += 1;
      else if (rec.status === "DISCREPANCY") discrepancyCount += 1;
      else if (rec.status === "UNDER_REVIEW") underReviewCount += 1;
      else if (rec.status === "RESOLVED") resolvedCount += 1;
      else if (rec.status === "REJECTED") rejectedCount += 1;
    }
  }

  return {
    id: batch.id,
    batchReference: batch.batchReference,
    batchName: batch.batchName,
    currency: batch.currency,
    totalAmount: batch.totalAmount.toFixed(4),
    totalPayouts: batch.totalPayouts,
    totalCommissionItems: batch.totalCommissionItems,
    status: batch.status,
    scheduledDate: batch.scheduledDate,
    submittedAt: batch.submittedAt,
    approvedAt: batch.approvedAt,
    processedAt: batch.processedAt,
    completedAt: batch.completedAt,
    rejectedAt: batch.rejectedAt,
    rejectionReason: batch.rejectionReason,
    createdBy: batch.createdByUser,
    updatedBy: batch.updatedByUser,
    processingSummary: {
      payoutCount: batch.payouts.length,
      completedCount,
      failedCount,
      processingCount,
      pendingCount,
    },
    totalsByCurrency: Array.from(currencyTotals.values()).map((c) => ({
      currency: c.currency,
      expectedAmount: c.expectedAmount.toFixed(4),
      actualProcessedAmount: c.actualProcessedAmount.toFixed(4),
    })),
    reconciliationSummary: {
      totalReconciled,
      matchedCount,
      discrepancyCount,
      underReviewCount,
      resolvedCount,
      rejectedCount,
    },
    approvals: batch.approvals,
    payouts: batch.payouts.map((p) => ({
      id: p.id,
      payoutReference: p.payoutReference,
      currency: p.currency,
      grossAmount: p.grossAmount.toFixed(4),
      adjustmentAmount: p.adjustmentAmount.toFixed(4),
      netAmount: p.netAmount.toFixed(4),
      status: p.status,
      partner: p.partner,
      items: p.items.map((item) => ({
        id: item.id,
        commissionId: item.partnerCommission.id,
        commissionReference: item.partnerCommission.commissionReference,
        earnedAt: item.partnerCommission.earnedAt,
        commissionAmount: item.commissionAmount.toFixed(4),
        adjustmentAmount: item.adjustmentAmount.toFixed(4),
        payableAmount: item.payableAmount.toFixed(4),
        currency: item.currency,
        isActive: item.isActive,
      })),
    })),
    statusHistory: batch.statusHistory,
    activities: batch.activities,
    createdAt: batch.createdAt,
    updatedAt: batch.updatedAt,
  };
}

export async function updateDraftPayoutBatch(
  ctx: OrganizationContext,
  batchId: string,
  input: UpdateDraftPayoutBatchInput,
) {
  const scope = createTenantScope(ctx);

  await prisma.$transaction(async (tx) => {
    const existing = await tx.payoutBatch.findUnique({
      where: {
        id_organizationId: {
          id: batchId,
          organizationId: scope.organizationId,
        },
      },
      select: { id: true, status: true },
    });

    if (!existing) {
      throw new TenantResourceNotFoundError("Payout batch not found");
    }

    if (existing.status !== "DRAFT") {
      throw new PayoutBatchError(
        "INVALID_BATCH_STATUS",
        `Payout batch in status ${existing.status} cannot be updated; only DRAFT batches can be modified`,
        409,
      );
    }

    const updated = await tx.payoutBatch.updateMany({
      where: {
        id: batchId,
        organizationId: scope.organizationId,
        status: "DRAFT",
      },
      data: {
        ...(input.batchName !== undefined ? { batchName: input.batchName } : {}),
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
        "Payout batch was modified concurrently; please retry",
        409,
      );
    }
  });

  return getPayoutBatchById(ctx, batchId);
}

export async function cancelDraftPayoutBatch(
  ctx: OrganizationContext,
  batchId: string,
  input: CancelDraftPayoutBatchInput,
) {
  const scope = createTenantScope(ctx);

  await prisma.$transaction(async (tx) => {
    const existing = await tx.payoutBatch.findUnique({
      where: {
        id_organizationId: {
          id: batchId,
          organizationId: scope.organizationId,
        },
      },
      select: { id: true, batchReference: true, status: true },
    });

    if (!existing) {
      throw new TenantResourceNotFoundError("Payout batch not found");
    }

    if (existing.status !== "DRAFT") {
      throw new PayoutBatchError(
        "INVALID_BATCH_STATUS",
        `Payout batch in status ${existing.status} cannot be cancelled; only DRAFT batches can be cancelled`,
        409,
      );
    }

    const updated = await tx.payoutBatch.updateMany({
      where: {
        id: batchId,
        organizationId: scope.organizationId,
        status: "DRAFT",
      },
      data: {
        status: "CANCELLED",
        updatedById: ctx.userId,
      },
    });

    if (updated.count === 0) {
      throw new PayoutBatchError(
        "CONCURRENT_MODIFICATION",
        "Payout batch was modified concurrently; please retry",
        409,
      );
    }

    const payouts = await tx.payout.findMany({
      where: {
        organizationId: scope.organizationId,
        payoutBatchId: batchId,
      },
      select: { id: true },
    });

    const payoutIds = payouts.map((p) => p.id);

    await tx.payout.updateMany({
      where: {
        organizationId: scope.organizationId,
        payoutBatchId: batchId,
      },
      data: {
        status: "CANCELLED",
        updatedById: ctx.userId,
      },
    });

    if (payoutIds.length > 0) {
      await tx.payoutItem.updateMany({
        where: {
          organizationId: scope.organizationId,
          payoutId: { in: payoutIds },
          isActive: true,
        },
        data: {
          isActive: false,
        },
      });
    }

    await tx.payoutStatusHistory.create({
      data: {
        organizationId: scope.organizationId,
        payoutBatchId: batchId,
        previousStatus: "DRAFT",
        newStatus: "CANCELLED",
        reason: input.reason,
        changedById: ctx.userId,
      },
    });

    await tx.payoutActivity.create({
      data: {
        organizationId: scope.organizationId,
        payoutBatchId: batchId,
        activityType: "BATCH_CANCELLED",
        description: `Cancelled draft payout batch ${existing.batchReference}`,
        metadata: { reason: input.reason },
        performedById: ctx.userId,
      },
    });
  });

  return getPayoutBatchById(ctx, batchId);
}
