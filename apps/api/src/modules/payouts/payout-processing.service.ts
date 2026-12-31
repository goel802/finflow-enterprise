import { randomUUID } from "node:crypto";
import type { OrganizationContext } from "../../common/types/express.js";
import { Prisma } from "../../generated/prisma/client.js";
import type { PayoutBatchStatus } from "../../generated/prisma/enums.js";
import { prisma } from "../../infrastructure/database/prisma.js";
import {
  TenantResourceNotFoundError,
  createTenantScope,
} from "../../infrastructure/database/tenant-scope.js";
import { isPartnerEligibleForPayouts } from "../partners/partner.validation.js";
import { PayoutBatchError } from "./payout-eligibility.service.js";
import {
  defaultPayoutProviderAdapter,
  type PayoutExecutionResult,
  type PayoutProviderAdapter,
} from "./payout-provider.adapter.js";
import type {
  ListFailedPayoutsQuery,
  ListProcessingAttemptsQuery,
  ProcessBatchBody,
  ProcessPayoutBody,
  RetryPayoutBody,
} from "./payout-processing.schemas.js";

const Decimal = Prisma.Decimal;
const ZERO = new Decimal(0);
export const MAX_PAYOUT_RETRIES = 3;
const BATCH_PROCESS_CONCURRENCY = 3;

async function syncBatchStatusFromChildPayouts(
  tx: Prisma.TransactionClient,
  organizationId: string,
  batchId: string,
): Promise<PayoutBatchStatus> {
  const batch = await tx.payoutBatch.findUniqueOrThrow({
    where: {
      id_organizationId: { id: batchId, organizationId },
    },
    select: { processedAt: true, completedAt: true },
  });

  const payouts = await tx.payout.findMany({
    where: {
      organizationId,
      payoutBatchId: batchId,
      status: { not: "CANCELLED" },
    },
    select: { status: true },
  });

  const total = payouts.length;
  let completed = 0;
  let failed = 0;
  let active = 0;

  for (const p of payouts) {
    if (p.status === "COMPLETED") {
      completed += 1;
    } else if (p.status === "FAILED") {
      failed += 1;
    } else if (p.status === "PROCESSING" || p.status === "APPROVED") {
      active += 1;
    }
  }

  let nextStatus: PayoutBatchStatus = "PROCESSING";
  if (total > 0 && completed === total) {
    nextStatus = "COMPLETED";
  } else if (active > 0) {
    nextStatus = "PROCESSING";
  } else if (completed > 0 && failed > 0) {
    nextStatus = "PARTIALLY_COMPLETED";
  } else if (total > 0 && failed === total) {
    nextStatus = "FAILED";
  }

  const now = new Date();
  await tx.payoutBatch.update({
    where: {
      id_organizationId: { id: batchId, organizationId },
    },
    data: {
      status: nextStatus,
      processedAt: batch.processedAt ?? now,
      ...(nextStatus === "COMPLETED"
        ? { completedAt: batch.completedAt ?? now }
        : {}),
    },
  });

  return nextStatus;
}

async function claimPayoutAttempt(params: {
  organizationId: string;
  userId: string;
  payoutId: string;
  mode: "PROCESS" | "RETRY";
  idempotencyKey?: string;
  providerName: string;
}) {
  return prisma.$transaction(async (tx) => {
    await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${`payout_proc:${params.organizationId}:${params.payoutId}`}))`;

    if (params.idempotencyKey) {
      const existingAttempt = await tx.payoutProcessingAttempt.findUnique({
        where: {
          organizationId_idempotencyKey: {
            organizationId: params.organizationId,
            idempotencyKey: params.idempotencyKey,
          },
        },
        select: {
          id: true,
          payoutId: true,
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
      });

      if (existingAttempt) {
        if (existingAttempt.payoutId !== params.payoutId) {
          throw new PayoutBatchError(
            "IDEMPOTENCY_KEY_CONFLICT",
            "Idempotency-Key was already used for a different payout",
            409,
          );
        }
        return {
          idempotentReplay: true as const,
          attempt: existingAttempt,
        };
      }
    }

    const payout = await tx.payout.findUnique({
      where: {
        id_organizationId: {
          id: params.payoutId,
          organizationId: params.organizationId,
        },
      },
      select: {
        id: true,
        payoutBatchId: true,
        payoutReference: true,
        currency: true,
        netAmount: true,
        status: true,
        payoutBatch: {
          select: { status: true, currency: true },
        },
        partner: {
          select: {
            status: true,
            verificationStatus: true,
            deletedAt: true,
          },
        },
        items: {
          where: { isActive: true },
          select: {
            id: true,
            currency: true,
            payableAmount: true,
          },
        },
        processingAttempts: {
          orderBy: [{ attemptNumber: "desc" }],
          select: {
            attemptNumber: true,
            status: true,
          },
        },
        failures: {
          where: { resolvedAt: null },
          orderBy: [{ occurredAt: "desc" }],
          take: 1,
          select: {
            retryable: true,
            failureCategory: true,
          },
        },
      },
    });

    if (!payout) {
      throw new TenantResourceNotFoundError("Payout not found");
    }

    const batchEligibleForRetry =
      params.mode === "RETRY" && payout.payoutBatch.status === "FAILED";

    if (
      !batchEligibleForRetry &&
      payout.payoutBatch.status !== "APPROVED" &&
      payout.payoutBatch.status !== "PROCESSING" &&
      payout.payoutBatch.status !== "PARTIALLY_COMPLETED"
    ) {
      throw new PayoutBatchError(
        "INVALID_BATCH_STATUS",
        `Parent batch status ${payout.payoutBatch.status} is not eligible for processing`,
        409,
      );
    }

    if (payout.status === "COMPLETED") {
      throw new PayoutBatchError(
        "PAYOUT_ALREADY_COMPLETED",
        "Completed payout cannot be processed again",
        409,
      );
    }

    if (payout.status === "PROCESSING") {
      throw new PayoutBatchError(
        "PAYOUT_ALREADY_PROCESSING",
        "Payout processing is already in progress",
        409,
      );
    }

    if (params.mode === "PROCESS" && payout.status !== "APPROVED") {
      throw new PayoutBatchError(
        "INVALID_PAYOUT_STATUS",
        `Only APPROVED payouts can be processed (current: ${payout.status})`,
        409,
      );
    }

    if (params.mode === "RETRY") {
      if (payout.status !== "FAILED") {
        throw new PayoutBatchError(
          "INVALID_PAYOUT_STATUS",
          `Only FAILED payouts can be retried (current: ${payout.status})`,
          409,
        );
      }

      const latestFailure = payout.failures[0];
      if (!latestFailure || !latestFailure.retryable) {
        throw new PayoutBatchError(
          "PAYOUT_NOT_RETRYABLE",
          "Failed payout is marked non-retryable and cannot be retried",
          422,
        );
      }

      if (payout.processingAttempts.length >= MAX_PAYOUT_RETRIES + 1) {
        throw new PayoutBatchError(
          "RETRY_LIMIT_EXCEEDED",
          `Maximum retry limit (${MAX_PAYOUT_RETRIES}) reached for this payout`,
          422,
        );
      }
    }

    if (payout.processingAttempts.some((a) => a.status === "INITIATED")) {
      throw new PayoutBatchError(
        "ACTIVE_ATTEMPT_EXISTS",
        "An active processing attempt already exists for this payout",
        409,
      );
    }

    if (
      !isPartnerEligibleForPayouts(
        payout.partner.status,
        payout.partner.verificationStatus,
        payout.partner.deletedAt,
      )
    ) {
      throw new PayoutBatchError(
        "INELIGIBLE_PARTNER",
        "Partner is not active and verified for payout execution",
        422,
      );
    }

    if (
      payout.items.length === 0 ||
      payout.currency !== payout.payoutBatch.currency
    ) {
      throw new PayoutBatchError(
        "INVALID_PAYOUT_INTEGRITY",
        "Payout items or currency integrity check failed",
        422,
      );
    }

    let itemSum = ZERO;
    for (const item of payout.items) {
      if (item.currency !== payout.currency) {
        throw new PayoutBatchError(
          "CURRENCY_MISMATCH",
          "Payout item currency mismatch",
          422,
        );
      }
      itemSum = itemSum.add(item.payableAmount);
    }
    if (!itemSum.equals(payout.netAmount) || payout.netAmount.lte(ZERO)) {
      throw new PayoutBatchError(
        "PAYOUT_TOTAL_MISMATCH",
        "Payout netAmount does not match active payout items",
        422,
      );
    }

    const previousStatus = payout.status;
    const maxAttempt = payout.processingAttempts[0]?.attemptNumber ?? 0;
    const attemptNumber = maxAttempt + 1;
    const requestReference = `REQ-${randomUUID().slice(0, 12).toUpperCase()}`;
    const now = new Date();

    const updated = await tx.payout.updateMany({
      where: {
        id: payout.id,
        organizationId: params.organizationId,
        status: previousStatus,
      },
      data: {
        status: "PROCESSING",
        initiatedAt: now,
        updatedById: params.userId,
      },
    });

    if (updated.count === 0) {
      throw new PayoutBatchError(
        "CONCURRENT_MODIFICATION",
        "Payout status changed concurrently; please retry",
        409,
      );
    }

    if (payout.payoutBatch.status === "APPROVED") {
      await tx.payoutBatch.updateMany({
        where: {
          id: payout.payoutBatchId,
          organizationId: params.organizationId,
          status: "APPROVED",
        },
        data: {
          status: "PROCESSING",
          processedAt: now,
        },
      });
    }

    const attempt = await tx.payoutProcessingAttempt.create({
      data: {
        organizationId: params.organizationId,
        payoutId: payout.id,
        attemptNumber,
        idempotencyKey: params.idempotencyKey ?? null,
        providerName: params.providerName,
        requestReference,
        status: "INITIATED",
        isSimulated: true,
        startedAt: now,
      },
      select: {
        id: true,
        attemptNumber: true,
        requestReference: true,
      },
    });

    await tx.payoutStatusHistory.create({
      data: {
        organizationId: params.organizationId,
        payoutId: payout.id,
        previousStatus,
        newStatus: "PROCESSING",
        reason:
          params.mode === "RETRY"
            ? `Retry attempt #${attemptNumber} initiated`
            : `Processing attempt #${attemptNumber} initiated`,
        changedById: params.userId,
      },
    });

    await tx.payoutActivity.create({
      data: {
        organizationId: params.organizationId,
        payoutId: payout.id,
        activityType:
          params.mode === "RETRY" ? "PAYOUT_RETRIED" : "PAYOUT_INITIATED",
        description:
          params.mode === "RETRY"
            ? `Retried payout ${payout.payoutReference} (attempt #${attemptNumber}, sandbox)`
            : `Initiated payout ${payout.payoutReference} (attempt #${attemptNumber}, sandbox)`,
        metadata: {
          attemptNumber,
          requestReference,
          isSimulated: true,
        },
        performedById: params.userId,
      },
    });

    return {
      idempotentReplay: false as const,
      payout: {
        id: payout.id,
        payoutBatchId: payout.payoutBatchId,
        payoutReference: payout.payoutReference,
        currency: payout.currency,
        netAmount: payout.netAmount.toFixed(4),
      },
      attempt,
    };
  });
}

async function finalizePayoutAttempt(params: {
  organizationId: string;
  userId: string;
  payoutId: string;
  batchId: string;
  payoutReference: string;
  attemptId: string;
  attemptNumber: number;
  result: PayoutExecutionResult;
}) {
  return prisma.$transaction(async (tx) => {
    const now = new Date();

    const updatedAttempt = await tx.payoutProcessingAttempt.update({
      where: { id: params.attemptId },
      data: {
        status: params.result.success ? "SUCCEEDED" : "FAILED",
        providerReference: params.result.providerReference,
        responseCode: params.result.responseCode,
        responseMessage: params.result.sanitizedMessage,
        completedAt: now,
      },
      select: {
        id: true,
        payoutId: true,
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
    });

    if (params.result.success) {
      await tx.payout.update({
        where: {
          id_organizationId: {
            id: params.payoutId,
            organizationId: params.organizationId,
          },
        },
        data: {
          status: "COMPLETED",
          completedAt: now,
          externalReference: params.result.providerReference,
          updatedById: params.userId,
        },
      });

      await tx.payoutFailure.updateMany({
        where: {
          organizationId: params.organizationId,
          payoutId: params.payoutId,
          resolvedAt: null,
        },
        data: { resolvedAt: now },
      });

      await tx.payoutStatusHistory.create({
        data: {
          organizationId: params.organizationId,
          payoutId: params.payoutId,
          previousStatus: "PROCESSING",
          newStatus: "COMPLETED",
          reason: params.result.sanitizedMessage,
          changedById: params.userId,
        },
      });

      await tx.payoutActivity.create({
        data: {
          organizationId: params.organizationId,
          payoutId: params.payoutId,
          activityType: "PAYOUT_COMPLETED",
          description: `Completed payout ${params.payoutReference} (sandbox)`,
          metadata: {
            attemptNumber: params.attemptNumber,
            providerReference: params.result.providerReference,
            isSimulated: true,
          },
          performedById: params.userId,
        },
      });
    } else {
      await tx.payout.update({
        where: {
          id_organizationId: {
            id: params.payoutId,
            organizationId: params.organizationId,
          },
        },
        data: {
          status: "FAILED",
          failedAt: now,
          failureReason: params.result.sanitizedMessage,
          updatedById: params.userId,
        },
      });

      await tx.payoutFailure.create({
        data: {
          organizationId: params.organizationId,
          payoutId: params.payoutId,
          failureCode: params.result.responseCode,
          failureMessage: params.result.sanitizedMessage,
          failureCategory: params.result.failureCategory ?? "PROVIDER_ERROR",
          retryable: params.result.retryable ?? false,
          retryCount: Math.max(0, params.attemptNumber - 1),
          occurredAt: now,
        },
      });

      await tx.payoutStatusHistory.create({
        data: {
          organizationId: params.organizationId,
          payoutId: params.payoutId,
          previousStatus: "PROCESSING",
          newStatus: "FAILED",
          reason: params.result.sanitizedMessage,
          changedById: params.userId,
        },
      });

      await tx.payoutActivity.create({
        data: {
          organizationId: params.organizationId,
          payoutId: params.payoutId,
          activityType: "PAYOUT_FAILED",
          description: `Payout ${params.payoutReference} failed (sandbox): ${params.result.responseCode}`,
          metadata: {
            attemptNumber: params.attemptNumber,
            failureCategory: params.result.failureCategory ?? "PROVIDER_ERROR",
            retryable: params.result.retryable ?? false,
            isSimulated: true,
          },
          performedById: params.userId,
        },
      });
    }

    const batchStatus = await syncBatchStatusFromChildPayouts(
      tx,
      params.organizationId,
      params.batchId,
    );

    return {
      attempt: updatedAttempt,
      payoutStatus: params.result.success ? ("COMPLETED" as const) : ("FAILED" as const),
      batchStatus,
    };
  });
}

export async function startPayoutProcessing(
  ctx: OrganizationContext,
  payoutId: string,
  input: ProcessPayoutBody,
  idempotencyKey?: string,
  provider: PayoutProviderAdapter = defaultPayoutProviderAdapter,
) {
  const scope = createTenantScope(ctx);

  const claimed = await claimPayoutAttempt({
    organizationId: scope.organizationId,
    userId: ctx.userId,
    payoutId,
    mode: "PROCESS",
    idempotencyKey,
    providerName: provider.providerName,
  });

  if (claimed.idempotentReplay) {
    const currentPayout = await prisma.payout.findUniqueOrThrow({
      where: {
        id_organizationId: { id: payoutId, organizationId: scope.organizationId },
      },
      select: {
        status: true,
        payoutBatch: { select: { status: true } },
      },
    });
    return {
      idempotentReplay: true,
      payoutId,
      payoutStatus: currentPayout.status,
      batchStatus: currentPayout.payoutBatch.status,
      attempt: claimed.attempt,
    };
  }

  let execResult: PayoutExecutionResult;
  try {
    execResult = await provider.executePayout({
      organizationId: scope.organizationId,
      payoutId: claimed.payout.id,
      payoutReference: claimed.payout.payoutReference,
      requestReference: claimed.attempt.requestReference,
      currency: claimed.payout.currency,
      netAmount: claimed.payout.netAmount,
      simulateOutcome: input.simulateOutcome,
      simulateFailureCategory: input.simulateFailureCategory,
    });
  } catch {
    execResult = {
      providerName: provider.providerName,
      isSimulated: true,
      success: false,
      providerReference: null,
      responseCode: "SANDBOX_EXCEPTION",
      sanitizedMessage: "Simulated provider execution error",
      failureCategory: "PROVIDER_ERROR",
      retryable: true,
    };
  }

  const finalized = await finalizePayoutAttempt({
    organizationId: scope.organizationId,
    userId: ctx.userId,
    payoutId: claimed.payout.id,
    batchId: claimed.payout.payoutBatchId,
    payoutReference: claimed.payout.payoutReference,
    attemptId: claimed.attempt.id,
    attemptNumber: claimed.attempt.attemptNumber,
    result: execResult,
  });

  return {
    idempotentReplay: false,
    payoutId,
    payoutStatus: finalized.payoutStatus,
    batchStatus: finalized.batchStatus,
    attempt: finalized.attempt,
  };
}

export async function retryFailedPayout(
  ctx: OrganizationContext,
  payoutId: string,
  input: RetryPayoutBody,
  idempotencyKey?: string,
  provider: PayoutProviderAdapter = defaultPayoutProviderAdapter,
) {
  const scope = createTenantScope(ctx);

  const claimed = await claimPayoutAttempt({
    organizationId: scope.organizationId,
    userId: ctx.userId,
    payoutId,
    mode: "RETRY",
    idempotencyKey,
    providerName: provider.providerName,
  });

  if (claimed.idempotentReplay) {
    const currentPayout = await prisma.payout.findUniqueOrThrow({
      where: {
        id_organizationId: { id: payoutId, organizationId: scope.organizationId },
      },
      select: {
        status: true,
        payoutBatch: { select: { status: true } },
      },
    });
    return {
      idempotentReplay: true,
      payoutId,
      payoutStatus: currentPayout.status,
      batchStatus: currentPayout.payoutBatch.status,
      attempt: claimed.attempt,
    };
  }

  let execResult: PayoutExecutionResult;
  try {
    execResult = await provider.executePayout({
      organizationId: scope.organizationId,
      payoutId: claimed.payout.id,
      payoutReference: claimed.payout.payoutReference,
      requestReference: claimed.attempt.requestReference,
      currency: claimed.payout.currency,
      netAmount: claimed.payout.netAmount,
      simulateOutcome: input.simulateOutcome,
      simulateFailureCategory: input.simulateFailureCategory,
    });
  } catch {
    execResult = {
      providerName: provider.providerName,
      isSimulated: true,
      success: false,
      providerReference: null,
      responseCode: "SANDBOX_EXCEPTION",
      sanitizedMessage: "Simulated provider execution error",
      failureCategory: "PROVIDER_ERROR",
      retryable: true,
    };
  }

  const finalized = await finalizePayoutAttempt({
    organizationId: scope.organizationId,
    userId: ctx.userId,
    payoutId: claimed.payout.id,
    batchId: claimed.payout.payoutBatchId,
    payoutReference: claimed.payout.payoutReference,
    attemptId: claimed.attempt.id,
    attemptNumber: claimed.attempt.attemptNumber,
    result: execResult,
  });

  return {
    idempotentReplay: false,
    payoutId,
    payoutStatus: finalized.payoutStatus,
    batchStatus: finalized.batchStatus,
    attempt: finalized.attempt,
  };
}

export async function processApprovedBatch(
  ctx: OrganizationContext,
  batchId: string,
  input: ProcessBatchBody,
  provider: PayoutProviderAdapter = defaultPayoutProviderAdapter,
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
      status: true,
      deletedAt: true,
      payouts: {
        where: { status: { not: "CANCELLED" } },
        orderBy: [{ payoutReference: "asc" }],
        select: {
          id: true,
          payoutReference: true,
          status: true,
        },
      },
    },
  });

  if (!batch || batch.deletedAt !== null) {
    throw new TenantResourceNotFoundError("Payout batch not found");
  }

  if (
    batch.status !== "APPROVED" &&
    batch.status !== "PROCESSING" &&
    batch.status !== "PARTIALLY_COMPLETED"
  ) {
    throw new PayoutBatchError(
      "INVALID_BATCH_STATUS",
      `Batch in status ${batch.status} cannot be processed; must be APPROVED`,
      409,
    );
  }

  const eligiblePayouts = batch.payouts.filter((p) => p.status === "APPROVED");
  const skippedCount = batch.payouts.length - eligiblePayouts.length;
  const results: Array<{
    payoutId: string;
    payoutReference: string;
    outcome: "COMPLETED" | "FAILED" | "ERROR";
    error?: string;
  }> = [];

  for (let i = 0; i < eligiblePayouts.length; i += BATCH_PROCESS_CONCURRENCY) {
    const slice = eligiblePayouts.slice(i, i + BATCH_PROCESS_CONCURRENCY);
    const settled = await Promise.all(
      slice.map(async (p) => {
        try {
          const res = await startPayoutProcessing(
            ctx,
            p.id,
            { simulateOutcome: input.simulateOutcome },
            undefined,
            provider,
          );
          return {
            payoutId: p.id,
            payoutReference: p.payoutReference,
            outcome:
              res.payoutStatus === "COMPLETED"
                ? ("COMPLETED" as const)
                : ("FAILED" as const),
          };
        } catch (err) {
          return {
            payoutId: p.id,
            payoutReference: p.payoutReference,
            outcome: "ERROR" as const,
            error:
              err instanceof Error
                ? err.message
                : "Payout processing failed",
          };
        }
      }),
    );
    results.push(...settled);
  }

  const refreshedBatch = await prisma.payoutBatch.findUniqueOrThrow({
    where: {
      id_organizationId: { id: batchId, organizationId: scope.organizationId },
    },
    select: { status: true },
  });

  return {
    batchId: batch.id,
    batchReference: batch.batchReference,
    batchStatus: refreshedBatch.status,
    processedCount: results.length,
    succeededCount: results.filter((r) => r.outcome === "COMPLETED").length,
    failedCount: results.filter((r) => r.outcome !== "COMPLETED").length,
    skippedCount,
    isSimulated: true,
    results,
  };
}

export async function listProcessingAttempts(
  ctx: OrganizationContext,
  payoutId: string,
  query: ListProcessingAttemptsQuery,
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

  const where: Prisma.PayoutProcessingAttemptWhereInput = {
    organizationId: scope.organizationId,
    payoutId,
  };

  const skip = (query.page - 1) * query.limit;
  const [rows, total] = await Promise.all([
    prisma.payoutProcessingAttempt.findMany({
      where,
      skip,
      take: query.limit,
      orderBy: [{ attemptNumber: query.sortOrder }, { id: query.sortOrder }],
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
        createdAt: true,
      },
    }),
    prisma.payoutProcessingAttempt.count({ where }),
  ]);

  const totalPages = total === 0 ? 0 : Math.ceil(total / query.limit);

  return {
    items: rows,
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

export async function listFailedPayouts(
  ctx: OrganizationContext,
  query: ListFailedPayoutsQuery,
) {
  const scope = createTenantScope(ctx);
  const where: Prisma.PayoutWhereInput = {
    organizationId: scope.organizationId,
    status: "FAILED",
  };

  if (query.partnerId) {
    where.partnerId = query.partnerId;
  }
  if (query.batchId) {
    where.payoutBatchId = query.batchId;
  }
  if (query.currency) {
    where.currency = query.currency;
  }
  if (query.dateFrom || query.dateTo) {
    where.failedAt = {
      ...(query.dateFrom ? { gte: new Date(query.dateFrom) } : {}),
      ...(query.dateTo ? { lte: new Date(query.dateTo) } : {}),
    };
  }
  if (query.failureCategory !== undefined || query.retryable !== undefined) {
    where.failures = {
      some: {
        organizationId: scope.organizationId,
        resolvedAt: null,
        ...(query.failureCategory !== undefined
          ? { failureCategory: query.failureCategory }
          : {}),
        ...(query.retryable !== undefined
          ? { retryable: query.retryable }
          : {}),
      },
    };
  }
  if (query.search && query.search.length > 0) {
    where.OR = [
      { payoutReference: { contains: query.search, mode: "insensitive" } },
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
            businessName: { contains: query.search, mode: "insensitive" },
          },
        },
      },
    ];
  }

  const skip = (query.page - 1) * query.limit;
  const [rows, total] = await Promise.all([
    prisma.payout.findMany({
      where,
      skip,
      take: query.limit,
      orderBy: [{ failedAt: query.sortOrder }, { id: query.sortOrder }],
      select: {
        id: true,
        payoutReference: true,
        currency: true,
        netAmount: true,
        failedAt: true,
        failureReason: true,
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
        failures: {
          where: { resolvedAt: null },
          orderBy: [{ occurredAt: "desc" }],
          take: 1,
          select: {
            failureCode: true,
            failureCategory: true,
            retryable: true,
            retryCount: true,
            occurredAt: true,
          },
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
        name:
          row.partner.businessName ||
          [row.partner.firstName, row.partner.lastName]
            .filter(Boolean)
            .join(" "),
      },
      currency: row.currency,
      netAmount: row.netAmount.toFixed(4),
      failedAt: row.failedAt,
      failureReason: row.failureReason,
      latestFailure: row.failures[0] ?? null,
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
