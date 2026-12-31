import type { OrganizationContext } from "../../common/types/express.js";
import { Prisma } from "../../generated/prisma/client.js";
import { prisma } from "../../infrastructure/database/prisma.js";
import {
  TenantResourceNotFoundError,
  createTenantScope,
} from "../../infrastructure/database/tenant-scope.js";
import { PayoutBatchError } from "./payout-eligibility.service.js";
import { getPayoutBatchById } from "./payout-batches.service.js";
import type {
  ApproveBatchInput,
  RejectBatchInput,
  ReviewQueueQuery,
  SubmitBatchInput,
} from "./payout-approval.schemas.js";

const Decimal = Prisma.Decimal;
const ZERO = new Decimal(0);

async function validateBatchIntegrityForTransition(
  tx: Prisma.TransactionClient,
  organizationId: string,
  batchId: string,
) {
  const batch = await tx.payoutBatch.findUnique({
    where: {
      id_organizationId: {
        id: batchId,
        organizationId,
      },
    },
    select: {
      id: true,
      organizationId: true,
      batchReference: true,
      currency: true,
      totalAmount: true,
      totalPayouts: true,
      totalCommissionItems: true,
      status: true,
      deletedAt: true,
      payouts: {
        where: { status: { not: "CANCELLED" } },
        select: {
          id: true,
          organizationId: true,
          payoutBatchId: true,
          partnerId: true,
          payoutReference: true,
          currency: true,
          grossAmount: true,
          adjustmentAmount: true,
          netAmount: true,
          status: true,
          items: {
            where: { isActive: true },
            select: {
              id: true,
              organizationId: true,
              currency: true,
              commissionAmount: true,
              adjustmentAmount: true,
              payableAmount: true,
              partnerCommission: {
                select: {
                  id: true,
                  organizationId: true,
                  partnerId: true,
                  currency: true,
                  status: true,
                },
              },
            },
          },
        },
      },
    },
  });

  if (!batch || batch.deletedAt !== null) {
    throw new TenantResourceNotFoundError("Payout batch not found");
  }

  if (batch.payouts.length === 0 || batch.totalPayouts === 0) {
    throw new PayoutBatchError(
      "EMPTY_PAYOUT_BATCH",
      "Payout batch must contain at least one active individual payout",
      422,
    );
  }

  if (batch.payouts.length !== batch.totalPayouts) {
    throw new PayoutBatchError(
      "BATCH_TOTAL_MISMATCH",
      "Batch totalPayouts does not match active child payouts",
      422,
    );
  }

  let computedBatchTotal = ZERO;
  let computedItemCount = 0;

  for (const payout of batch.payouts) {
    if (
      payout.organizationId !== organizationId ||
      payout.payoutBatchId !== batch.id
    ) {
      throw new PayoutBatchError(
        "BATCH_OWNERSHIP_MISMATCH",
        `Payout ${payout.payoutReference} ownership mismatch`,
        422,
      );
    }

    if (payout.currency !== batch.currency) {
      throw new PayoutBatchError(
        "CURRENCY_MISMATCH",
        `Payout ${payout.payoutReference} currency ${payout.currency} does not match batch currency ${batch.currency}`,
        422,
      );
    }

    if (payout.items.length === 0) {
      throw new PayoutBatchError(
        "EMPTY_PAYOUT_ITEMS",
        `Payout ${payout.payoutReference} has no active commission items`,
        422,
      );
    }

    let sumGross = ZERO;
    let sumAdj = ZERO;
    let sumNet = ZERO;

    for (const item of payout.items) {
      if (
        item.organizationId !== organizationId ||
        item.partnerCommission.organizationId !== organizationId
      ) {
        throw new PayoutBatchError(
          "ITEM_OWNERSHIP_MISMATCH",
          "Payout item organization mismatch",
          422,
        );
      }

      if (
        item.currency !== batch.currency ||
        item.partnerCommission.currency !== batch.currency
      ) {
        throw new PayoutBatchError(
          "CURRENCY_MISMATCH",
          "Payout item currency does not match batch currency",
          422,
        );
      }

      if (item.partnerCommission.partnerId !== payout.partnerId) {
        throw new PayoutBatchError(
          "PARTNER_MISMATCH",
          "Commission partner does not match payout partner",
          422,
        );
      }

      if (item.partnerCommission.status !== "APPROVED") {
        throw new PayoutBatchError(
          "INELIGIBLE_COMMISSION_STATUS",
          "Allocated commission is no longer in APPROVED status",
          422,
        );
      }

      sumGross = sumGross.add(item.commissionAmount);
      sumAdj = sumAdj.add(item.adjustmentAmount);
      sumNet = sumNet.add(item.payableAmount);
      computedItemCount += 1;
    }

    if (
      !sumGross.equals(payout.grossAmount) ||
      !sumAdj.equals(payout.adjustmentAmount) ||
      !sumNet.equals(payout.netAmount)
    ) {
      throw new PayoutBatchError(
        "PAYOUT_TOTAL_MISMATCH",
        `Payout ${payout.payoutReference} totals do not match its payout items`,
        422,
      );
    }

    computedBatchTotal = computedBatchTotal.add(payout.netAmount);
  }

  if (
    !computedBatchTotal.equals(batch.totalAmount) ||
    computedItemCount !== batch.totalCommissionItems
  ) {
    throw new PayoutBatchError(
      "BATCH_TOTAL_MISMATCH",
      "Batch financial totals or item count do not match child payout items",
      422,
    );
  }

  return batch;
}

export async function submitPayoutBatch(
  ctx: OrganizationContext,
  batchId: string,
  input: SubmitBatchInput,
) {
  const scope = createTenantScope(ctx);
  const now = new Date();

  await prisma.$transaction(async (tx) => {
    const batch = await validateBatchIntegrityForTransition(
      tx,
      scope.organizationId,
      batchId,
    );

    if (batch.status !== "DRAFT") {
      throw new PayoutBatchError(
        "INVALID_BATCH_STATUS",
        `Only DRAFT batches can be submitted for review (current: ${batch.status})`,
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
        status: "PENDING_REVIEW",
        submittedAt: now,
        updatedById: ctx.userId,
      },
    });

    if (updated.count === 0) {
      throw new PayoutBatchError(
        "CONCURRENT_MODIFICATION",
        "Payout batch status changed concurrently; please retry",
        409,
      );
    }

    await tx.payoutApproval.create({
      data: {
        organizationId: scope.organizationId,
        payoutBatchId: batchId,
        action: "SUBMITTED",
        performedById: ctx.userId,
        comments: input.comments ?? null,
        previousStatus: "DRAFT",
        newStatus: "PENDING_REVIEW",
      },
    });

    await tx.payoutStatusHistory.create({
      data: {
        organizationId: scope.organizationId,
        payoutBatchId: batchId,
        previousStatus: "DRAFT",
        newStatus: "PENDING_REVIEW",
        reason: input.comments ?? "Submitted payout batch for review",
        changedById: ctx.userId,
      },
    });

    await tx.payoutActivity.create({
      data: {
        organizationId: scope.organizationId,
        payoutBatchId: batchId,
        activityType: "BATCH_SUBMITTED",
        description: `Submitted payout batch ${batch.batchReference} for review`,
        metadata: {
          totalAmount: batch.totalAmount.toFixed(4),
          currency: batch.currency,
          totalPayouts: batch.totalPayouts,
        },
        performedById: ctx.userId,
      },
    });
  });

  return getPayoutBatchById(ctx, batchId);
}

export async function listPayoutReviewQueue(
  ctx: OrganizationContext,
  query: ReviewQueueQuery,
) {
  const scope = createTenantScope(ctx);
  const where: Prisma.PayoutBatchWhereInput = {
    organizationId: scope.organizationId,
    deletedAt: null,
    status: query.status,
  };

  if (query.currency) {
    where.currency = query.currency;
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
      {
        payouts: {
          some: {
            organizationId: scope.organizationId,
            partner: {
              is: {
                organizationId: scope.organizationId,
                OR: [
                  {
                    partnerCode: {
                      contains: query.search,
                      mode: "insensitive",
                    },
                  },
                  {
                    businessName: {
                      contains: query.search,
                      mode: "insensitive",
                    },
                  },
                  { firstName: { contains: query.search, mode: "insensitive" } },
                  { lastName: { contains: query.search, mode: "insensitive" } },
                ],
              },
            },
          },
        },
      },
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
        submittedAt: true,
        createdAt: true,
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
      submittedAt: r.submittedAt,
      createdAt: r.createdAt,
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

export async function approvePayoutBatch(
  ctx: OrganizationContext,
  batchId: string,
  input: ApproveBatchInput,
) {
  const scope = createTenantScope(ctx);
  const now = new Date();

  await prisma.$transaction(async (tx) => {
    const batch = await validateBatchIntegrityForTransition(
      tx,
      scope.organizationId,
      batchId,
    );

    if (batch.status !== "PENDING_REVIEW") {
      throw new PayoutBatchError(
        "INVALID_BATCH_STATUS",
        `Only PENDING_REVIEW batches can be approved (current: ${batch.status})`,
        409,
      );
    }

    const updated = await tx.payoutBatch.updateMany({
      where: {
        id: batchId,
        organizationId: scope.organizationId,
        status: "PENDING_REVIEW",
      },
      data: {
        status: "APPROVED",
        approvedAt: now,
        updatedById: ctx.userId,
      },
    });

    if (updated.count === 0) {
      throw new PayoutBatchError(
        "CONCURRENT_MODIFICATION",
        "Payout batch status changed concurrently; please retry",
        409,
      );
    }

    await tx.payout.updateMany({
      where: {
        organizationId: scope.organizationId,
        payoutBatchId: batchId,
        status: "PENDING_REVIEW",
      },
      data: {
        status: "APPROVED",
        updatedById: ctx.userId,
      },
    });

    await tx.payoutApproval.create({
      data: {
        organizationId: scope.organizationId,
        payoutBatchId: batchId,
        action: "APPROVED",
        performedById: ctx.userId,
        comments: input.comments ?? null,
        previousStatus: "PENDING_REVIEW",
        newStatus: "APPROVED",
      },
    });

    await tx.payoutStatusHistory.create({
      data: {
        organizationId: scope.organizationId,
        payoutBatchId: batchId,
        previousStatus: "PENDING_REVIEW",
        newStatus: "APPROVED",
        reason: input.comments ?? "Payout batch approved",
        changedById: ctx.userId,
      },
    });

    await tx.payoutActivity.create({
      data: {
        organizationId: scope.organizationId,
        payoutBatchId: batchId,
        activityType: "BATCH_APPROVED",
        description: `Approved payout batch ${batch.batchReference}`,
        metadata: input.comments ? { comments: input.comments } : undefined,
        performedById: ctx.userId,
      },
    });
  });

  return getPayoutBatchById(ctx, batchId);
}

export async function rejectPayoutBatch(
  ctx: OrganizationContext,
  batchId: string,
  input: RejectBatchInput,
) {
  const scope = createTenantScope(ctx);
  const now = new Date();

  await prisma.$transaction(async (tx) => {
    const existing = await tx.payoutBatch.findUnique({
      where: {
        id_organizationId: {
          id: batchId,
          organizationId: scope.organizationId,
        },
      },
      select: {
        id: true,
        batchReference: true,
        status: true,
        deletedAt: true,
      },
    });

    if (!existing || existing.deletedAt !== null) {
      throw new TenantResourceNotFoundError("Payout batch not found");
    }

    if (existing.status !== "PENDING_REVIEW") {
      throw new PayoutBatchError(
        "INVALID_BATCH_STATUS",
        `Only PENDING_REVIEW batches can be rejected (current: ${existing.status})`,
        409,
      );
    }

    const updated = await tx.payoutBatch.updateMany({
      where: {
        id: batchId,
        organizationId: scope.organizationId,
        status: "PENDING_REVIEW",
      },
      data: {
        status: "REJECTED",
        rejectedAt: now,
        rejectionReason: input.reason,
        updatedById: ctx.userId,
      },
    });

    if (updated.count === 0) {
      throw new PayoutBatchError(
        "CONCURRENT_MODIFICATION",
        "Payout batch status changed concurrently; please retry",
        409,
      );
    }

    await tx.payoutApproval.create({
      data: {
        organizationId: scope.organizationId,
        payoutBatchId: batchId,
        action: "REJECTED",
        performedById: ctx.userId,
        comments: input.comments ?? input.reason,
        previousStatus: "PENDING_REVIEW",
        newStatus: "REJECTED",
      },
    });

    await tx.payoutStatusHistory.create({
      data: {
        organizationId: scope.organizationId,
        payoutBatchId: batchId,
        previousStatus: "PENDING_REVIEW",
        newStatus: "REJECTED",
        reason: input.reason,
        changedById: ctx.userId,
      },
    });

    await tx.payoutActivity.create({
      data: {
        organizationId: scope.organizationId,
        payoutBatchId: batchId,
        activityType: "BATCH_REJECTED",
        description: `Rejected payout batch ${existing.batchReference}`,
        metadata: { reason: input.reason },
        performedById: ctx.userId,
      },
    });
  });

  return getPayoutBatchById(ctx, batchId);
}
