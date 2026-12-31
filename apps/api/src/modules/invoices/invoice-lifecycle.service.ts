import type { OrganizationContext } from "../../common/types/express.js";
import { Prisma } from "../../generated/prisma/client.js";
import type { InvoiceStatus } from "../../generated/prisma/enums.js";
import { prisma } from "../../infrastructure/database/prisma.js";
import {
  TenantResourceNotFoundError,
  createTenantScope,
} from "../../infrastructure/database/tenant-scope.js";
import { calculateInvoiceDraft } from "./invoice-calculation.service.js";
import { getInvoiceById } from "./invoices-read.service.js";
import { InvoiceServiceError } from "./invoices.service.js";
import type {
  LifecycleActionInput,
  RejectInvoiceInput,
} from "./invoices.schemas.js";

const ISSUED_SERIES_KEY = "DEFAULT";
const ISSUED_PREFIX = "INV-";
const ISSUED_PADDING = 6;

export const INVOICE_TRANSITION_MATRIX: Record<
  InvoiceStatus,
  readonly InvoiceStatus[]
> = {
  DRAFT: ["PENDING_APPROVAL", "CANCELLED"],
  PENDING_APPROVAL: ["APPROVED", "REJECTED"],
  APPROVED: ["ISSUED", "CANCELLED"],
  REJECTED: ["PENDING_APPROVAL", "CANCELLED"],
  ISSUED: ["PARTIALLY_PAID", "PAID", "VOID"],
  PARTIALLY_PAID: ["PAID", "ISSUED"],
  PAID: [],
  CANCELLED: [],
  VOID: [],
};

export function isTransitionAllowed(
  from: InvoiceStatus,
  to: InvoiceStatus,
): boolean {
  return INVOICE_TRANSITION_MATRIX[from].includes(to);
}

async function generateNextIssuedInvoiceNumber(
  tx: Prisma.TransactionClient,
  organizationId: string,
): Promise<string> {
  await tx.$executeRaw`
    INSERT INTO "invoice_number_sequences" ("id", "organizationId", "seriesKey", "prefix", "padding", "currentValue", "createdAt", "updatedAt")
    VALUES (gen_random_uuid(), ${organizationId}, ${ISSUED_SERIES_KEY}, ${ISSUED_PREFIX}, ${ISSUED_PADDING}, 0, NOW(), NOW())
    ON CONFLICT ("organizationId", "seriesKey") DO NOTHING
  `;

  const locked = await tx.$queryRaw<
    Array<{ id: string; prefix: string; padding: number; currentValue: number }>
  >`
    SELECT "id", "prefix", "padding", "currentValue"
    FROM "invoice_number_sequences"
    WHERE "organizationId" = ${organizationId} AND "seriesKey" = ${ISSUED_SERIES_KEY}
    FOR UPDATE
  `;

  const row = locked[0];
  if (!row) {
    throw new Error("Failed to acquire issued invoice number sequence lock");
  }

  const nextVal = row.currentValue + 1;
  await tx.invoiceNumberSequence.update({
    where: { id: row.id },
    data: { currentValue: nextVal },
  });

  return `${row.prefix}${String(nextVal).padStart(row.padding, "0")}`;
}

async function lockAndVerifyInvoiceForTransition(
  tx: Prisma.TransactionClient,
  organizationId: string,
  invoiceId: string,
  expectedFromStatus: InvoiceStatus,
  targetStatus: InvoiceStatus,
  expectedVersion?: number,
) {
  const locked = await tx.$queryRaw<
    Array<{
      id: string;
      status: InvoiceStatus;
      version: number;
      invoiceNumber: string | null;
      invoiceReference: string;
      customerId: string;
      issueDate: Date | null;
      dueDate: Date | null;
      subtotal: Prisma.Decimal;
      discountTotal: Prisma.Decimal;
      taxableAmount: Prisma.Decimal;
      taxTotal: Prisma.Decimal;
      totalAmount: Prisma.Decimal;
      customerSnapshot: Prisma.JsonValue;
      deletedAt: Date | null;
    }>
  >`
    SELECT "id", "status", "version", "invoiceNumber", "invoiceReference", "customerId",
           "issueDate", "dueDate", "subtotal", "discountTotal", "taxableAmount",
           "taxTotal", "totalAmount", "customerSnapshot", "deletedAt"
    FROM "invoices"
    WHERE "id" = ${invoiceId}::uuid AND "organizationId" = ${organizationId}
    FOR UPDATE
  `;

  const existing = locked[0];
  if (!existing || existing.deletedAt !== null) {
    throw new TenantResourceNotFoundError("Invoice not found");
  }

  if (
    existing.status !== expectedFromStatus ||
    !isTransitionAllowed(existing.status, targetStatus)
  ) {
    throw new InvoiceServiceError(
      "INVALID_STATUS_TRANSITION",
      `Cannot transition invoice from "${existing.status}" to "${targetStatus}"`,
      409,
    );
  }

  if (expectedVersion !== undefined && existing.version !== expectedVersion) {
    throw new InvoiceServiceError(
      "INVOICE_VERSION_CONFLICT",
      "Invoice was modified by another request. Please refresh and retry.",
      409,
    );
  }

  return existing;
}

async function verifyInvoiceFinancialIntegrity(
  tx: Prisma.TransactionClient,
  organizationId: string,
  invoice: {
    id: string;
    customerId: string;
    issueDate: Date | null;
    dueDate: Date | null;
    subtotal: Prisma.Decimal;
    discountTotal: Prisma.Decimal;
    taxableAmount: Prisma.Decimal;
    taxTotal: Prisma.Decimal;
    totalAmount: Prisma.Decimal;
  },
) {
  const customer = await tx.customer.findFirst({
    where: { id: invoice.customerId, organizationId, deletedAt: null },
    select: { id: true, status: true },
  });
  if (!customer) {
    throw new InvoiceServiceError(
      "INVALID_CUSTOMER",
      "Invoice customer no longer exists",
      422,
    );
  }
  if (customer.status !== "ACTIVE") {
    throw new InvoiceServiceError(
      "CUSTOMER_NOT_ELIGIBLE",
      `Customer status "${customer.status}" is not eligible for invoicing`,
      422,
    );
  }

  if (
    invoice.issueDate &&
    invoice.dueDate &&
    invoice.dueDate.getTime() < invoice.issueDate.getTime()
  ) {
    throw new InvoiceServiceError(
      "INVALID_DATE_RANGE",
      "dueDate cannot be earlier than issueDate",
      422,
    );
  }

  const items = await tx.invoiceItem.findMany({
    where: { organizationId, invoiceId: invoice.id },
    orderBy: { lineNumber: "asc" },
    include: { taxes: true },
  });

  if (items.length === 0) {
    throw new InvoiceServiceError(
      "EMPTY_ITEMS",
      "Invoice must have at least one line item",
      422,
    );
  }

  const invoiceDiscounts = await tx.invoiceDiscount.findMany({
    where: { organizationId, invoiceId: invoice.id, invoiceItemId: null },
    orderBy: { createdAt: "asc" },
  });

  const recalculated = calculateInvoiceDraft(
    items.map((it) => ({
      description: it.description,
      itemType: it.itemType,
      itemCode: it.itemCode ?? undefined,
      quantity: it.quantity.toString(),
      unitOfMeasure: it.unitOfMeasure ?? undefined,
      unitPrice: it.unitPrice.toString(),
      discount:
        it.discountType && it.discountValue
          ? {
              discountName: "Line Discount",
              discountType: it.discountType,
              discountValue: it.discountValue.toString(),
            }
          : undefined,
      taxes: it.taxes.map((t) => ({
        taxName: t.taxName,
        taxCode: t.taxCode ?? undefined,
        taxType: t.taxType,
        taxRate: t.taxRate.toString(),
      })),
    })),
    invoiceDiscounts.map((d) => ({
      discountName: d.discountName,
      discountType: d.discountType,
      discountValue: d.discountValue.toString(),
    })),
  );

  if (
    !recalculated.subtotal.eq(invoice.subtotal) ||
    !recalculated.discountTotal.eq(invoice.discountTotal) ||
    !recalculated.taxableAmount.eq(invoice.taxableAmount) ||
    !recalculated.taxTotal.eq(invoice.taxTotal) ||
    !recalculated.totalAmount.eq(invoice.totalAmount)
  ) {
    throw new InvoiceServiceError(
      "FINANCIAL_INTEGRITY_MISMATCH",
      "Stored invoice totals do not reconcile with line items, discounts, and taxes",
      422,
    );
  }
}

export async function submitInvoice(
  ctx: OrganizationContext,
  invoiceId: string,
  input: LifecycleActionInput = {},
) {
  const scope = createTenantScope(ctx);

  await prisma.$transaction(async (tx) => {
    const existing = await lockAndVerifyInvoiceForTransition(
      tx,
      scope.organizationId,
      invoiceId,
      "DRAFT",
      "PENDING_APPROVAL",
      input.version,
    );

    await verifyInvoiceFinancialIntegrity(tx, scope.organizationId, existing);

    const now = new Date();
    await tx.invoice.update({
      where: {
        id_organizationId: { id: invoiceId, organizationId: scope.organizationId },
      },
      data: {
        status: "PENDING_APPROVAL",
        submittedAt: now,
        submittedById: ctx.userId,
        updatedById: ctx.userId,
        version: { increment: 1 },
      },
    });

    await tx.invoiceApproval.create({
      data: {
        organizationId: scope.organizationId,
        invoiceId,
        action: "SUBMITTED",
        previousStatus: "DRAFT",
        newStatus: "PENDING_APPROVAL",
        actorId: ctx.userId,
        comments: input.comments ?? null,
      },
    });

    await tx.invoiceStatusHistory.create({
      data: {
        organizationId: scope.organizationId,
        invoiceId,
        previousStatus: "DRAFT",
        newStatus: "PENDING_APPROVAL",
        changedById: ctx.userId,
        reason: "Submitted for approval",
        comments: input.comments ?? null,
      },
    });

    await tx.invoiceActivity.create({
      data: {
        organizationId: scope.organizationId,
        invoiceId,
        activityType: "INVOICE_SUBMITTED",
        description: `Invoice ${existing.invoiceReference} submitted for approval`,
        actorId: ctx.userId,
        metadata: {
          previousStatus: "DRAFT",
          newStatus: "PENDING_APPROVAL",
          version: existing.version + 1,
        },
      },
    });
  });

  return getInvoiceById(ctx, invoiceId);
}

export async function approveInvoice(
  ctx: OrganizationContext,
  invoiceId: string,
  input: LifecycleActionInput = {},
) {
  const scope = createTenantScope(ctx);

  await prisma.$transaction(async (tx) => {
    const existing = await lockAndVerifyInvoiceForTransition(
      tx,
      scope.organizationId,
      invoiceId,
      "PENDING_APPROVAL",
      "APPROVED",
      input.version,
    );

    await verifyInvoiceFinancialIntegrity(tx, scope.organizationId, existing);

    const now = new Date();
    await tx.invoice.update({
      where: {
        id_organizationId: { id: invoiceId, organizationId: scope.organizationId },
      },
      data: {
        status: "APPROVED",
        approvedAt: now,
        approvedById: ctx.userId,
        updatedById: ctx.userId,
        version: { increment: 1 },
      },
    });

    await tx.invoiceApproval.create({
      data: {
        organizationId: scope.organizationId,
        invoiceId,
        action: "APPROVED",
        previousStatus: "PENDING_APPROVAL",
        newStatus: "APPROVED",
        actorId: ctx.userId,
        comments: input.comments ?? null,
      },
    });

    await tx.invoiceStatusHistory.create({
      data: {
        organizationId: scope.organizationId,
        invoiceId,
        previousStatus: "PENDING_APPROVAL",
        newStatus: "APPROVED",
        changedById: ctx.userId,
        reason: "Invoice approved",
        comments: input.comments ?? null,
      },
    });

    await tx.invoiceActivity.create({
      data: {
        organizationId: scope.organizationId,
        invoiceId,
        activityType: "INVOICE_APPROVED",
        description: `Invoice ${existing.invoiceReference} approved`,
        actorId: ctx.userId,
        metadata: {
          previousStatus: "PENDING_APPROVAL",
          newStatus: "APPROVED",
          version: existing.version + 1,
        },
      },
    });
  });

  return getInvoiceById(ctx, invoiceId);
}

export async function rejectInvoice(
  ctx: OrganizationContext,
  invoiceId: string,
  input: RejectInvoiceInput,
) {
  const scope = createTenantScope(ctx);

  await prisma.$transaction(async (tx) => {
    const existing = await lockAndVerifyInvoiceForTransition(
      tx,
      scope.organizationId,
      invoiceId,
      "PENDING_APPROVAL",
      "REJECTED",
      input.version,
    );

    const now = new Date();
    await tx.invoice.update({
      where: {
        id_organizationId: { id: invoiceId, organizationId: scope.organizationId },
      },
      data: {
        status: "REJECTED",
        rejectedAt: now,
        rejectedById: ctx.userId,
        rejectionReason: input.reason,
        updatedById: ctx.userId,
        version: { increment: 1 },
      },
    });

    await tx.invoiceApproval.create({
      data: {
        organizationId: scope.organizationId,
        invoiceId,
        action: "REJECTED",
        previousStatus: "PENDING_APPROVAL",
        newStatus: "REJECTED",
        actorId: ctx.userId,
        reason: input.reason,
        comments: input.comments ?? null,
      },
    });

    await tx.invoiceStatusHistory.create({
      data: {
        organizationId: scope.organizationId,
        invoiceId,
        previousStatus: "PENDING_APPROVAL",
        newStatus: "REJECTED",
        changedById: ctx.userId,
        reason: input.reason,
        comments: input.comments ?? null,
      },
    });

    await tx.invoiceActivity.create({
      data: {
        organizationId: scope.organizationId,
        invoiceId,
        activityType: "INVOICE_REJECTED",
        description: `Invoice ${existing.invoiceReference} rejected: ${input.reason}`,
        actorId: ctx.userId,
        metadata: {
          previousStatus: "PENDING_APPROVAL",
          newStatus: "REJECTED",
          reason: input.reason,
          version: existing.version + 1,
        },
      },
    });
  });

  return getInvoiceById(ctx, invoiceId);
}

export async function resubmitInvoice(
  ctx: OrganizationContext,
  invoiceId: string,
  input: LifecycleActionInput = {},
) {
  const scope = createTenantScope(ctx);

  await prisma.$transaction(async (tx) => {
    const existing = await lockAndVerifyInvoiceForTransition(
      tx,
      scope.organizationId,
      invoiceId,
      "REJECTED",
      "PENDING_APPROVAL",
      input.version,
    );

    await verifyInvoiceFinancialIntegrity(tx, scope.organizationId, existing);

    const now = new Date();
    await tx.invoice.update({
      where: {
        id_organizationId: { id: invoiceId, organizationId: scope.organizationId },
      },
      data: {
        status: "PENDING_APPROVAL",
        submittedAt: now,
        submittedById: ctx.userId,
        updatedById: ctx.userId,
        version: { increment: 1 },
      },
    });

    await tx.invoiceApproval.create({
      data: {
        organizationId: scope.organizationId,
        invoiceId,
        action: "SUBMITTED",
        previousStatus: "REJECTED",
        newStatus: "PENDING_APPROVAL",
        actorId: ctx.userId,
        comments: input.comments ?? null,
      },
    });

    await tx.invoiceStatusHistory.create({
      data: {
        organizationId: scope.organizationId,
        invoiceId,
        previousStatus: "REJECTED",
        newStatus: "PENDING_APPROVAL",
        changedById: ctx.userId,
        reason: "Resubmitted for approval",
        comments: input.comments ?? null,
      },
    });

    await tx.invoiceActivity.create({
      data: {
        organizationId: scope.organizationId,
        invoiceId,
        activityType: "INVOICE_SUBMITTED",
        description: `Rejected invoice ${existing.invoiceReference} resubmitted for approval`,
        actorId: ctx.userId,
        metadata: {
          previousStatus: "REJECTED",
          newStatus: "PENDING_APPROVAL",
          version: existing.version + 1,
        },
      },
    });
  });

  return getInvoiceById(ctx, invoiceId);
}

export async function issueInvoice(
  ctx: OrganizationContext,
  invoiceId: string,
  input: LifecycleActionInput = {},
) {
  const scope = createTenantScope(ctx);

  await prisma.$transaction(async (tx) => {
    const existing = await lockAndVerifyInvoiceForTransition(
      tx,
      scope.organizationId,
      invoiceId,
      "APPROVED",
      "ISSUED",
      input.version,
    );

    if (existing.invoiceNumber !== null) {
      throw new InvoiceServiceError(
        "INVOICE_ALREADY_ISSUED",
        "Invoice already has an assigned invoice number",
        409,
      );
    }

    if (!existing.customerSnapshot) {
      throw new InvoiceServiceError(
        "MISSING_CUSTOMER_SNAPSHOT",
        "Customer snapshot is required before issuing an invoice",
        422,
      );
    }

    await verifyInvoiceFinancialIntegrity(tx, scope.organizationId, existing);

    const invoiceNumber = await generateNextIssuedInvoiceNumber(
      tx,
      scope.organizationId,
    );
    const now = new Date();

    await tx.invoice.update({
      where: {
        id_organizationId: { id: invoiceId, organizationId: scope.organizationId },
      },
      data: {
        status: "ISSUED",
        invoiceNumber,
        issueDate: existing.issueDate ?? now,
        issuedAt: now,
        issuedById: ctx.userId,
        updatedById: ctx.userId,
        version: { increment: 1 },
      },
    });

    await tx.invoiceStatusHistory.create({
      data: {
        organizationId: scope.organizationId,
        invoiceId,
        previousStatus: "APPROVED",
        newStatus: "ISSUED",
        changedById: ctx.userId,
        reason: `Issued as ${invoiceNumber}`,
        comments: input.comments ?? null,
      },
    });

    await tx.invoiceActivity.create({
      data: {
        organizationId: scope.organizationId,
        invoiceId,
        activityType: "INVOICE_ISSUED",
        description: `Invoice issued with number ${invoiceNumber}`,
        actorId: ctx.userId,
        metadata: {
          invoiceNumber,
          previousStatus: "APPROVED",
          newStatus: "ISSUED",
          version: existing.version + 1,
        },
      },
    });
  });

  return getInvoiceById(ctx, invoiceId);
}
