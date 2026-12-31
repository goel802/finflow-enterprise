import { createHash } from "node:crypto";
import type { OrganizationContext } from "../../common/types/express.js";
import { Prisma } from "../../generated/prisma/client.js";
import { prisma } from "../../infrastructure/database/prisma.js";
import {
  TenantResourceNotFoundError,
  createTenantScope,
} from "../../infrastructure/database/tenant-scope.js";
import { getPaymentById } from "./payments-read.service.js";
import type {
  CreatePaymentInput,
  UpdatePaymentInput,
} from "./payments.schemas.js";

const Decimal = Prisma.Decimal;
const ZERO = new Decimal(0);
const IDEMPOTENCY_TTL_MS = 24 * 60 * 60 * 1000;
const PAYMENT_REF_SERIES_KEY = "PAYMENT_REF";
const PAYMENT_REF_PREFIX = "PAY-REF-";
const PAYMENT_REF_PADDING = 6;

export class PaymentServiceError extends Error {
  public readonly statusCode: number;
  public readonly code: string;

  constructor(code: string, message: string, statusCode = 400) {
    super(message);
    this.name = "PaymentServiceError";
    this.code = code;
    this.statusCode = statusCode;
  }
}

function hashPaymentRequest(input: CreatePaymentInput): string {
  return createHash("sha256").update(JSON.stringify(input)).digest("hex");
}

function round4(val: Prisma.Decimal): Prisma.Decimal {
  return val.toDecimalPlaces(4, Decimal.ROUND_HALF_UP);
}

async function generateNextPaymentReference(
  tx: Prisma.TransactionClient,
  organizationId: string,
): Promise<string> {
  await tx.$executeRaw`
    INSERT INTO "payment_number_sequences" ("id", "organizationId", "seriesKey", "prefix", "padding", "currentValue", "createdAt", "updatedAt")
    VALUES (gen_random_uuid(), ${organizationId}, ${PAYMENT_REF_SERIES_KEY}, ${PAYMENT_REF_PREFIX}, ${PAYMENT_REF_PADDING}, 0, NOW(), NOW())
    ON CONFLICT ("organizationId", "seriesKey") DO NOTHING
  `;

  const locked = await tx.$queryRaw<
    Array<{ id: string; prefix: string; padding: number; currentValue: number }>
  >`
    SELECT "id", "prefix", "padding", "currentValue"
    FROM "payment_number_sequences"
    WHERE "organizationId" = ${organizationId} AND "seriesKey" = ${PAYMENT_REF_SERIES_KEY}
    FOR UPDATE
  `;

  const seq = locked[0];
  if (!seq) {
    throw new Error("Failed to acquire payment reference sequence lock");
  }

  const nextValue = seq.currentValue + 1;
  await tx.paymentNumberSequence.update({
    where: { id: seq.id },
    data: { currentValue: nextValue },
  });

  return `${seq.prefix}${String(nextValue).padStart(seq.padding, "0")}`;
}

function formatPaymentResponse(payment: {
  id: string;
  version: number;
  paymentNumber: string | null;
  paymentReference: string;
  currency: string;
  amount: Prisma.Decimal;
  allocatedAmount: Prisma.Decimal;
  unallocatedAmount: Prisma.Decimal;
  refundedAmount: Prisma.Decimal;
  paymentMethod: string;
  paymentSource: string;
  status: string;
  paymentDate: Date;
  receivedAt: Date | null;
  transactionReference: string | null;
  providerName: string | null;
  providerReference: string | null;
  notes: string | null;
  createdById: string | null;
  createdAt: Date;
  updatedAt: Date;
  customer: {
    id: string;
    customerCode: string;
    customerType: string;
    firstName: string | null;
    lastName: string | null;
    businessName: string | null;
  };
  allocations: Array<{
    id: string;
    invoiceId: string;
    allocatedAmount: Prisma.Decimal;
    currency: string;
    allocationDate: Date;
    isActive: boolean;
    invoice: {
      id: string;
      invoiceNumber: string | null;
      invoiceReference: string;
      status: string;
    };
  }>;
}) {
  const displayName =
    payment.customer.customerType === "BUSINESS" && payment.customer.businessName
      ? payment.customer.businessName
      : [payment.customer.firstName, payment.customer.lastName]
          .filter(Boolean)
          .join(" ") || "Unknown Customer";

  return {
    id: payment.id,
    version: payment.version,
    paymentNumber: payment.paymentNumber,
    paymentReference: payment.paymentReference,
    status: payment.status,
    currency: payment.currency,
    amount: payment.amount.toFixed(4),
    allocatedAmount: payment.allocatedAmount.toFixed(4),
    unallocatedAmount: payment.unallocatedAmount.toFixed(4),
    refundedAmount: payment.refundedAmount.toFixed(4),
    paymentMethod: payment.paymentMethod,
    paymentSource: payment.paymentSource,
    paymentDate: payment.paymentDate,
    receivedAt: payment.receivedAt,
    transactionReference: payment.transactionReference,
    providerName: payment.providerName,
    providerReference: payment.providerReference,
    notes: payment.notes,
    customer: {
      id: payment.customer.id,
      customerCode: payment.customer.customerCode,
      customerType: payment.customer.customerType,
      displayName,
    },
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
    })),
    createdById: payment.createdById,
    createdAt: payment.createdAt,
    updatedAt: payment.updatedAt,
  };
}

/**
 * Records a new PENDING payment with optional pending invoice allocations.
 * IMPORTANT: Creating a PENDING payment does NOT modify Invoice.amountPaid,
 * Invoice.balanceDue, or Invoice.status. Only confirmed/settled payments
 * affect invoice balances via the future confirmation workflow.
 */
export async function createPayment(
  ctx: OrganizationContext,
  input: CreatePaymentInput,
  idempotencyKey?: string,
) {
  const scope = createTenantScope(ctx);
  const requestHash = idempotencyKey ? hashPaymentRequest(input) : null;
  const paymentAmount = round4(new Decimal(input.amount));

  const outcome = await prisma.$transaction(async (tx) => {
    if (idempotencyKey && requestHash) {
      await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${`payment_idem:${scope.organizationId}:${idempotencyKey}`}))`;

      const existingKey = await tx.paymentIdempotencyKey.findUnique({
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
            throw new PaymentServiceError(
              "IDEMPOTENCY_KEY_CONFLICT",
              "Idempotency-Key was already used with a different request payload",
              409,
            );
          }
          return {
            paymentId: existingKey.paymentId,
            idempotentReplay: true,
          };
        }

        await tx.paymentIdempotencyKey.delete({
          where: { id: existingKey.id },
        });
      }
    }

    // 1. Validate Customer belongs to active organization
    const customer = await tx.customer.findFirst({
      where: scope.where({
        id: input.customerId,
        deletedAt: null,
      }),
      select: { id: true, status: true },
    });

    if (!customer) {
      throw new TenantResourceNotFoundError("Customer not found");
    }

    // 2. Check duplicate providerReference if both providerName & providerReference supplied
    if (input.providerName && input.providerReference) {
      const existingProviderPayment = await tx.payment.findUnique({
        where: {
          organizationId_providerName_providerReference: {
            organizationId: scope.organizationId,
            providerName: input.providerName,
            providerReference: input.providerReference,
          },
        },
        select: { id: true },
      });

      if (existingProviderPayment) {
        throw new PaymentServiceError(
          "DUPLICATE_PROVIDER_REFERENCE",
          "A payment with this providerName and providerReference already exists",
          409,
        );
      }
    }

    // 3. Validate all target invoices inside transaction (lock rows to guard concurrent checks)
    let totalAllocated = ZERO;
    const validatedAllocations: Array<{
      invoiceId: string;
      allocatedAmount: Prisma.Decimal;
    }> = [];

    if (input.allocations.length > 0) {
      const sortedAllocs = [...input.allocations].sort((a, b) =>
        a.invoiceId.localeCompare(b.invoiceId),
      );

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

        if (invoice.customerId !== input.customerId) {
          throw new PaymentServiceError(
            "CUSTOMER_INVOICE_MISMATCH",
            `Invoice ${invoice.id} does not belong to customer ${input.customerId}`,
            400,
          );
        }

        if (invoice.currency !== input.currency) {
          throw new PaymentServiceError(
            "CURRENCY_MISMATCH",
            `Payment currency "${input.currency}" does not match invoice currency "${invoice.currency}"`,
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

        totalAllocated = totalAllocated.add(allocAmount);
        validatedAllocations.push({
          invoiceId: invoice.id,
          allocatedAmount: allocAmount,
        });
      }
    }

    totalAllocated = round4(totalAllocated);
    if (totalAllocated.gt(paymentAmount)) {
      throw new PaymentServiceError(
        "ALLOCATION_EXCEEDS_PAYMENT_AMOUNT",
        "Total allocated amount cannot exceed payment amount",
        400,
      );
    }

    const unallocatedAmount = round4(paymentAmount.sub(totalAllocated));
    const paymentReference = await generateNextPaymentReference(
      tx,
      scope.organizationId,
    );

    // 4. Create PENDING Payment (paymentNumber remains null until confirmed/settled)
    const payment = await tx.payment.create({
      data: {
        organizationId: scope.organizationId,
        customerId: customer.id,
        paymentReference,
        paymentNumber: null,
        currency: input.currency,
        amount: paymentAmount,
        allocatedAmount: totalAllocated,
        unallocatedAmount,
        refundedAmount: ZERO,
        paymentMethod: input.paymentMethod,
        paymentSource: input.paymentSource,
        status: "PENDING",
        paymentDate: new Date(input.paymentDate),
        receivedAt: null,
        transactionReference: input.transactionReference ?? null,
        providerName: input.providerName ?? null,
        providerReference: input.providerReference ?? null,
        notes: input.notes ?? null,
        metadata: input.metadata
          ? (input.metadata as Prisma.InputJsonValue)
          : undefined,
        createdById: ctx.userId,
        updatedById: ctx.userId,
      },
    });

    // 5. Create PaymentAllocation records (linked to PENDING payment; Invoice.amountPaid untouched)
    if (validatedAllocations.length > 0) {
      await tx.paymentAllocation.createMany({
        data: validatedAllocations.map((a) => ({
          organizationId: scope.organizationId,
          paymentId: payment.id,
          invoiceId: a.invoiceId,
          allocatedAmount: a.allocatedAmount,
          currency: input.currency,
          isActive: true,
          createdById: ctx.userId,
        })),
      });
    }

    // 6. Append initial PaymentStatusHistory
    await tx.paymentStatusHistory.create({
      data: {
        organizationId: scope.organizationId,
        paymentId: payment.id,
        previousStatus: null,
        newStatus: "PENDING",
        reason: "Payment recorded",
        changedById: ctx.userId,
      },
    });

    // 7. Append PaymentActivity
    await tx.paymentActivity.create({
      data: {
        organizationId: scope.organizationId,
        paymentId: payment.id,
        activityType: "PAYMENT_RECORDED",
        description: `Payment ${paymentReference} recorded (${input.currency} ${paymentAmount.toFixed(4)})`,
        actorId: ctx.userId,
        metadata: {
          paymentReference,
          amount: paymentAmount.toFixed(4),
          allocatedAmount: totalAllocated.toFixed(4),
          unallocatedAmount: unallocatedAmount.toFixed(4),
          allocationCount: validatedAllocations.length,
        },
      },
    });

    // 8. Persist Idempotency Key
    if (idempotencyKey && requestHash) {
      await tx.paymentIdempotencyKey.create({
        data: {
          organizationId: scope.organizationId,
          idempotencyKey,
          requestHash,
          paymentId: payment.id,
          expiresAt: new Date(Date.now() + IDEMPOTENCY_TTL_MS),
        },
      });
    }

    return {
      paymentId: payment.id,
      idempotentReplay: false,
    };
  });

  const fullPayment = await prisma.payment.findFirstOrThrow({
    where: {
      id: outcome.paymentId,
      organizationId: scope.organizationId,
    },
    include: {
      customer: {
        select: {
          id: true,
          customerCode: true,
          customerType: true,
          firstName: true,
          lastName: true,
          businessName: true,
        },
      },
      allocations: {
        include: {
          invoice: {
            select: {
              id: true,
              invoiceNumber: true,
              invoiceReference: true,
              status: true,
            },
          },
        },
      },
    },
  });

  return {
    idempotentReplay: outcome.idempotentReplay,
    payment: formatPaymentResponse(fullPayment),
  };
}

/**
 * Safely updates permitted metadata on a Payment without mutating financial
 * amounts, currency, allocations, refunds, or status.
 * Lifecycle restrictions:
 * - PENDING: notes, paymentDate, paymentMethod, transactionReference
 * - PROCESSING / SUCCEEDED / PARTIALLY_REFUNDED / REFUNDED / FAILED / CANCELLED: notes only
 */
export async function updatePayment(
  ctx: OrganizationContext,
  paymentId: string,
  input: UpdatePaymentInput,
) {
  const scope = createTenantScope(ctx);

  await prisma.$transaction(async (tx) => {
    const locked = await tx.$queryRaw<
      Array<{
        id: string;
        status: string;
        version: number;
        paymentDate: Date;
        paymentMethod: string;
        transactionReference: string | null;
        notes: string | null;
        deletedAt: Date | null;
      }>
    >`
      SELECT "id", "status", "version", "paymentDate", "paymentMethod",
             "transactionReference", "notes", "deletedAt"
      FROM "payments"
      WHERE "id" = ${paymentId}::uuid AND "organizationId" = ${scope.organizationId}
      FOR UPDATE
    `;

    const existing = locked[0];
    if (!existing || existing.deletedAt !== null) {
      throw new TenantResourceNotFoundError("Payment not found");
    }

    if (input.version !== undefined && existing.version !== input.version) {
      throw new PaymentServiceError(
        "PAYMENT_VERSION_CONFLICT",
        "Payment was modified by another request. Please refresh and retry.",
        409,
      );
    }

    const restrictedFieldsRequested = [
      input.paymentDate !== undefined ? "paymentDate" : null,
      input.paymentMethod !== undefined ? "paymentMethod" : null,
      input.transactionReference !== undefined ? "transactionReference" : null,
    ].filter((f): f is string => f !== null);

    if (existing.status !== "PENDING" && restrictedFieldsRequested.length > 0) {
      throw new PaymentServiceError(
        "PAYMENT_FIELD_LOCKED",
        `Cannot update [${restrictedFieldsRequested.join(", ")}] when payment status is "${existing.status}". Only "notes" can be updated after PENDING.`,
        409,
      );
    }

    const updateData: Prisma.PaymentUpdateInput = {
      updatedByUser: { connect: { id: ctx.userId } },
      version: { increment: 1 },
    };

    const previousValues: Record<string, unknown> = {};
    const newValues: Record<string, unknown> = {};
    const changedFields: string[] = [];

    if (input.paymentDate !== undefined) {
      const nextDate = new Date(input.paymentDate);
      updateData.paymentDate = nextDate;
      previousValues.paymentDate = existing.paymentDate.toISOString();
      newValues.paymentDate = nextDate.toISOString();
      changedFields.push("paymentDate");
    }
    if (input.paymentMethod !== undefined) {
      updateData.paymentMethod = input.paymentMethod;
      previousValues.paymentMethod = existing.paymentMethod;
      newValues.paymentMethod = input.paymentMethod;
      changedFields.push("paymentMethod");
    }
    if (input.transactionReference !== undefined) {
      updateData.transactionReference = input.transactionReference;
      previousValues.transactionReference = existing.transactionReference;
      newValues.transactionReference = input.transactionReference;
      changedFields.push("transactionReference");
    }
    if (input.notes !== undefined) {
      updateData.notes = input.notes;
      previousValues.notes = existing.notes;
      newValues.notes = input.notes;
      changedFields.push("notes");
    }

    await tx.payment.update({
      where: {
        id_organizationId: {
          id: paymentId,
          organizationId: scope.organizationId,
        },
      },
      data: updateData,
    });

    await tx.paymentActivity.create({
      data: {
        organizationId: scope.organizationId,
        paymentId,
        activityType: "PAYMENT_UPDATED",
        description: `Payment metadata updated (${changedFields.join(", ")})`,
        actorId: ctx.userId,
        metadata: {
          changedFields,
          previousValues,
          newValues,
          reason: input.reason ?? null,
          previousVersion: existing.version,
          newVersion: existing.version + 1,
        } as Prisma.InputJsonValue,
      },
    });
  });

  return getPaymentById(ctx, paymentId);
}
