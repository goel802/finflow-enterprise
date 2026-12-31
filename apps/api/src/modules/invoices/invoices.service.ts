import { createHash } from "node:crypto";
import type { OrganizationContext } from "../../common/types/express.js";
import { Prisma } from "../../generated/prisma/client.js";
import { prisma } from "../../infrastructure/database/prisma.js";
import {
  TenantResourceNotFoundError,
  createTenantScope,
} from "../../infrastructure/database/tenant-scope.js";
import { calculateInvoiceDraft } from "./invoice-calculation.service.js";
import { getInvoiceById } from "./invoices-read.service.js";
import type {
  CreateInvoiceInput,
  UpdateInvoiceInput,
  UpdateInvoiceItemsInput,
} from "./invoices.schemas.js";

const IDEMPOTENCY_TTL_MS = 24 * 60 * 60 * 1000;
const DRAFT_REF_SERIES_KEY = "DRAFT_REF";
const DRAFT_REF_PREFIX = "INV-REF-";
const DRAFT_REF_PADDING = 6;

export class InvoiceServiceError extends Error {
  public readonly statusCode: number;
  public readonly code: string;

  constructor(code: string, message: string, statusCode = 400) {
    super(message);
    this.name = "InvoiceServiceError";
    this.code = code;
    this.statusCode = statusCode;
  }
}

function hashInvoiceRequest(input: CreateInvoiceInput): string {
  return createHash("sha256").update(JSON.stringify(input)).digest("hex");
}

function formatSequenceNumber(
  prefix: string,
  padding: number,
  seq: number,
): string {
  return `${prefix}${String(seq).padStart(padding, "0")}`;
}

/**
 * Concurrency-safe, database-backed sequence generator using row-level locking
 * on InvoiceNumberSequence.
 */
async function generateNextDraftReference(
  tx: Prisma.TransactionClient,
  organizationId: string,
): Promise<string> {
  await tx.$executeRaw`
    INSERT INTO "invoice_number_sequences" ("id", "organizationId", "seriesKey", "prefix", "padding", "currentValue", "createdAt", "updatedAt")
    VALUES (gen_random_uuid(), ${organizationId}, ${DRAFT_REF_SERIES_KEY}, ${DRAFT_REF_PREFIX}, ${DRAFT_REF_PADDING}, 0, NOW(), NOW())
    ON CONFLICT ("organizationId", "seriesKey") DO NOTHING
  `;

  const locked = await tx.$queryRaw<
    Array<{ id: string; prefix: string; padding: number; currentValue: number }>
  >`
    SELECT "id", "prefix", "padding", "currentValue"
    FROM "invoice_number_sequences"
    WHERE "organizationId" = ${organizationId} AND "seriesKey" = ${DRAFT_REF_SERIES_KEY}
    FOR UPDATE
  `;

  const seqRow = locked[0];
  if (!seqRow) {
    throw new Error("Failed to acquire invoice reference sequence lock");
  }

  const nextValue = seqRow.currentValue + 1;
  await tx.invoiceNumberSequence.update({
    where: { id: seqRow.id },
    data: { currentValue: nextValue },
  });

  return formatSequenceNumber(seqRow.prefix, seqRow.padding, nextValue);
}

function serializeAddressSnapshot(
  address: {
    id: string;
    addressType: string;
    addressLine1: string;
    addressLine2: string | null;
    city: string;
    state: string | null;
    postalCode: string | null;
    country: string;
  } | null,
): Prisma.InputJsonValue | undefined {
  if (!address) {
    return undefined;
  }
  return {
    addressId: address.id,
    addressType: address.addressType,
    addressLine1: address.addressLine1,
    addressLine2: address.addressLine2,
    city: address.city,
    state: address.state,
    postalCode: address.postalCode,
    country: address.country,
  };
}

function formatInvoiceResponse(invoice: {
  id: string;
  version: number;
  invoiceNumber: string | null;
  invoiceReference: string;
  status: string;
  currency: string;
  issueDate: Date | null;
  dueDate: Date | null;
  supplyDate: Date | null;
  placeOfSupply: string | null;
  subtotal: Prisma.Decimal;
  discountTotal: Prisma.Decimal;
  taxableAmount: Prisma.Decimal;
  taxTotal: Prisma.Decimal;
  totalAmount: Prisma.Decimal;
  amountPaid: Prisma.Decimal;
  balanceDue: Prisma.Decimal;
  notes: string | null;
  termsAndConditions: string | null;
  customerSnapshot: Prisma.JsonValue;
  billingAddressSnapshot: Prisma.JsonValue;
  shippingAddressSnapshot: Prisma.JsonValue;
  createdAt: Date;
  updatedAt: Date;
  customer: {
    id: string;
    customerCode: string;
    customerType: string;
    firstName: string | null;
    lastName: string | null;
    businessName: string | null;
    email: string | null;
    taxId: string | null;
  };
  items: Array<{
    id: string;
    lineNumber: number;
    itemType: string;
    itemCode: string | null;
    description: string;
    quantity: Prisma.Decimal;
    unitOfMeasure: string | null;
    unitPrice: Prisma.Decimal;
    grossAmount: Prisma.Decimal;
    discountType: string | null;
    discountValue: Prisma.Decimal | null;
    discountAmount: Prisma.Decimal;
    taxableAmount: Prisma.Decimal;
    taxRate: Prisma.Decimal;
    taxAmount: Prisma.Decimal;
    lineTotal: Prisma.Decimal;
    taxes: Array<{
      id: string;
      taxName: string;
      taxCode: string | null;
      taxType: string;
      taxRate: Prisma.Decimal;
      taxableAmount: Prisma.Decimal;
      taxAmount: Prisma.Decimal;
    }>;
  }>;
  discounts: Array<{
    id: string;
    invoiceItemId: string | null;
    discountName: string;
    discountType: string;
    discountValue: Prisma.Decimal;
    discountAmount: Prisma.Decimal;
  }>;
}) {
  return {
    id: invoice.id,
    version: invoice.version,
    invoiceNumber: invoice.invoiceNumber,
    invoiceReference: invoice.invoiceReference,
    status: invoice.status,
    currency: invoice.currency,
    issueDate: invoice.issueDate,
    dueDate: invoice.dueDate,
    supplyDate: invoice.supplyDate,
    placeOfSupply: invoice.placeOfSupply,
    subtotal: invoice.subtotal.toFixed(4),
    discountTotal: invoice.discountTotal.toFixed(4),
    taxableAmount: invoice.taxableAmount.toFixed(4),
    taxTotal: invoice.taxTotal.toFixed(4),
    totalAmount: invoice.totalAmount.toFixed(4),
    amountPaid: invoice.amountPaid.toFixed(4),
    balanceDue: invoice.balanceDue.toFixed(4),
    notes: invoice.notes,
    termsAndConditions: invoice.termsAndConditions,
    customer: invoice.customer,
    customerSnapshot: invoice.customerSnapshot,
    billingAddressSnapshot: invoice.billingAddressSnapshot,
    shippingAddressSnapshot: invoice.shippingAddressSnapshot,
    items: invoice.items.map((item) => ({
      id: item.id,
      lineNumber: item.lineNumber,
      itemType: item.itemType,
      itemCode: item.itemCode,
      description: item.description,
      quantity: item.quantity.toFixed(4),
      unitOfMeasure: item.unitOfMeasure,
      unitPrice: item.unitPrice.toFixed(4),
      grossAmount: item.grossAmount.toFixed(4),
      discountType: item.discountType,
      discountValue: item.discountValue ? item.discountValue.toFixed(4) : null,
      discountAmount: item.discountAmount.toFixed(4),
      taxableAmount: item.taxableAmount.toFixed(4),
      taxRate: item.taxRate.toFixed(4),
      taxAmount: item.taxAmount.toFixed(4),
      lineTotal: item.lineTotal.toFixed(4),
      taxes: item.taxes.map((t) => ({
        id: t.id,
        taxName: t.taxName,
        taxCode: t.taxCode,
        taxType: t.taxType,
        taxRate: t.taxRate.toFixed(4),
        taxableAmount: t.taxableAmount.toFixed(4),
        taxAmount: t.taxAmount.toFixed(4),
      })),
    })),
    discounts: invoice.discounts
      .filter((d) => d.invoiceItemId === null)
      .map((d) => ({
        id: d.id,
        discountName: d.discountName,
        discountType: d.discountType,
        discountValue: d.discountValue.toFixed(4),
        discountAmount: d.discountAmount.toFixed(4),
      })),
    createdAt: invoice.createdAt,
    updatedAt: invoice.updatedAt,
  };
}

export async function createDraftInvoice(
  ctx: OrganizationContext,
  input: CreateInvoiceInput,
  idempotencyKey?: string,
) {
  const scope = createTenantScope(ctx);
  const requestHash = idempotencyKey ? hashInvoiceRequest(input) : null;

  // Compute authoritative totals before opening DB writes
  const calculated = calculateInvoiceDraft(input.items, input.discounts);

  const outcome = await prisma.$transaction(async (tx) => {
    if (idempotencyKey && requestHash) {
      await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${`invoice_idem:${scope.organizationId}:${idempotencyKey}`}))`;

      const existingKey = await tx.invoiceIdempotencyKey.findUnique({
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
            throw new InvoiceServiceError(
              "IDEMPOTENCY_KEY_CONFLICT",
              "Idempotency-Key was already used with a different request payload",
              409,
            );
          }
          return {
            invoiceId: existingKey.invoiceId,
            idempotentReplay: true,
          };
        }

        await tx.invoiceIdempotencyKey.delete({
          where: { id: existingKey.id },
        });
      }
    }

    // 1. Validate Customer belongs to organization & is eligible
    const customer = await tx.customer.findFirst({
      where: scope.where({
        id: input.customerId,
        deletedAt: null,
      }),
      include: {
        addresses: true,
        contacts: {
          where: { isPrimary: true },
          take: 1,
        },
      },
    });

    if (!customer) {
      throw new TenantResourceNotFoundError("Customer not found");
    }

    if (customer.status !== "ACTIVE") {
      throw new InvoiceServiceError(
        "CUSTOMER_NOT_ELIGIBLE",
        `Customer status "${customer.status}" is not eligible for invoicing. Customer must be ACTIVE.`,
        422,
      );
    }

    // 2. Resolve & validate billing and shipping addresses
    const billingAddress = input.billingAddressId
      ? customer.addresses.find((a) => a.id === input.billingAddressId)
      : customer.addresses.find(
          (a) => a.addressType === "BILLING" && a.isDefault,
        ) ?? customer.addresses.find((a) => a.addressType === "BILLING");

    if (input.billingAddressId && !billingAddress) {
      throw new InvoiceServiceError(
        "INVALID_BILLING_ADDRESS",
        "Specified billingAddressId does not belong to this customer",
        400,
      );
    }

    const shippingAddress = input.shippingAddressId
      ? customer.addresses.find((a) => a.id === input.shippingAddressId)
      : customer.addresses.find(
          (a) => a.addressType === "SHIPPING" && a.isDefault,
        ) ?? customer.addresses.find((a) => a.addressType === "SHIPPING");

    if (input.shippingAddressId && !shippingAddress) {
      throw new InvoiceServiceError(
        "INVALID_SHIPPING_ADDRESS",
        "Specified shippingAddressId does not belong to this customer",
        400,
      );
    }

    const primaryContact = customer.contacts[0] ?? null;
    const customerDisplayName =
      customer.customerType === "BUSINESS"
        ? customer.businessName ?? ""
        : [customer.firstName, customer.lastName].filter(Boolean).join(" ");

    const customerSnapshot: Prisma.InputJsonValue = {
      customerId: customer.id,
      customerCode: customer.customerCode,
      customerType: customer.customerType,
      displayName: customerDisplayName,
      firstName: customer.firstName,
      lastName: customer.lastName,
      businessName: customer.businessName,
      email: customer.email,
      phone: customer.phone,
      taxId: customer.taxId,
      primaryContact: primaryContact
        ? {
            firstName: primaryContact.firstName,
            lastName: primaryContact.lastName,
            email: primaryContact.email,
            phone: primaryContact.phone,
            designation: primaryContact.designation,
          }
        : null,
    };

    // 3. Generate concurrency-safe internal draft reference (invoiceNumber remains null on DRAFT)
    const invoiceReference = await generateNextDraftReference(
      tx,
      scope.organizationId,
    );

    // 4. Create Invoice
    const invoice = await tx.invoice.create({
      data: {
        organizationId: scope.organizationId,
        customerId: customer.id,
        invoiceReference,
        invoiceNumber: null,
        status: "DRAFT",
        currency: input.currency,
        issueDate: input.issueDate ? new Date(input.issueDate) : null,
        dueDate: input.dueDate ? new Date(input.dueDate) : null,
        supplyDate: input.supplyDate ? new Date(input.supplyDate) : null,
        placeOfSupply: input.placeOfSupply ?? null,
        subtotal: calculated.subtotal,
        discountTotal: calculated.discountTotal,
        taxableAmount: calculated.taxableAmount,
        taxTotal: calculated.taxTotal,
        totalAmount: calculated.totalAmount,
        amountPaid: calculated.amountPaid,
        balanceDue: calculated.balanceDue,
        notes: input.notes ?? null,
        termsAndConditions: input.termsAndConditions ?? null,
        customerSnapshot,
        billingAddressSnapshot: serializeAddressSnapshot(billingAddress ?? null),
        shippingAddressSnapshot: serializeAddressSnapshot(
          shippingAddress ?? null,
        ),
        createdById: ctx.userId,
        updatedById: ctx.userId,
      },
    });

    // 5. Create InvoiceItems, item discounts, and item taxes
    for (const item of calculated.items) {
      const createdItem = await tx.invoiceItem.create({
        data: {
          organizationId: scope.organizationId,
          invoiceId: invoice.id,
          lineNumber: item.lineNumber,
          itemType: item.itemType,
          itemCode: item.itemCode,
          description: item.description,
          quantity: item.quantity,
          unitOfMeasure: item.unitOfMeasure,
          unitPrice: item.unitPrice,
          grossAmount: item.grossAmount,
          discountType: item.discountType,
          discountValue: item.discountValue,
          discountAmount: item.discountAmount,
          taxableAmount: item.taxableAmount,
          taxRate: item.taxRate,
          taxAmount: item.taxAmount,
          lineTotal: item.lineTotal,
          metadata: item.metadata
            ? (item.metadata as Prisma.InputJsonValue)
            : undefined,
        },
      });

      if (item.lineDiscountRecord) {
        await tx.invoiceDiscount.create({
          data: {
            organizationId: scope.organizationId,
            invoiceId: invoice.id,
            invoiceItemId: createdItem.id,
            discountName: item.lineDiscountRecord.discountName,
            discountType: item.lineDiscountRecord.discountType,
            discountValue: item.lineDiscountRecord.discountValue,
            discountAmount: item.lineDiscountRecord.discountAmount,
          },
        });
      }

      if (item.taxes.length > 0) {
        await tx.invoiceTax.createMany({
          data: item.taxes.map((t) => ({
            organizationId: scope.organizationId,
            invoiceId: invoice.id,
            invoiceItemId: createdItem.id,
            taxName: t.taxName,
            taxCode: t.taxCode,
            taxType: t.taxType,
            taxRate: t.taxRate,
            taxableAmount: t.taxableAmount,
            taxAmount: t.taxAmount,
          })),
        });
      }
    }

    // 6. Create invoice-level discounts
    if (calculated.invoiceDiscounts.length > 0) {
      await tx.invoiceDiscount.createMany({
        data: calculated.invoiceDiscounts.map((d) => ({
          organizationId: scope.organizationId,
          invoiceId: invoice.id,
          invoiceItemId: null,
          discountName: d.discountName,
          discountType: d.discountType,
          discountValue: d.discountValue,
          discountAmount: d.discountAmount,
        })),
      });
    }

    // 7. Create initial InvoiceStatusHistory
    await tx.invoiceStatusHistory.create({
      data: {
        organizationId: scope.organizationId,
        invoiceId: invoice.id,
        previousStatus: null,
        newStatus: "DRAFT",
        changedById: ctx.userId,
        reason: "Draft invoice created",
      },
    });

    // 8. Create InvoiceActivity
    await tx.invoiceActivity.create({
      data: {
        organizationId: scope.organizationId,
        invoiceId: invoice.id,
        activityType: "INVOICE_CREATED",
        description: `Draft invoice ${invoiceReference} created`,
        actorId: ctx.userId,
        metadata: {
          invoiceReference,
          currency: input.currency,
          itemCount: calculated.items.length,
          totalAmount: calculated.totalAmount.toFixed(4),
        },
      },
    });

    // 9. Store Idempotency Key
    if (idempotencyKey && requestHash) {
      await tx.invoiceIdempotencyKey.create({
        data: {
          organizationId: scope.organizationId,
          idempotencyKey,
          requestHash,
          invoiceId: invoice.id,
          expiresAt: new Date(Date.now() + IDEMPOTENCY_TTL_MS),
        },
      });
    }

    return {
      invoiceId: invoice.id,
      idempotentReplay: false,
    };
  });

  const fullInvoice = await prisma.invoice.findFirstOrThrow({
    where: {
      id: outcome.invoiceId,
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
          email: true,
          taxId: true,
        },
      },
      items: {
        orderBy: { lineNumber: "asc" },
        include: {
          taxes: true,
        },
      },
      discounts: true,
    },
  });

  return {
    idempotentReplay: outcome.idempotentReplay,
    invoice: formatInvoiceResponse(fullInvoice),
  };
}

async function lockDraftInvoiceForUpdate(
  tx: Prisma.TransactionClient,
  organizationId: string,
  invoiceId: string,
  expectedVersion?: number,
) {
  const lockedRows = await tx.$queryRaw<
    Array<{
      id: string;
      status: string;
      version: number;
      customerId: string;
      issueDate: Date | null;
      dueDate: Date | null;
      deletedAt: Date | null;
    }>
  >`
    SELECT "id", "status", "version", "customerId", "issueDate", "dueDate", "deletedAt"
    FROM "invoices"
    WHERE "id" = ${invoiceId}::uuid AND "organizationId" = ${organizationId}
    FOR UPDATE
  `;

  const existing = lockedRows[0];
  if (!existing || existing.deletedAt !== null) {
    throw new TenantResourceNotFoundError("Invoice not found");
  }

  if (existing.status !== "DRAFT") {
    throw new InvoiceServiceError(
      "INVOICE_NOT_EDITABLE",
      `Cannot modify invoice in status "${existing.status}". Only DRAFT invoices can be modified.`,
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

export async function updateDraftInvoice(
  ctx: OrganizationContext,
  invoiceId: string,
  input: UpdateInvoiceInput,
) {
  const scope = createTenantScope(ctx);

  await prisma.$transaction(async (tx) => {
    const existing = await lockDraftInvoiceForUpdate(
      tx,
      scope.organizationId,
      invoiceId,
      input.version,
    );

    const effectiveIssueDate =
      input.issueDate === undefined
        ? existing.issueDate
        : input.issueDate === null
          ? null
          : new Date(input.issueDate);
    const effectiveDueDate =
      input.dueDate === undefined
        ? existing.dueDate
        : input.dueDate === null
          ? null
          : new Date(input.dueDate);

    if (
      effectiveIssueDate &&
      effectiveDueDate &&
      effectiveDueDate.getTime() < effectiveIssueDate.getTime()
    ) {
      throw new InvoiceServiceError(
        "INVALID_DATE_RANGE",
        "dueDate cannot be earlier than issueDate",
        400,
      );
    }

    const updateData: Prisma.InvoiceUpdateInput = {
      updatedByUser: { connect: { id: ctx.userId } },
      version: { increment: 1 },
    };

    if (input.currency !== undefined) {
      updateData.currency = input.currency;
    }
    if (input.issueDate !== undefined) {
      updateData.issueDate = effectiveIssueDate;
    }
    if (input.dueDate !== undefined) {
      updateData.dueDate = effectiveDueDate;
    }
    if (input.supplyDate !== undefined) {
      updateData.supplyDate = input.supplyDate ? new Date(input.supplyDate) : null;
    }
    if (input.placeOfSupply !== undefined) {
      updateData.placeOfSupply = input.placeOfSupply;
    }
    if (input.notes !== undefined) {
      updateData.notes = input.notes;
    }
    if (input.termsAndConditions !== undefined) {
      updateData.termsAndConditions = input.termsAndConditions;
    }

    const targetCustomerId = input.customerId ?? existing.customerId;
    const customerChanged =
      input.customerId !== undefined && input.customerId !== existing.customerId;
    const addressRequested =
      input.billingAddressId !== undefined ||
      input.shippingAddressId !== undefined;

    if (customerChanged || addressRequested) {
      const customer = await tx.customer.findFirst({
        where: scope.where({
          id: targetCustomerId,
          deletedAt: null,
        }),
        include: {
          addresses: true,
          contacts: {
            where: { isPrimary: true },
            take: 1,
          },
        },
      });

      if (!customer) {
        throw new TenantResourceNotFoundError("Customer not found");
      }

      if (customer.status !== "ACTIVE") {
        throw new InvoiceServiceError(
          "CUSTOMER_NOT_ELIGIBLE",
          `Customer status "${customer.status}" is not eligible for invoicing. Customer must be ACTIVE.`,
          422,
        );
      }

      if (customerChanged) {
        updateData.customer = {
          connect: {
            id_organizationId: {
              id: customer.id,
              organizationId: scope.organizationId,
            },
          },
        };
        const primaryContact = customer.contacts[0] ?? null;
        const displayName =
          customer.customerType === "BUSINESS"
            ? (customer.businessName ?? "")
            : [customer.firstName, customer.lastName].filter(Boolean).join(" ");

        updateData.customerSnapshot = {
          customerId: customer.id,
          customerCode: customer.customerCode,
          customerType: customer.customerType,
          displayName,
          firstName: customer.firstName,
          lastName: customer.lastName,
          businessName: customer.businessName,
          email: customer.email,
          phone: customer.phone,
          taxId: customer.taxId,
          primaryContact: primaryContact
            ? {
                firstName: primaryContact.firstName,
                lastName: primaryContact.lastName,
                email: primaryContact.email,
                phone: primaryContact.phone,
                designation: primaryContact.designation,
              }
            : null,
        };
      }

      if (customerChanged || input.billingAddressId !== undefined) {
        if (input.billingAddressId === null) {
          updateData.billingAddressSnapshot = Prisma.DbNull;
        } else {
          const billingAddr = input.billingAddressId
            ? customer.addresses.find((a) => a.id === input.billingAddressId)
            : (customer.addresses.find(
                (a) => a.addressType === "BILLING" && a.isDefault,
              ) ?? customer.addresses.find((a) => a.addressType === "BILLING"));

          if (input.billingAddressId && !billingAddr) {
            throw new InvoiceServiceError(
              "INVALID_BILLING_ADDRESS",
              "Specified billingAddressId does not belong to this customer",
              400,
            );
          }

          updateData.billingAddressSnapshot = billingAddr
            ? serializeAddressSnapshot(billingAddr)
            : Prisma.DbNull;
        }
      }

      if (customerChanged || input.shippingAddressId !== undefined) {
        if (input.shippingAddressId === null) {
          updateData.shippingAddressSnapshot = Prisma.DbNull;
        } else {
          const shippingAddr = input.shippingAddressId
            ? customer.addresses.find((a) => a.id === input.shippingAddressId)
            : (customer.addresses.find(
                (a) => a.addressType === "SHIPPING" && a.isDefault,
              ) ??
              customer.addresses.find((a) => a.addressType === "SHIPPING"));

          if (input.shippingAddressId && !shippingAddr) {
            throw new InvoiceServiceError(
              "INVALID_SHIPPING_ADDRESS",
              "Specified shippingAddressId does not belong to this customer",
              400,
            );
          }

          updateData.shippingAddressSnapshot = shippingAddr
            ? serializeAddressSnapshot(shippingAddr)
            : Prisma.DbNull;
        }
      }
    }

    await tx.invoice.update({
      where: {
        id_organizationId: {
          id: invoiceId,
          organizationId: scope.organizationId,
        },
      },
      data: updateData,
    });

    const changedFields = Object.keys(input).filter((k) => k !== "version");
    await tx.invoiceActivity.create({
      data: {
        organizationId: scope.organizationId,
        invoiceId,
        activityType: "INVOICE_UPDATED",
        description: `Draft invoice updated (${changedFields.join(", ")})`,
        actorId: ctx.userId,
        metadata: {
          changedFields,
          previousVersion: existing.version,
          newVersion: existing.version + 1,
        },
      },
    });
  });

  return getInvoiceById(ctx, invoiceId);
}

export async function updateDraftInvoiceItems(
  ctx: OrganizationContext,
  invoiceId: string,
  input: UpdateInvoiceItemsInput,
) {
  const scope = createTenantScope(ctx);

  await prisma.$transaction(async (tx) => {
    const existing = await lockDraftInvoiceForUpdate(
      tx,
      scope.organizationId,
      invoiceId,
      input.version,
    );

    const existingInvoiceDiscounts =
      input.discounts === undefined
        ? await tx.invoiceDiscount.findMany({
            where: {
              organizationId: scope.organizationId,
              invoiceId,
              invoiceItemId: null,
            },
            orderBy: { createdAt: "asc" },
          })
        : [];

    const effectiveDiscounts =
      input.discounts !== undefined
        ? input.discounts
        : existingInvoiceDiscounts.map((d) => ({
            discountName: d.discountName,
            discountType: d.discountType,
            discountValue: d.discountValue.toString(),
          }));

    const calculated = calculateInvoiceDraft(input.items, effectiveDiscounts);

    // Replace items, item taxes, and discounts atomically within the transaction
    await tx.invoiceTax.deleteMany({
      where: { organizationId: scope.organizationId, invoiceId },
    });
    await tx.invoiceDiscount.deleteMany({
      where: { organizationId: scope.organizationId, invoiceId },
    });
    await tx.invoiceItem.deleteMany({
      where: { organizationId: scope.organizationId, invoiceId },
    });

    for (const item of calculated.items) {
      const createdItem = await tx.invoiceItem.create({
        data: {
          organizationId: scope.organizationId,
          invoiceId,
          lineNumber: item.lineNumber,
          itemType: item.itemType,
          itemCode: item.itemCode,
          description: item.description,
          quantity: item.quantity,
          unitOfMeasure: item.unitOfMeasure,
          unitPrice: item.unitPrice,
          grossAmount: item.grossAmount,
          discountType: item.discountType,
          discountValue: item.discountValue,
          discountAmount: item.discountAmount,
          taxableAmount: item.taxableAmount,
          taxRate: item.taxRate,
          taxAmount: item.taxAmount,
          lineTotal: item.lineTotal,
          metadata: item.metadata
            ? (item.metadata as Prisma.InputJsonValue)
            : undefined,
        },
      });

      if (item.lineDiscountRecord) {
        await tx.invoiceDiscount.create({
          data: {
            organizationId: scope.organizationId,
            invoiceId,
            invoiceItemId: createdItem.id,
            discountName: item.lineDiscountRecord.discountName,
            discountType: item.lineDiscountRecord.discountType,
            discountValue: item.lineDiscountRecord.discountValue,
            discountAmount: item.lineDiscountRecord.discountAmount,
          },
        });
      }

      if (item.taxes.length > 0) {
        await tx.invoiceTax.createMany({
          data: item.taxes.map((t) => ({
            organizationId: scope.organizationId,
            invoiceId,
            invoiceItemId: createdItem.id,
            taxName: t.taxName,
            taxCode: t.taxCode,
            taxType: t.taxType,
            taxRate: t.taxRate,
            taxableAmount: t.taxableAmount,
            taxAmount: t.taxAmount,
          })),
        });
      }
    }

    if (calculated.invoiceDiscounts.length > 0) {
      await tx.invoiceDiscount.createMany({
        data: calculated.invoiceDiscounts.map((d) => ({
          organizationId: scope.organizationId,
          invoiceId,
          invoiceItemId: null,
          discountName: d.discountName,
          discountType: d.discountType,
          discountValue: d.discountValue,
          discountAmount: d.discountAmount,
        })),
      });
    }

    await tx.invoice.update({
      where: {
        id_organizationId: {
          id: invoiceId,
          organizationId: scope.organizationId,
        },
      },
      data: {
        subtotal: calculated.subtotal,
        discountTotal: calculated.discountTotal,
        taxableAmount: calculated.taxableAmount,
        taxTotal: calculated.taxTotal,
        totalAmount: calculated.totalAmount,
        amountPaid: calculated.amountPaid,
        balanceDue: calculated.balanceDue,
        updatedById: ctx.userId,
        version: { increment: 1 },
      },
    });

    await tx.invoiceActivity.create({
      data: {
        organizationId: scope.organizationId,
        invoiceId,
        activityType: "INVOICE_ITEM_UPDATED",
        description: `Draft invoice items replaced (${calculated.items.length} items)`,
        actorId: ctx.userId,
        metadata: {
          itemCount: calculated.items.length,
          totalAmount: calculated.totalAmount.toFixed(4),
          previousVersion: existing.version,
          newVersion: existing.version + 1,
        },
      },
    });
  });

  return getInvoiceById(ctx, invoiceId);
}

export async function deleteDraftInvoice(
  ctx: OrganizationContext,
  invoiceId: string,
) {
  const scope = createTenantScope(ctx);

  await prisma.$transaction(async (tx) => {
    const existing = await lockDraftInvoiceForUpdate(
      tx,
      scope.organizationId,
      invoiceId,
    );

    const approvalCount = await tx.invoiceApproval.count({
      where: {
        organizationId: scope.organizationId,
        invoiceId,
      },
    });

    if (approvalCount > 0) {
      throw new InvoiceServiceError(
        "INVOICE_HAS_APPROVAL_HISTORY",
        "Cannot delete an invoice that has approval records",
        409,
      );
    }

    const deletedAt = new Date();
    await tx.invoice.update({
      where: {
        id_organizationId: {
          id: invoiceId,
          organizationId: scope.organizationId,
        },
      },
      data: {
        deletedAt,
        updatedById: ctx.userId,
        version: { increment: 1 },
      },
    });

    await tx.invoiceActivity.create({
      data: {
        organizationId: scope.organizationId,
        invoiceId,
        activityType: "INVOICE_DELETED",
        description: "Draft invoice soft-deleted",
        actorId: ctx.userId,
        metadata: {
          deletedAt: deletedAt.toISOString(),
          previousVersion: existing.version,
          newVersion: existing.version + 1,
        },
      },
    });
  });

  return { id: invoiceId, deleted: true };
}
