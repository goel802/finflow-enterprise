import type { OrganizationContext } from "../../common/types/express.js";
import { Prisma } from "../../generated/prisma/client.js";
import { prisma } from "../../infrastructure/database/prisma.js";
import {
  TenantResourceNotFoundError,
  createTenantScope,
} from "../../infrastructure/database/tenant-scope.js";
import { reconcileInvoicePaymentAllocationWithTx } from "../invoices/invoice-payment-integration.service.js";
import { PaymentServiceError } from "./payments.service.js";
import type { AllocatePaymentInput } from "./payments.schemas.js";

const Decimal = Prisma.Decimal;
const ZERO = new Decimal(0);

function round4(val: Prisma.Decimal): Prisma.Decimal {
  return val.toDecimalPlaces(4, Decimal.ROUND_HALF_UP);
}

/**
 * Allocates an eligible confirmed payment (SUCCEEDED or PARTIALLY_REFUNDED)
 * across one or more eligible invoices atomically.
 * Locks Payment and target Invoices (sorted by UUID) to prevent deadlocks and over-allocation.
 */
export async function allocatePaymentToInvoices(
  ctx: OrganizationContext,
  paymentId: string,
  input: AllocatePaymentInput,
) {
  const scope = createTenantScope(ctx);

  const createdIds = await prisma.$transaction(async (tx) => {
    // 1. Lock Payment row
    const lockedPayments = await tx.$queryRaw<
      Array<{
        id: string;
        paymentReference: string;
        customerId: string;
        currency: string;
        status: string;
        amount: Prisma.Decimal;
        refundedAmount: Prisma.Decimal;
        deletedAt: Date | null;
      }>
    >`
      SELECT "id", "paymentReference", "customerId", "currency", "status",
             "amount", "refundedAmount", "deletedAt"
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
        "PAYMENT_NOT_ELIGIBLE_FOR_ALLOCATION",
        `Payment in status "${payment.status}" cannot be allocated. Only SUCCEEDED or PARTIALLY_REFUNDED payments are eligible.`,
        422,
      );
    }

    // 2. Compute authoritative available payment balance from persisted active allocations
    const existingAllocAgg = await tx.paymentAllocation.aggregate({
      where: {
        organizationId: scope.organizationId,
        paymentId: payment.id,
        isActive: true,
      },
      _sum: { allocatedAmount: true },
    });

    const existingAllocated = round4(
      existingAllocAgg._sum.allocatedAmount ?? ZERO,
    );
    const eligibleCeiling = round4(payment.amount.sub(payment.refundedAmount));
    const availableBalance = round4(eligibleCeiling.sub(existingAllocated));

    const sortedAllocs = [...input.allocations].sort((a, b) =>
      a.invoiceId.localeCompare(b.invoiceId),
    );

    let requestedTotal = ZERO;
    for (const a of sortedAllocs) {
      requestedTotal = requestedTotal.add(round4(new Decimal(a.amount)));
    }
    requestedTotal = round4(requestedTotal);

    if (requestedTotal.gt(availableBalance)) {
      throw new PaymentServiceError(
        "ALLOCATION_EXCEEDS_PAYMENT_BALANCE",
        `Requested allocation total (${requestedTotal.toFixed(4)}) exceeds available payment balance (${availableBalance.toFixed(4)})`,
        422,
      );
    }

    const newAllocationIds: string[] = [];

    // 3. Validate each target invoice (locked in sorted UUID order), create allocation, and invoke Invoice integration boundary
    for (const alloc of sortedAllocs) {
      const allocAmount = round4(new Decimal(alloc.amount));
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
          `Invoice in status "${invoice.status}" is not eligible for payment allocation`,
          422,
        );
      }

      if (allocAmount.gt(invoice.balanceDue)) {
        throw new PaymentServiceError(
          "ALLOCATION_EXCEEDS_INVOICE_BALANCE",
          `Allocation amount (${allocAmount.toFixed(4)}) exceeds invoice balance due (${invoice.balanceDue.toFixed(4)})`,
          422,
        );
      }

      const createdAlloc = await tx.paymentAllocation.create({
        data: {
          organizationId: scope.organizationId,
          paymentId: payment.id,
          invoiceId: invoice.id,
          allocatedAmount: allocAmount,
          currency: payment.currency,
          isActive: true,
          createdById: ctx.userId,
        },
      });
      newAllocationIds.push(createdAlloc.id);

      await reconcileInvoicePaymentAllocationWithTx(tx, {
        organizationId: scope.organizationId,
        invoiceId: invoice.id,
        paymentId: payment.id,
        paymentReference: payment.paymentReference,
        allocationId: createdAlloc.id,
        allocatedAmount: allocAmount,
        currency: payment.currency,
        actorId: ctx.userId,
        reason: input.reason,
      });
    }

    // 4. Update Payment allocated / unallocated balances
    const newTotalAllocated = round4(existingAllocated.add(requestedTotal));
    const newUnallocated = round4(eligibleCeiling.sub(newTotalAllocated));

    await tx.payment.update({
      where: {
        id_organizationId: {
          id: payment.id,
          organizationId: scope.organizationId,
        },
      },
      data: {
        allocatedAmount: newTotalAllocated,
        unallocatedAmount: newUnallocated,
        updatedById: ctx.userId,
        version: { increment: 1 },
      },
    });

    await tx.paymentActivity.create({
      data: {
        organizationId: scope.organizationId,
        paymentId: payment.id,
        activityType: "PAYMENT_ALLOCATED",
        description: `Allocated ${payment.currency} ${requestedTotal.toFixed(4)} across ${sortedAllocs.length} invoice(s)`,
        actorId: ctx.userId,
        metadata: {
          reason: input.reason ?? null,
          allocationIds: newAllocationIds,
          allocatedAmount: requestedTotal.toFixed(4),
          totalAllocatedAmount: newTotalAllocated.toFixed(4),
          unallocatedAmount: newUnallocated.toFixed(4),
        },
      },
    });

    return newAllocationIds;
  });

  const result = await getPaymentAllocations(ctx, paymentId);
  return {
    ...result,
    createdAllocationIds: createdIds,
  };
}

export async function getPaymentAllocations(
  ctx: OrganizationContext,
  paymentId: string,
) {
  const scope = createTenantScope(ctx);

  const payment = await prisma.payment.findFirst({
    where: {
      id: paymentId,
      organizationId: scope.organizationId,
      deletedAt: null,
    },
    select: {
      id: true,
      paymentNumber: true,
      paymentReference: true,
      status: true,
      currency: true,
      amount: true,
      allocatedAmount: true,
      unallocatedAmount: true,
      refundedAmount: true,
      allocations: {
        orderBy: { createdAt: "asc" },
        select: {
          id: true,
          invoiceId: true,
          allocatedAmount: true,
          currency: true,
          allocationDate: true,
          isActive: true,
          reversedAt: true,
          reversalReason: true,
          createdById: true,
          createdAt: true,
          invoice: {
            select: {
              id: true,
              invoiceNumber: true,
              invoiceReference: true,
              status: true,
              totalAmount: true,
              amountPaid: true,
              balanceDue: true,
            },
          },
        },
      },
    },
  });

  if (!payment) {
    throw new TenantResourceNotFoundError("Payment not found");
  }

  return {
    paymentId: payment.id,
    paymentNumber: payment.paymentNumber,
    paymentReference: payment.paymentReference,
    status: payment.status,
    currency: payment.currency,
    amount: payment.amount.toFixed(4),
    allocatedAmount: payment.allocatedAmount.toFixed(4),
    unallocatedAmount: payment.unallocatedAmount.toFixed(4),
    refundedAmount: payment.refundedAmount.toFixed(4),
    allocations: payment.allocations.map((a) => ({
      id: a.id,
      invoiceId: a.invoiceId,
      invoiceNumber: a.invoice.invoiceNumber,
      invoiceReference: a.invoice.invoiceReference,
      invoiceStatus: a.invoice.status,
      allocatedAmount: a.allocatedAmount.toFixed(4),
      currency: a.currency,
      allocationDate: a.allocationDate,
      isActive: a.isActive,
      reversedAt: a.reversedAt,
      reversalReason: a.reversalReason,
      createdById: a.createdById,
      createdAt: a.createdAt,
    })),
  };
}

export async function getInvoicePaymentHistory(
  ctx: OrganizationContext,
  invoiceId: string,
) {
  const scope = createTenantScope(ctx);

  const invoice = await prisma.invoice.findFirst({
    where: {
      id: invoiceId,
      organizationId: scope.organizationId,
      deletedAt: null,
    },
    select: {
      id: true,
      invoiceNumber: true,
      invoiceReference: true,
      status: true,
      currency: true,
      totalAmount: true,
      amountPaid: true,
      balanceDue: true,
    },
  });

  if (!invoice) {
    throw new TenantResourceNotFoundError("Invoice not found");
  }

  const allocations = await prisma.paymentAllocation.findMany({
    where: {
      organizationId: scope.organizationId,
      invoiceId: invoice.id,
    },
    orderBy: { createdAt: "asc" },
    select: {
      id: true,
      allocatedAmount: true,
      currency: true,
      allocationDate: true,
      isActive: true,
      reversedAt: true,
      reversalReason: true,
      payment: {
        select: {
          id: true,
          paymentNumber: true,
          paymentReference: true,
          status: true,
          paymentMethod: true,
          paymentDate: true,
          amount: true,
          currency: true,
        },
      },
    },
  });

  return {
    invoice: {
      id: invoice.id,
      invoiceNumber: invoice.invoiceNumber,
      invoiceReference: invoice.invoiceReference,
      status: invoice.status,
      currency: invoice.currency,
      totalAmount: invoice.totalAmount.toFixed(4),
      amountPaid: invoice.amountPaid.toFixed(4),
      balanceDue: invoice.balanceDue.toFixed(4),
    },
    payments: allocations.map((a) => ({
      allocationId: a.id,
      paymentId: a.payment.id,
      paymentNumber: a.payment.paymentNumber,
      paymentReference: a.payment.paymentReference,
      paymentStatus: a.payment.status,
      paymentMethod: a.payment.paymentMethod,
      paymentDate: a.payment.paymentDate,
      paymentAmount: a.payment.amount.toFixed(4),
      allocatedAmount: a.allocatedAmount.toFixed(4),
      currency: a.currency,
      allocationDate: a.allocationDate,
      isActive: a.isActive,
      reversedAt: a.reversedAt,
      reversalReason: a.reversalReason,
    })),
  };
}
