import { Prisma } from "../../generated/prisma/client.js";
import type { InvoiceStatus } from "../../generated/prisma/enums.js";
import { TenantResourceNotFoundError } from "../../infrastructure/database/tenant-scope.js";

const Decimal = Prisma.Decimal;
const ZERO = new Decimal(0);

export class InvoicePaymentIntegrationError extends Error {
  public readonly statusCode: number;
  public readonly code: string;

  constructor(code: string, message: string, statusCode = 422) {
    super(message);
    this.name = "InvoicePaymentIntegrationError";
    this.code = code;
    this.statusCode = statusCode;
  }
}

export interface ReconcileInvoiceAllocationParams {
  organizationId: string;
  invoiceId: string;
  paymentId: string;
  paymentReference: string;
  allocationId: string;
  allocatedAmount: Prisma.Decimal;
  currency: string;
  actorId: string;
  reason?: string;
}

/**
 * Authoritative Invoice Management boundary for applying confirmed payment allocations.
 * Must be called inside the same database transaction after locking the Invoice row
 * and creating the PaymentAllocation record.
 */
export async function reconcileInvoicePaymentAllocationWithTx(
  tx: Prisma.TransactionClient,
  params: ReconcileInvoiceAllocationParams,
): Promise<{
  invoiceId: string;
  previousStatus: InvoiceStatus;
  newStatus: InvoiceStatus;
  amountPaid: Prisma.Decimal;
  balanceDue: Prisma.Decimal;
}> {
  const lockedRows = await tx.$queryRaw<
    Array<{
      id: string;
      status: InvoiceStatus;
      totalAmount: Prisma.Decimal;
      currency: string;
      deletedAt: Date | null;
    }>
  >`
    SELECT "id", "status", "totalAmount", "currency", "deletedAt"
    FROM "invoices"
    WHERE "id" = ${params.invoiceId}::uuid AND "organizationId" = ${params.organizationId}
    FOR UPDATE
  `;

  const invoice = lockedRows[0];
  if (!invoice || invoice.deletedAt !== null) {
    throw new TenantResourceNotFoundError("Invoice not found");
  }

  if (invoice.status !== "ISSUED" && invoice.status !== "PARTIALLY_PAID") {
    throw new InvoicePaymentIntegrationError(
      "INVOICE_NOT_ELIGIBLE_FOR_PAYMENT",
      `Invoice in status "${invoice.status}" cannot receive payment allocations`,
      422,
    );
  }

  // Authoritative sum of active allocations from confirmed payments
  const agg = await tx.paymentAllocation.aggregate({
    where: {
      organizationId: params.organizationId,
      invoiceId: invoice.id,
      isActive: true,
      payment: {
        is: {
          deletedAt: null,
          status: { in: ["SUCCEEDED", "PARTIALLY_REFUNDED"] },
        },
      },
    },
    _sum: { allocatedAmount: true },
  });

  const amountPaid = (agg._sum.allocatedAmount ?? ZERO).toDecimalPlaces(
    4,
    Decimal.ROUND_HALF_UP,
  );
  const totalAmount = invoice.totalAmount.toDecimalPlaces(
    4,
    Decimal.ROUND_HALF_UP,
  );

  if (amountPaid.gt(totalAmount)) {
    throw new InvoicePaymentIntegrationError(
      "INVOICE_OVERPAYMENT_PREVENTED",
      `Confirmed allocations (${amountPaid.toFixed(4)}) would exceed invoice total (${totalAmount.toFixed(4)})`,
      422,
    );
  }

  const balanceDue = totalAmount
    .sub(amountPaid)
    .toDecimalPlaces(4, Decimal.ROUND_HALF_UP);

  let newStatus: InvoiceStatus = invoice.status;
  if (balanceDue.eq(ZERO)) {
    newStatus = "PAID";
  } else if (amountPaid.gt(ZERO)) {
    newStatus = "PARTIALLY_PAID";
  } else {
    newStatus = "ISSUED";
  }

  await tx.invoice.update({
    where: {
      id_organizationId: {
        id: invoice.id,
        organizationId: params.organizationId,
      },
    },
    data: {
      amountPaid,
      balanceDue,
      status: newStatus,
      updatedById: params.actorId,
      version: { increment: 1 },
    },
  });

  if (newStatus !== invoice.status) {
    await tx.invoiceStatusHistory.create({
      data: {
        organizationId: params.organizationId,
        invoiceId: invoice.id,
        previousStatus: invoice.status,
        newStatus,
        changedById: params.actorId,
        reason:
          params.reason ??
          `Payment ${params.paymentReference} allocated (${params.currency} ${params.allocatedAmount.toFixed(4)})`,
      },
    });
  }

  await tx.invoiceActivity.create({
    data: {
      organizationId: params.organizationId,
      invoiceId: invoice.id,
      activityType: "INVOICE_PAYMENT_ALLOCATED",
      description: `Allocated ${params.currency} ${params.allocatedAmount.toFixed(4)} from payment ${params.paymentReference}`,
      actorId: params.actorId,
      metadata: {
        paymentId: params.paymentId,
        paymentReference: params.paymentReference,
        allocationId: params.allocationId,
        allocatedAmount: params.allocatedAmount.toFixed(4),
        amountPaid: amountPaid.toFixed(4),
        balanceDue: balanceDue.toFixed(4),
        previousStatus: invoice.status,
        newStatus,
      },
    },
  });

  return {
    invoiceId: invoice.id,
    previousStatus: invoice.status,
    newStatus,
    amountPaid,
    balanceDue,
  };
}

/**
 * Authoritative Invoice Management boundary for reversing an active payment allocation.
 * Allows PAID -> PARTIALLY_PAID | ISSUED and PARTIALLY_PAID -> ISSUED inside a locked transaction.
 */
export async function reconcileInvoicePaymentReversalWithTx(
  tx: Prisma.TransactionClient,
  params: ReconcileInvoiceAllocationParams,
): Promise<{
  invoiceId: string;
  previousStatus: InvoiceStatus;
  newStatus: InvoiceStatus;
  amountPaid: Prisma.Decimal;
  balanceDue: Prisma.Decimal;
}> {
  const lockedRows = await tx.$queryRaw<
    Array<{
      id: string;
      status: InvoiceStatus;
      totalAmount: Prisma.Decimal;
      currency: string;
      deletedAt: Date | null;
    }>
  >`
    SELECT "id", "status", "totalAmount", "currency", "deletedAt"
    FROM "invoices"
    WHERE "id" = ${params.invoiceId}::uuid AND "organizationId" = ${params.organizationId}
    FOR UPDATE
  `;

  const invoice = lockedRows[0];
  if (!invoice || invoice.deletedAt !== null) {
    throw new TenantResourceNotFoundError("Invoice not found");
  }

  if (
    invoice.status !== "PAID" &&
    invoice.status !== "PARTIALLY_PAID" &&
    invoice.status !== "ISSUED"
  ) {
    throw new InvoicePaymentIntegrationError(
      "INVOICE_NOT_ELIGIBLE_FOR_REVERSAL",
      `Invoice in status "${invoice.status}" cannot reverse payment allocations`,
      422,
    );
  }

  const agg = await tx.paymentAllocation.aggregate({
    where: {
      organizationId: params.organizationId,
      invoiceId: invoice.id,
      isActive: true,
      payment: {
        is: {
          deletedAt: null,
          status: { in: ["SUCCEEDED", "PARTIALLY_REFUNDED"] },
        },
      },
    },
    _sum: { allocatedAmount: true },
  });

  const amountPaid = (agg._sum.allocatedAmount ?? ZERO).toDecimalPlaces(
    4,
    Decimal.ROUND_HALF_UP,
  );
  const totalAmount = invoice.totalAmount.toDecimalPlaces(
    4,
    Decimal.ROUND_HALF_UP,
  );
  const balanceDue = totalAmount
    .sub(amountPaid)
    .toDecimalPlaces(4, Decimal.ROUND_HALF_UP);

  let newStatus: InvoiceStatus = invoice.status;
  if (balanceDue.eq(ZERO)) {
    newStatus = "PAID";
  } else if (amountPaid.gt(ZERO)) {
    newStatus = "PARTIALLY_PAID";
  } else {
    newStatus = "ISSUED";
  }

  await tx.invoice.update({
    where: {
      id_organizationId: {
        id: invoice.id,
        organizationId: params.organizationId,
      },
    },
    data: {
      amountPaid,
      balanceDue,
      status: newStatus,
      updatedById: params.actorId,
      version: { increment: 1 },
    },
  });

  if (newStatus !== invoice.status) {
    await tx.invoiceStatusHistory.create({
      data: {
        organizationId: params.organizationId,
        invoiceId: invoice.id,
        previousStatus: invoice.status,
        newStatus,
        changedById: params.actorId,
        reason:
          params.reason ??
          `Allocation reversed from payment ${params.paymentReference}`,
      },
    });
  }

  await tx.invoiceActivity.create({
    data: {
      organizationId: params.organizationId,
      invoiceId: invoice.id,
      activityType: "INVOICE_PAYMENT_REVERSED",
      description: `Reversed ${params.currency} ${params.allocatedAmount.toFixed(4)} allocation from payment ${params.paymentReference}`,
      actorId: params.actorId,
      metadata: {
        paymentId: params.paymentId,
        paymentReference: params.paymentReference,
        allocationId: params.allocationId,
        reversedAmount: params.allocatedAmount.toFixed(4),
        amountPaid: amountPaid.toFixed(4),
        balanceDue: balanceDue.toFixed(4),
        previousStatus: invoice.status,
        newStatus,
        reason: params.reason ?? null,
      },
    },
  });

  return {
    invoiceId: invoice.id,
    previousStatus: invoice.status,
    newStatus,
    amountPaid,
    balanceDue,
  };
}
