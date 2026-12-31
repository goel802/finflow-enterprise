import type { OrganizationContext } from "../../common/types/express.js";
import {
  Prisma,
  type PaymentActivityType,
  type PaymentRefundStatus,
  type PaymentStatus,
} from "../../generated/prisma/client.js";
import { prisma } from "../../infrastructure/database/prisma.js";
import {
  TenantResourceNotFoundError,
  createTenantScope,
} from "../../infrastructure/database/tenant-scope.js";
import { reconcileInvoicePaymentAllocationWithTx } from "../invoices/invoice-payment-integration.service.js";
import { PaymentServiceError } from "./payments.service.js";
import { getPaymentById } from "./payments-read.service.js";
import { getRefundById } from "./payment-refund.service.js";
import type {
  PaymentTransitionInput,
  RefundTransitionInput,
} from "./payments.schemas.js";

const Decimal = Prisma.Decimal;
const ZERO = new Decimal(0);
const PAYMENT_RECEIPT_SERIES_KEY = "DEFAULT";
const PAYMENT_RECEIPT_PREFIX = "RCPT-";
const PAYMENT_RECEIPT_PADDING = 6;

function round4(val: Prisma.Decimal): Prisma.Decimal {
  return val.toDecimalPlaces(4, Decimal.ROUND_HALF_UP);
}

/**
 * Canonical Payment Lifecycle State Machine.
 * NOTE: PARTIALLY_REFUNDED and REFUNDED are strictly system-derived when a
 * PaymentRefund reaches SUCCEEDED; they cannot be set directly via the payment
 * transition endpoint.
 */
export const PAYMENT_TRANSITION_MATRIX: Record<
  PaymentStatus,
  readonly PaymentStatus[]
> = {
  PENDING: ["PROCESSING", "SUCCEEDED", "FAILED", "CANCELLED"],
  PROCESSING: ["SUCCEEDED", "FAILED"],
  SUCCEEDED: [],
  FAILED: [],
  CANCELLED: [],
  PARTIALLY_REFUNDED: [],
  REFUNDED: [],
};

/**
 * Canonical Refund Lifecycle State Machine.
 */
export const REFUND_TRANSITION_MATRIX: Record<
  PaymentRefundStatus,
  readonly PaymentRefundStatus[]
> = {
  PENDING: ["PROCESSING", "SUCCEEDED", "FAILED", "CANCELLED"],
  PROCESSING: ["SUCCEEDED", "FAILED"],
  SUCCEEDED: [],
  FAILED: [],
  CANCELLED: [],
};

async function generateNextReceiptNumber(
  tx: Prisma.TransactionClient,
  organizationId: string,
): Promise<string> {
  await tx.$executeRaw`
    INSERT INTO "payment_number_sequences" ("id", "organizationId", "seriesKey", "prefix", "padding", "currentValue", "createdAt", "updatedAt")
    VALUES (gen_random_uuid(), ${organizationId}, ${PAYMENT_RECEIPT_SERIES_KEY}, ${PAYMENT_RECEIPT_PREFIX}, ${PAYMENT_RECEIPT_PADDING}, 0, NOW(), NOW())
    ON CONFLICT ("organizationId", "seriesKey") DO NOTHING
  `;

  const locked = await tx.$queryRaw<
    Array<{ id: string; prefix: string; padding: number; currentValue: number }>
  >`
    SELECT "id", "prefix", "padding", "currentValue"
    FROM "payment_number_sequences"
    WHERE "organizationId" = ${organizationId} AND "seriesKey" = ${PAYMENT_RECEIPT_SERIES_KEY}
    FOR UPDATE
  `;

  const seq = locked[0];
  if (!seq) {
    throw new Error("Failed to acquire payment receipt sequence lock");
  }

  const nextValue = seq.currentValue + 1;
  await tx.paymentNumberSequence.update({
    where: { id: seq.id },
    data: { currentValue: nextValue },
  });

  return `${seq.prefix}${String(nextValue).padStart(seq.padding, "0")}`;
}

/**
 * Executes an explicit, atomic, concurrency-safe Payment status transition.
 * - Acquires a row-level lock (`FOR UPDATE`) on the Payment.
 * - Enforces optional optimistic concurrency via `version`.
 * - Enforces `PAYMENT_TRANSITION_MATRIX`.
 * - On `-> SUCCEEDED`: assigns `paymentNumber` (`RCPT-000001`), sets `receivedAt`,
 *   reconciles every active attached `PaymentAllocation` with its target Invoice
 *   via `reconcileInvoicePaymentAllocationWithTx`, updates payment balances, and
 *   appends status history + activity atomically.
 */
export async function transitionPaymentStatus(
  ctx: OrganizationContext,
  paymentId: string,
  input: PaymentTransitionInput,
) {
  const scope = createTenantScope(ctx);

  await prisma.$transaction(async (tx) => {
    const lockedPayments = await tx.$queryRaw<
      Array<{
        id: string;
        paymentNumber: string | null;
        paymentReference: string;
        customerId: string;
        currency: string;
        status: PaymentStatus;
        amount: Prisma.Decimal;
        refundedAmount: Prisma.Decimal;
        providerReference: string | null;
        version: number;
        deletedAt: Date | null;
      }>
    >`
      SELECT "id", "paymentNumber", "paymentReference", "customerId", "currency",
             "status", "amount", "refundedAmount", "providerReference",
             "version", "deletedAt"
      FROM "payments"
      WHERE "id" = ${paymentId}::uuid AND "organizationId" = ${scope.organizationId}
      FOR UPDATE
    `;

    const payment = lockedPayments[0];
    if (!payment || payment.deletedAt !== null) {
      throw new TenantResourceNotFoundError("Payment not found");
    }

    if (input.version !== undefined && payment.version !== input.version) {
      throw new PaymentServiceError(
        "PAYMENT_VERSION_CONFLICT",
        "Payment was modified by another request. Please refresh and retry.",
        409,
      );
    }

    const allowed = PAYMENT_TRANSITION_MATRIX[payment.status] ?? [];
    if (!allowed.includes(input.toStatus)) {
      throw new PaymentServiceError(
        "INVALID_STATUS_TRANSITION",
        `Cannot transition payment from "${payment.status}" to "${input.toStatus}"`,
        409,
      );
    }

    const now = new Date();
    const updateData: Prisma.PaymentUncheckedUpdateInput = {
      status: input.toStatus,
      updatedById: ctx.userId,
      version: { increment: 1 },
    };

    if (input.reference !== undefined) {
      updateData.providerReference = input.reference;
    }

    let activityType: PaymentActivityType = "PAYMENT_STATUS_CHANGED";
    let activityDescription = `Payment status changed from ${payment.status} to ${input.toStatus}`;
    const activityMetadata: Record<string, unknown> = {
      previousStatus: payment.status,
      newStatus: input.toStatus,
      reason: input.reason ?? null,
      reference: input.reference ?? null,
    };

    if (input.toStatus === "PROCESSING") {
      activityType = "PAYMENT_PROCESSING_STARTED";
      activityDescription = `Payment processing started (from ${payment.status})`;
    } else if (input.toStatus === "FAILED") {
      updateData.failureReason = input.reason ?? null;
      activityType = "PAYMENT_FAILED";
      activityDescription = `Payment marked FAILED: ${input.reason}`;
    } else if (input.toStatus === "CANCELLED") {
      const activeAllocCount = await tx.paymentAllocation.count({
        where: {
          organizationId: scope.organizationId,
          paymentId: payment.id,
          isActive: true,
        },
      });
      if (activeAllocCount > 0) {
        throw new PaymentServiceError(
          "PAYMENT_HAS_ACTIVE_ALLOCATIONS",
          "Cannot cancel a payment with active invoice allocations. Reverse all active allocations first.",
          409,
        );
      }
      updateData.failureReason = input.reason ?? null;
      activityType = "PAYMENT_CANCELLED";
      activityDescription = `Payment cancelled: ${input.reason}`;
    } else if (input.toStatus === "SUCCEEDED") {
      const paymentNumber =
        payment.paymentNumber ??
        (await generateNextReceiptNumber(tx, scope.organizationId));

      updateData.paymentNumber = paymentNumber;
      updateData.receivedAt = now;
      updateData.failureReason = null;

      // Reconcile any active allocations attached during recording (sorted by invoiceId to prevent deadlocks)
      const activeAllocations = await tx.paymentAllocation.findMany({
        where: {
          organizationId: scope.organizationId,
          paymentId: payment.id,
          isActive: true,
        },
        orderBy: [{ invoiceId: "asc" }, { id: "asc" }],
        select: {
          id: true,
          invoiceId: true,
          allocatedAmount: true,
          currency: true,
        },
      });

      let totalAllocated = ZERO;
      for (const alloc of activeAllocations) {
        totalAllocated = round4(totalAllocated.add(alloc.allocatedAmount));
      }
      const reconciledInvoiceIds: string[] = [];

      const eligibleCeiling = round4(payment.amount.sub(payment.refundedAmount));
      if (totalAllocated.gt(eligibleCeiling)) {
        throw new PaymentServiceError(
          "ALLOCATION_EXCEEDS_PAYMENT_BALANCE",
          `Total allocations (${totalAllocated.toFixed(4)}) exceed payment amount (${eligibleCeiling.toFixed(4)})`,
          422,
        );
      }

      const unallocated = round4(eligibleCeiling.sub(totalAllocated));
      updateData.allocatedAmount = totalAllocated;
      updateData.unallocatedAmount = unallocated;

      // Persist SUCCEEDED status BEFORE calling reconcileInvoicePaymentAllocationWithTx
      // so its authoritative aggregate query includes this payment's active allocations.
      await tx.payment.update({
        where: {
          id_organizationId: {
            id: payment.id,
            organizationId: scope.organizationId,
          },
        },
        data: updateData,
      });

      for (const alloc of activeAllocations) {
        const lockedInvoices = await tx.$queryRaw<
          Array<{
            id: string;
            customerId: string;
            currency: string;
            status: string;
            balanceDue: Prisma.Decimal;
            deletedAt: Date | null;
          }>
        >`
          SELECT "id", "customerId", "currency", "status", "balanceDue", "deletedAt"
          FROM "invoices"
          WHERE "id" = ${alloc.invoiceId}::uuid AND "organizationId" = ${scope.organizationId}
          FOR UPDATE
        `;

        const invoice = lockedInvoices[0];
        if (!invoice || invoice.deletedAt !== null) {
          throw new TenantResourceNotFoundError("Invoice not found");
        }
        if (invoice.customerId !== payment.customerId) {
          throw new PaymentServiceError(
            "CUSTOMER_INVOICE_MISMATCH",
            `Invoice ${invoice.id} does not belong to the payment's customer`,
            400,
          );
        }
        if (invoice.currency !== payment.currency) {
          throw new PaymentServiceError(
            "CURRENCY_MISMATCH",
            `Payment currency "${payment.currency}" does not match invoice currency "${invoice.currency}"`,
            400,
          );
        }
        if (invoice.status !== "ISSUED" && invoice.status !== "PARTIALLY_PAID") {
          throw new PaymentServiceError(
            "INVOICE_NOT_ELIGIBLE_FOR_PAYMENT",
            `Invoice in status "${invoice.status}" is not eligible for payment confirmation`,
            422,
          );
        }
        if (alloc.allocatedAmount.gt(invoice.balanceDue)) {
          throw new PaymentServiceError(
            "ALLOCATION_EXCEEDS_INVOICE_BALANCE",
            `Allocation amount (${alloc.allocatedAmount.toFixed(4)}) exceeds invoice balance due (${invoice.balanceDue.toFixed(4)})`,
            422,
          );
        }

        await reconcileInvoicePaymentAllocationWithTx(tx, {
          organizationId: scope.organizationId,
          invoiceId: invoice.id,
          paymentId: payment.id,
          paymentReference: payment.paymentReference,
          allocationId: alloc.id,
          allocatedAmount: alloc.allocatedAmount,
          currency: alloc.currency,
          actorId: ctx.userId,
          reason: input.reason ?? `Payment ${paymentNumber} confirmed`,
        });

        reconciledInvoiceIds.push(invoice.id);
      }

      activityType = "PAYMENT_SUCCEEDED";
      activityDescription = `Payment confirmed (${paymentNumber})`;
      activityMetadata.paymentNumber = paymentNumber;
      activityMetadata.reconciledInvoiceIds = reconciledInvoiceIds;
      activityMetadata.allocatedAmount = totalAllocated.toFixed(4);
      activityMetadata.unallocatedAmount = unallocated.toFixed(4);
    }

    if (input.toStatus !== "SUCCEEDED") {
      await tx.payment.update({
        where: {
          id_organizationId: {
            id: payment.id,
            organizationId: scope.organizationId,
          },
        },
        data: updateData,
      });
    }

    await tx.paymentStatusHistory.create({
      data: {
        organizationId: scope.organizationId,
        paymentId: payment.id,
        previousStatus: payment.status,
        newStatus: input.toStatus,
        reason: input.reason ?? null,
        changedById: ctx.userId,
      },
    });

    await tx.paymentActivity.create({
      data: {
        organizationId: scope.organizationId,
        paymentId: payment.id,
        activityType,
        description: activityDescription,
        actorId: ctx.userId,
        metadata: activityMetadata as Prisma.InputJsonValue,
      },
    });
  });

  return getPaymentById(ctx, paymentId);
}

/**
 * Executes an explicit, atomic, concurrency-safe PaymentRefund status transition.
 * - Locks both the PaymentRefund and its parent Payment (`FOR UPDATE`).
 * - Enforces `REFUND_TRANSITION_MATRIX`.
 * - On `-> SUCCEEDED`: recomputes `Payment.refundedAmount = SUM(SUCCEEDED refunds)`,
 *   updates `Payment.unallocatedAmount`, and derives `Payment.status`
 *   (`PARTIALLY_REFUNDED` vs `REFUNDED`). Appends `PaymentStatusHistory` if status changed.
 * - On `-> FAILED` or `-> CANCELLED`: records `failureReason`; reserved refundable
 *   balance is automatically freed since reservation aggregates PENDING|PROCESSING|SUCCEEDED.
 */
export async function transitionRefundStatus(
  ctx: OrganizationContext,
  refundId: string,
  input: RefundTransitionInput,
) {
  const scope = createTenantScope(ctx);

  await prisma.$transaction(async (tx) => {
    // 1. Lock refund row first to get paymentId
    const lockedRefunds = await tx.$queryRaw<
      Array<{
        id: string;
        paymentId: string;
        refundReference: string;
        amount: Prisma.Decimal;
        currency: string;
        status: PaymentRefundStatus;
        providerReference: string | null;
      }>
    >`
      SELECT "id", "paymentId", "refundReference", "amount", "currency", "status", "providerReference"
      FROM "payment_refunds"
      WHERE "id" = ${refundId}::uuid AND "organizationId" = ${scope.organizationId}
      FOR UPDATE
    `;

    const refund = lockedRefunds[0];
    if (!refund) {
      throw new TenantResourceNotFoundError("Refund not found");
    }

    // 2. Lock parent payment row
    const lockedPayments = await tx.$queryRaw<
      Array<{
        id: string;
        amount: Prisma.Decimal;
        allocatedAmount: Prisma.Decimal;
        refundedAmount: Prisma.Decimal;
        currency: string;
        status: PaymentStatus;
        deletedAt: Date | null;
      }>
    >`
      SELECT "id", "amount", "allocatedAmount", "refundedAmount", "currency", "status", "deletedAt"
      FROM "payments"
      WHERE "id" = ${refund.paymentId}::uuid AND "organizationId" = ${scope.organizationId}
      FOR UPDATE
    `;

    const payment = lockedPayments[0];
    if (!payment || payment.deletedAt !== null) {
      throw new TenantResourceNotFoundError("Payment not found");
    }

    const allowed = REFUND_TRANSITION_MATRIX[refund.status] ?? [];
    if (!allowed.includes(input.toStatus)) {
      throw new PaymentServiceError(
        "INVALID_REFUND_STATUS_TRANSITION",
        `Cannot transition refund from "${refund.status}" to "${input.toStatus}"`,
        409,
      );
    }

    const now = new Date();
    const refundUpdate: Prisma.PaymentRefundUncheckedUpdateInput = {
      status: input.toStatus,
    };

    if (input.providerReference !== undefined) {
      refundUpdate.providerReference = input.providerReference;
    }

    let activityType: PaymentActivityType = "PAYMENT_STATUS_CHANGED";
    let activityDescription = `Refund ${refund.refundReference} transitioned from ${refund.status} to ${input.toStatus}`;
    const activityMetadata: Record<string, unknown> = {
      refundId: refund.id,
      refundReference: refund.refundReference,
      previousRefundStatus: refund.status,
      newRefundStatus: input.toStatus,
      amount: refund.amount.toFixed(4),
      currency: refund.currency,
      reason: input.reason ?? null,
    };

    if (input.toStatus === "PROCESSING") {
      activityType = "PAYMENT_REFUND_PROCESSING";
      activityDescription = `Refund ${refund.refundReference} processing started`;
    } else if (input.toStatus === "FAILED") {
      refundUpdate.failureReason = input.reason ?? null;
      activityType = "PAYMENT_REFUND_FAILED";
      activityDescription = `Refund ${refund.refundReference} failed: ${input.reason}`;
    } else if (input.toStatus === "CANCELLED") {
      refundUpdate.failureReason = input.reason ?? null;
      activityType = "PAYMENT_REFUND_CANCELLED";
      activityDescription = `Refund ${refund.refundReference} cancelled: ${input.reason}`;
    } else if (input.toStatus === "SUCCEEDED") {
      refundUpdate.completedAt = now;
      refundUpdate.approvedById = ctx.userId;
      refundUpdate.approvedAt = now;
      refundUpdate.failureReason = null;

      await tx.paymentRefund.update({
        where: {
          id_organizationId: {
            id: refund.id,
            organizationId: scope.organizationId,
          },
        },
        data: refundUpdate,
      });

      // Recompute authoritative total refunded amount from persisted SUCCEEDED refunds
      const succeededAgg = await tx.paymentRefund.aggregate({
        where: {
          organizationId: scope.organizationId,
          paymentId: payment.id,
          status: "SUCCEEDED",
        },
        _sum: { amount: true },
      });

      const newRefundedTotal = round4(succeededAgg._sum.amount ?? ZERO);
      if (newRefundedTotal.gt(payment.amount)) {
        throw new PaymentServiceError(
          "REFUND_EXCEEDS_AVAILABLE_BALANCE",
          `Total succeeded refunds (${newRefundedTotal.toFixed(4)}) would exceed payment amount (${payment.amount.toFixed(4)})`,
          422,
        );
      }

      const derivedPaymentStatus: PaymentStatus = newRefundedTotal.eq(
        payment.amount,
      )
        ? "REFUNDED"
        : "PARTIALLY_REFUNDED";

      const eligibleCeiling = round4(payment.amount.sub(newRefundedTotal));
      const newUnallocated = round4(
        eligibleCeiling.sub(payment.allocatedAmount).gte(ZERO)
          ? eligibleCeiling.sub(payment.allocatedAmount)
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
          refundedAmount: newRefundedTotal,
          unallocatedAmount: newUnallocated,
          status: derivedPaymentStatus,
          updatedById: ctx.userId,
          version: { increment: 1 },
        },
      });

      if (derivedPaymentStatus !== payment.status) {
        await tx.paymentStatusHistory.create({
          data: {
            organizationId: scope.organizationId,
            paymentId: payment.id,
            previousStatus: payment.status,
            newStatus: derivedPaymentStatus,
            reason:
              input.reason ??
              `Refund ${refund.refundReference} settled (${refund.currency} ${refund.amount.toFixed(4)})`,
            changedById: ctx.userId,
          },
        });
      }

      activityType = "PAYMENT_REFUND_SUCCEEDED";
      activityDescription = `Refund ${refund.refundReference} succeeded (${refund.currency} ${refund.amount.toFixed(4)})`;
      activityMetadata.newRefundedAmount = newRefundedTotal.toFixed(4);
      activityMetadata.derivedPaymentStatus = derivedPaymentStatus;
      activityMetadata.newUnallocatedAmount = newUnallocated.toFixed(4);

      await tx.paymentActivity.create({
        data: {
          organizationId: scope.organizationId,
          paymentId: payment.id,
          activityType,
          description: activityDescription,
          actorId: ctx.userId,
          metadata: activityMetadata as Prisma.InputJsonValue,
        },
      });

      return;
    }

    await tx.paymentRefund.update({
      where: {
        id_organizationId: {
          id: refund.id,
          organizationId: scope.organizationId,
        },
      },
      data: refundUpdate,
    });

    await tx.paymentActivity.create({
      data: {
        organizationId: scope.organizationId,
        paymentId: payment.id,
        activityType,
        description: activityDescription,
        actorId: ctx.userId,
        metadata: activityMetadata as Prisma.InputJsonValue,
      },
    });
  });

  return getRefundById(ctx, refundId);
}
