import type { OrganizationContext } from "../../common/types/express.js";
import { Prisma } from "../../generated/prisma/client.js";
import { prisma } from "../../infrastructure/database/prisma.js";
import {
  TenantResourceNotFoundError,
  createTenantScope,
} from "../../infrastructure/database/tenant-scope.js";
import { reconcileInvoicePaymentReversalWithTx } from "../invoices/invoice-payment-integration.service.js";
import { PaymentServiceError } from "./payments.service.js";
import type {
  CreateRefundInput,
  ListRefundsQuery,
  ReverseAllocationInput,
} from "./payments.schemas.js";

const Decimal = Prisma.Decimal;
const ZERO = new Decimal(0);
const REFUND_SERIES_KEY = "REFUND_REF";
const REFUND_PREFIX = "REF-";
const REFUND_PADDING = 6;

function round4(val: Prisma.Decimal): Prisma.Decimal {
  return val.toDecimalPlaces(4, Decimal.ROUND_HALF_UP);
}

async function generateNextRefundReference(
  tx: Prisma.TransactionClient,
  organizationId: string,
): Promise<string> {
  await tx.$executeRaw`
    INSERT INTO "payment_number_sequences" ("id", "organizationId", "seriesKey", "prefix", "padding", "currentValue", "createdAt", "updatedAt")
    VALUES (gen_random_uuid(), ${organizationId}, ${REFUND_SERIES_KEY}, ${REFUND_PREFIX}, ${REFUND_PADDING}, 0, NOW(), NOW())
    ON CONFLICT ("organizationId", "seriesKey") DO NOTHING
  `;

  const locked = await tx.$queryRaw<
    Array<{ id: string; prefix: string; padding: number; currentValue: number }>
  >`
    SELECT "id", "prefix", "padding", "currentValue"
    FROM "payment_number_sequences"
    WHERE "organizationId" = ${organizationId} AND "seriesKey" = ${REFUND_SERIES_KEY}
    FOR UPDATE
  `;

  const seq = locked[0];
  if (!seq) {
    throw new Error("Failed to acquire refund reference sequence lock");
  }

  const nextValue = seq.currentValue + 1;
  await tx.paymentNumberSequence.update({
    where: { id: seq.id },
    data: { currentValue: nextValue },
  });

  return `${seq.prefix}${String(nextValue).padStart(seq.padding, "0")}`;
}

function formatRefundResponse(r: {
  id: string;
  paymentId: string;
  refundReference: string;
  amount: Prisma.Decimal;
  currency: string;
  reason: string;
  status: string;
  providerReference: string | null;
  failureReason: string | null;
  initiatedById: string | null;
  approvedById: string | null;
  approvedAt: Date | null;
  completedAt: Date | null;
  createdAt: Date;
  updatedAt: Date;
  payment?: {
    id: string;
    paymentNumber: string | null;
    paymentReference: string;
    status: string;
    amount: Prisma.Decimal;
    currency: string;
  };
}) {
  return {
    id: r.id,
    paymentId: r.paymentId,
    refundReference: r.refundReference,
    amount: r.amount.toFixed(4),
    currency: r.currency,
    reason: r.reason,
    status: r.status,
    providerReference: r.providerReference,
    failureReason: r.failureReason,
    initiatedById: r.initiatedById,
    approvedById: r.approvedById,
    approvedAt: r.approvedAt,
    completedAt: r.completedAt,
    ...(r.payment && {
      payment: {
        id: r.payment.id,
        paymentNumber: r.payment.paymentNumber,
        paymentReference: r.payment.paymentReference,
        status: r.payment.status,
        amount: r.payment.amount.toFixed(4),
        currency: r.payment.currency,
      },
    }),
    createdAt: r.createdAt,
    updatedAt: r.updatedAt,
  };
}

/**
 * Creates a PENDING refund request against a confirmed payment.
 * Active PENDING/PROCESSING/SUCCEEDED refunds reserve refundable balance
 * to prevent concurrent over-refunds.
 * Does NOT modify Payment.refundedAmount, Payment.status, or Invoice balances
 * until refund confirmation/settlement in Phase 10.7.
 */
export async function createRefundRequest(
  ctx: OrganizationContext,
  paymentId: string,
  input: CreateRefundInput,
) {
  const scope = createTenantScope(ctx);
  const requestedAmount = round4(new Decimal(input.amount));

  const createdId = await prisma.$transaction(async (tx) => {
    const lockedPayments = await tx.$queryRaw<
      Array<{
        id: string;
        paymentReference: string;
        currency: string;
        status: string;
        amount: Prisma.Decimal;
        deletedAt: Date | null;
      }>
    >`
      SELECT "id", "paymentReference", "currency", "status", "amount", "deletedAt"
      FROM "payments"
      WHERE "id" = ${paymentId}::uuid AND "organizationId" = ${scope.organizationId}
      FOR UPDATE
    `;

    const payment = lockedPayments[0];
    if (!payment || payment.deletedAt !== null) {
      throw new TenantResourceNotFoundError("Payment not found");
    }

    if (
      payment.status !== "SUCCEEDED" &&
      payment.status !== "PARTIALLY_REFUNDED"
    ) {
      throw new PaymentServiceError(
        "PAYMENT_NOT_REFUNDABLE",
        `Payment in status "${payment.status}" cannot be refunded. Only SUCCEEDED or PARTIALLY_REFUNDED payments are eligible.`,
        422,
      );
    }

    if (input.currency && input.currency !== payment.currency) {
      throw new PaymentServiceError(
        "CURRENCY_MISMATCH",
        `Refund currency "${input.currency}" does not match payment currency "${payment.currency}"`,
        400,
      );
    }

    // Reserve PENDING + PROCESSING + SUCCEEDED refunds to prevent concurrent over-refunding
    const reservedAgg = await tx.paymentRefund.aggregate({
      where: {
        organizationId: scope.organizationId,
        paymentId: payment.id,
        status: { in: ["PENDING", "PROCESSING", "SUCCEEDED"] },
      },
      _sum: { amount: true },
    });

    const reservedTotal = round4(reservedAgg._sum.amount ?? ZERO);
    const refundableBalance = round4(payment.amount.sub(reservedTotal));

    if (requestedAmount.gt(refundableBalance)) {
      throw new PaymentServiceError(
        "REFUND_EXCEEDS_AVAILABLE_BALANCE",
        `Requested refund (${requestedAmount.toFixed(4)}) exceeds remaining refundable balance (${refundableBalance.toFixed(4)})`,
        422,
      );
    }

    const refundReference = await generateNextRefundReference(
      tx,
      scope.organizationId,
    );

    const refund = await tx.paymentRefund.create({
      data: {
        organizationId: scope.organizationId,
        paymentId: payment.id,
        refundReference,
        amount: requestedAmount,
        currency: payment.currency,
        reason: input.reason,
        status: "PENDING",
        providerReference: input.providerReference ?? null,
        initiatedById: ctx.userId,
      },
    });

    await tx.paymentActivity.create({
      data: {
        organizationId: scope.organizationId,
        paymentId: payment.id,
        activityType: "PAYMENT_REFUND_REQUESTED",
        description: `Refund ${refundReference} requested (${payment.currency} ${requestedAmount.toFixed(4)})`,
        actorId: ctx.userId,
        metadata: {
          refundId: refund.id,
          refundReference,
          amount: requestedAmount.toFixed(4),
          currency: payment.currency,
          reason: input.reason,
          remainingRefundableBalance: refundableBalance
            .sub(requestedAmount)
            .toFixed(4),
        },
      },
    });

    return refund.id;
  });

  return getRefundById(ctx, createdId);
}

export async function listPaymentRefunds(
  ctx: OrganizationContext,
  paymentId: string,
  query: ListRefundsQuery,
) {
  const scope = createTenantScope(ctx);

  const payment = await prisma.payment.findFirst({
    where: {
      id: paymentId,
      organizationId: scope.organizationId,
      deletedAt: null,
    },
    select: { id: true },
  });

  if (!payment) {
    throw new TenantResourceNotFoundError("Payment not found");
  }

  const where: Prisma.PaymentRefundWhereInput = {
    organizationId: scope.organizationId,
    paymentId,
  };

  if (query.status) {
    where.status = query.status;
  }
  if (query.startDate || query.endDate) {
    where.createdAt = {
      ...(query.startDate ? { gte: new Date(query.startDate) } : {}),
      ...(query.endDate ? { lte: new Date(query.endDate) } : {}),
    };
  }

  const skip = (query.page - 1) * query.limit;
  const [rows, total] = await Promise.all([
    prisma.paymentRefund.findMany({
      where,
      skip,
      take: query.limit,
      orderBy: [{ createdAt: "desc" }, { id: "desc" }],
    }),
    prisma.paymentRefund.count({ where }),
  ]);

  return {
    items: rows.map(formatRefundResponse),
    pagination: {
      page: query.page,
      limit: query.limit,
      total,
      totalPages: total === 0 ? 0 : Math.ceil(total / query.limit),
    },
  };
}

export async function getRefundById(
  ctx: OrganizationContext,
  refundId: string,
) {
  const scope = createTenantScope(ctx);

  const refund = await prisma.paymentRefund.findFirst({
    where: {
      id: refundId,
      organizationId: scope.organizationId,
      payment: { is: { deletedAt: null } },
    },
    include: {
      payment: {
        select: {
          id: true,
          paymentNumber: true,
          paymentReference: true,
          status: true,
          amount: true,
          currency: true,
        },
      },
    },
  });

  if (!refund) {
    throw new TenantResourceNotFoundError("Refund not found");
  }

  return formatRefundResponse(refund);
}

/**
 * Controlled soft reversal of an active PaymentAllocation.
 * Preserves the original allocation record (isActive = false), reconciles the
 * affected Invoice via Invoice Management's authoritative boundary, and restores
 * Payment.unallocatedAmount.
 */
export async function reversePaymentAllocation(
  ctx: OrganizationContext,
  paymentId: string,
  allocationId: string,
  input: ReverseAllocationInput,
) {
  const scope = createTenantScope(ctx);

  const result = await prisma.$transaction(async (tx) => {
    const lockedPayments = await tx.$queryRaw<
      Array<{
        id: string;
        paymentReference: string;
        amount: Prisma.Decimal;
        refundedAmount: Prisma.Decimal;
        currency: string;
        status: string;
        deletedAt: Date | null;
      }>
    >`
      SELECT "id", "paymentReference", "amount", "refundedAmount", "currency", "status", "deletedAt"
      FROM "payments"
      WHERE "id" = ${paymentId}::uuid AND "organizationId" = ${scope.organizationId}
      FOR UPDATE
    `;

    const payment = lockedPayments[0];
    if (!payment || payment.deletedAt !== null) {
      throw new TenantResourceNotFoundError("Payment not found");
    }

    const allocation = await tx.paymentAllocation.findFirst({
      where: {
        id: allocationId,
        paymentId: payment.id,
        organizationId: scope.organizationId,
      },
    });

    if (!allocation) {
      throw new TenantResourceNotFoundError("Payment allocation not found");
    }

    if (!allocation.isActive) {
      throw new PaymentServiceError(
        "ALLOCATION_ALREADY_REVERSED",
        "This payment allocation has already been reversed",
        409,
      );
    }

    const reversedAt = new Date();
    await tx.paymentAllocation.update({
      where: {
        id_organizationId: {
          id: allocation.id,
          organizationId: scope.organizationId,
        },
      },
      data: {
        isActive: false,
        reversedAt,
        reversedById: ctx.userId,
        reversalReason: input.reason,
      },
    });

    // Only reconcile Invoice balances if the parent payment was confirmed/settled
    let invoiceReconciliation = null;
    if (
      payment.status === "SUCCEEDED" ||
      payment.status === "PARTIALLY_REFUNDED"
    ) {
      invoiceReconciliation = await reconcileInvoicePaymentReversalWithTx(tx, {
        organizationId: scope.organizationId,
        invoiceId: allocation.invoiceId,
        paymentId: payment.id,
        paymentReference: payment.paymentReference,
        allocationId: allocation.id,
        allocatedAmount: allocation.allocatedAmount,
        currency: allocation.currency,
        actorId: ctx.userId,
        reason: input.reason,
      });
    }

    const remainingAgg = await tx.paymentAllocation.aggregate({
      where: {
        organizationId: scope.organizationId,
        paymentId: payment.id,
        isActive: true,
      },
      _sum: { allocatedAmount: true },
    });

    const newAllocated = round4(remainingAgg._sum.allocatedAmount ?? ZERO);
    const eligibleCeiling = round4(payment.amount.sub(payment.refundedAmount));
    const newUnallocated = round4(
      eligibleCeiling.sub(newAllocated).gte(ZERO)
        ? eligibleCeiling.sub(newAllocated)
        : ZERO,
    );

    await tx.payment.update({
      where: {
        id_organizationId: {
          id: payment.id,
          organizationId: scope.organizationId,
        },
      },
      data: {
        allocatedAmount: newAllocated,
        unallocatedAmount: newUnallocated,
        updatedById: ctx.userId,
        version: { increment: 1 },
      },
    });

    await tx.paymentActivity.create({
      data: {
        organizationId: scope.organizationId,
        paymentId: payment.id,
        activityType: "PAYMENT_ALLOCATION_REVERSED",
        description: `Allocation ${allocation.id} reversed (${allocation.currency} ${allocation.allocatedAmount.toFixed(4)}): ${input.reason}`,
        actorId: ctx.userId,
        metadata: {
          allocationId: allocation.id,
          invoiceId: allocation.invoiceId,
          reversedAmount: allocation.allocatedAmount.toFixed(4),
          reason: input.reason,
          newAllocatedAmount: newAllocated.toFixed(4),
          newUnallocatedAmount: newUnallocated.toFixed(4),
        },
      },
    });

    return {
      allocationId: allocation.id,
      paymentId: payment.id,
      invoiceId: allocation.invoiceId,
      isActive: false,
      reversedAt,
      reversalReason: input.reason,
      paymentAllocatedAmount: newAllocated.toFixed(4),
      paymentUnallocatedAmount: newUnallocated.toFixed(4),
      invoice: invoiceReconciliation
        ? {
            id: invoiceReconciliation.invoiceId,
            previousStatus: invoiceReconciliation.previousStatus,
            newStatus: invoiceReconciliation.newStatus,
            amountPaid: invoiceReconciliation.amountPaid.toFixed(4),
            balanceDue: invoiceReconciliation.balanceDue.toFixed(4),
          }
        : null,
    };
  });

  return result;
}
