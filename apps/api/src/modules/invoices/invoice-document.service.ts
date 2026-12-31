import { randomUUID } from "node:crypto";
import type { OrganizationContext } from "../../common/types/express.js";
import type { InvoiceDocumentType } from "../../generated/prisma/enums.js";
import { prisma } from "../../infrastructure/database/prisma.js";
import {
  DocumentStorageError,
  computeSha256,
  defaultDocumentStorage,
  type DocumentStorageAdapter,
} from "../../infrastructure/storage/document-storage.js";
import {
  TenantResourceNotFoundError,
  createTenantScope,
} from "../../infrastructure/database/tenant-scope.js";
import {
  renderInvoicePdf,
  type InvoicePdfAddress,
} from "./invoice-pdf-template.service.js";
import { InvoiceServiceError } from "./invoices.service.js";

export type PdfGenerationMode = "PREVIEW" | "OFFICIAL";

function formatSafeDocumentResponse(doc: {
  id: string;
  invoiceId: string;
  documentType: string;
  documentVersion: number;
  invoiceVersion: number;
  fileName: string;
  mimeType: string;
  fileSize: number;
  checksum: string;
  generationStatus: string;
  failureReason: string | null;
  generatedById: string | null;
  generatedAt: Date | null;
  createdAt: Date;
  updatedAt: Date;
}) {
  return {
    id: doc.id,
    invoiceId: doc.invoiceId,
    documentType: doc.documentType,
    documentVersion: doc.documentVersion,
    invoiceVersion: doc.invoiceVersion,
    fileName: doc.fileName,
    mimeType: doc.mimeType,
    fileSize: doc.fileSize,
    checksum: doc.checksum,
    generationStatus: doc.generationStatus,
    failureReason: doc.failureReason,
    generatedById: doc.generatedById,
    generatedAt: doc.generatedAt,
    createdAt: doc.createdAt,
    updatedAt: doc.updatedAt,
  };
}

export async function generateInvoicePdf(
  ctx: OrganizationContext,
  invoiceId: string,
  requestedMode?: PdfGenerationMode,
  storage: DocumentStorageAdapter = defaultDocumentStorage,
) {
  const scope = createTenantScope(ctx);

  const invoice = await prisma.invoice.findFirst({
    where: {
      id: invoiceId,
      organizationId: scope.organizationId,
      deletedAt: null,
    },
    include: {
      organization: { select: { id: true, name: true } },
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
        include: { taxes: true },
      },
      taxes: true,
    },
  });

  if (!invoice) {
    throw new TenantResourceNotFoundError("Invoice not found");
  }

  const effectiveMode: PdfGenerationMode =
    requestedMode ??
    (invoice.status === "ISSUED" ||
    invoice.status === "PARTIALLY_PAID" ||
    invoice.status === "PAID"
      ? "OFFICIAL"
      : "PREVIEW");

  if (effectiveMode === "OFFICIAL") {
    if (
      invoice.status !== "ISSUED" &&
      invoice.status !== "PARTIALLY_PAID" &&
      invoice.status !== "PAID"
    ) {
      throw new InvoiceServiceError(
        "INVALID_DOCUMENT_MODE",
        `OFFICIAL PDF requires an ISSUED invoice (current status: "${invoice.status}")`,
        409,
      );
    }
  } else {
    if (
      invoice.status !== "DRAFT" &&
      invoice.status !== "PENDING_APPROVAL" &&
      invoice.status !== "APPROVED" &&
      invoice.status !== "REJECTED"
    ) {
      throw new InvoiceServiceError(
        "INVALID_DOCUMENT_MODE",
        `PREVIEW PDF is not allowed for invoice in status "${invoice.status}"`,
        409,
      );
    }
  }

  const documentType: InvoiceDocumentType =
    effectiveMode === "OFFICIAL" ? "ISSUED_INVOICE" : "INVOICE_PREVIEW";

  // Prevent duplicate official documents for the same invoice version
  if (effectiveMode === "OFFICIAL") {
    const existingOfficial = await prisma.invoiceDocument.findFirst({
      where: {
        organizationId: scope.organizationId,
        invoiceId: invoice.id,
        documentType: "ISSUED_INVOICE",
        invoiceVersion: invoice.version,
        generationStatus: "READY",
      },
      orderBy: { documentVersion: "desc" },
    });

    if (existingOfficial) {
      return {
        reused: true,
        document: formatSafeDocumentResponse(existingOfficial),
      };
    }
  }

  const latestDoc = await prisma.invoiceDocument.findFirst({
    where: {
      organizationId: scope.organizationId,
      invoiceId: invoice.id,
      documentType,
    },
    orderBy: { documentVersion: "desc" },
    select: { documentVersion: true },
  });
  const nextDocumentVersion = (latestDoc?.documentVersion ?? 0) + 1;
  const generatedAt = new Date();

  const custSnap = (invoice.customerSnapshot ?? {}) as Record<string, unknown>;
  const customerDisplayName =
    typeof custSnap.displayName === "string" && custSnap.displayName.length > 0
      ? custSnap.displayName
      : invoice.customer.customerType === "BUSINESS"
        ? (invoice.customer.businessName ?? "Customer")
        : [invoice.customer.firstName, invoice.customer.lastName]
            .filter(Boolean)
            .join(" ") || "Customer";

  const pdfBuffer = await renderInvoicePdf({
    isPreview: effectiveMode === "PREVIEW",
    documentVersion: nextDocumentVersion,
    generatedAt,
    organizationName: invoice.organization.name,
    invoiceNumber: invoice.invoiceNumber,
    invoiceReference: invoice.invoiceReference,
    status: invoice.status,
    currency: invoice.currency,
    issueDate: invoice.issueDate,
    dueDate: invoice.dueDate,
    supplyDate: invoice.supplyDate,
    placeOfSupply: invoice.placeOfSupply,
    customer: {
      displayName: customerDisplayName,
      customerCode:
        typeof custSnap.customerCode === "string"
          ? custSnap.customerCode
          : invoice.customer.customerCode,
      taxId:
        typeof custSnap.taxId === "string"
          ? custSnap.taxId
          : invoice.customer.taxId,
      email:
        typeof custSnap.email === "string"
          ? custSnap.email
          : invoice.customer.email,
    },
    billingAddress: (invoice.billingAddressSnapshot ??
      null) as InvoicePdfAddress | null,
    shippingAddress: (invoice.shippingAddressSnapshot ??
      null) as InvoicePdfAddress | null,
    items: invoice.items.map((it) => ({
      lineNumber: it.lineNumber,
      description: it.description,
      itemCode: it.itemCode,
      quantity: it.quantity.toFixed(4),
      unitOfMeasure: it.unitOfMeasure,
      unitPrice: it.unitPrice.toFixed(4),
      discountAmount: it.discountAmount.toFixed(4),
      taxAmount: it.taxAmount.toFixed(4),
      lineTotal: it.lineTotal.toFixed(4),
    })),
    taxBreakdown: invoice.taxes.map((t) => ({
      taxName: t.taxName,
      taxCode: t.taxCode,
      taxType: t.taxType,
      taxRate: t.taxRate.toFixed(2),
      taxAmount: t.taxAmount.toFixed(4),
    })),
    subtotal: invoice.subtotal.toFixed(4),
    discountTotal: invoice.discountTotal.toFixed(4),
    taxableAmount: invoice.taxableAmount.toFixed(4),
    taxTotal: invoice.taxTotal.toFixed(4),
    totalAmount: invoice.totalAmount.toFixed(4),
    amountPaid: invoice.amountPaid.toFixed(4),
    balanceDue: invoice.balanceDue.toFixed(4),
    notes: invoice.notes,
    termsAndConditions: invoice.termsAndConditions,
  });

  const safeBase = (invoice.invoiceNumber ?? invoice.invoiceReference).replace(
    /[^a-zA-Z0-9_-]/g,
    "_",
  );
  const fileName =
    effectiveMode === "OFFICIAL"
      ? `${safeBase}-v${nextDocumentVersion}.pdf`
      : `${safeBase}-preview-v${nextDocumentVersion}.pdf`;

  const storageKey = `org-${scope.organizationId}/invoices/${invoice.id}/${documentType.toLowerCase()}-v${nextDocumentVersion}-${randomUUID().slice(0, 8)}.pdf`;

  let stored;
  try {
    stored = await storage.save(storageKey, pdfBuffer, {
      mimeType: "application/pdf",
    });
  } catch (err) {
    const failureReason =
      err instanceof Error ? err.message.slice(0, 500) : "Storage write failed";
    await prisma.invoiceDocument.create({
      data: {
        organizationId: scope.organizationId,
        invoiceId: invoice.id,
        documentType,
        documentVersion: nextDocumentVersion,
        invoiceVersion: invoice.version,
        fileName,
        storageKey,
        mimeType: "application/pdf",
        fileSize: pdfBuffer.length,
        checksum: computeSha256(pdfBuffer),
        generationStatus: "FAILED",
        failureReason,
        generatedById: ctx.userId,
      },
    });
    throw err;
  }

  try {
    const createdDoc = await prisma.$transaction(async (tx) => {
      const doc = await tx.invoiceDocument.create({
        data: {
          organizationId: scope.organizationId,
          invoiceId: invoice.id,
          documentType,
          documentVersion: nextDocumentVersion,
          invoiceVersion: invoice.version,
          fileName,
          storageKey: stored.storageKey,
          mimeType: "application/pdf",
          fileSize: stored.fileSize,
          checksum: stored.checksum,
          generationStatus: "READY",
          generatedById: ctx.userId,
          generatedAt,
          metadata: {
            mode: effectiveMode,
            invoiceStatus: invoice.status,
          },
        },
      });

      await tx.invoiceActivity.create({
        data: {
          organizationId: scope.organizationId,
          invoiceId: invoice.id,
          activityType: "INVOICE_DOCUMENT_GENERATED",
          description: `Generated ${effectiveMode} PDF (${fileName})`,
          actorId: ctx.userId,
          metadata: {
            documentId: doc.id,
            documentType,
            documentVersion: nextDocumentVersion,
            checksum: stored.checksum,
            fileSize: stored.fileSize,
          },
        },
      });

      return doc;
    });

    return {
      reused: false,
      document: formatSafeDocumentResponse(createdDoc),
    };
  } catch (dbErr) {
    // Compensating cleanup: remove orphan file if DB persistence fails
    await storage.delete(stored.storageKey).catch(() => {});
    throw dbErr;
  }
}

export async function listInvoiceDocuments(
  ctx: OrganizationContext,
  invoiceId: string,
  page = 1,
  limit = 20,
) {
  const scope = createTenantScope(ctx);

  const invoice = await prisma.invoice.findFirst({
    where: {
      id: invoiceId,
      organizationId: scope.organizationId,
      deletedAt: null,
    },
    select: { id: true },
  });

  if (!invoice) {
    throw new TenantResourceNotFoundError("Invoice not found");
  }

  const skip = (page - 1) * limit;
  const where = {
    organizationId: scope.organizationId,
    invoiceId,
  };

  const [rows, total] = await Promise.all([
    prisma.invoiceDocument.findMany({
      where,
      skip,
      take: limit,
      orderBy: [{ createdAt: "desc" }, { documentVersion: "desc" }],
    }),
    prisma.invoiceDocument.count({ where }),
  ]);

  return {
    items: rows.map(formatSafeDocumentResponse),
    pagination: {
      page,
      limit,
      total,
      totalPages: total === 0 ? 0 : Math.ceil(total / limit),
    },
  };
}

export async function getInvoiceDocumentMetadata(
  ctx: OrganizationContext,
  invoiceId: string,
  documentId: string,
) {
  const scope = createTenantScope(ctx);

  const doc = await prisma.invoiceDocument.findFirst({
    where: {
      id: documentId,
      invoiceId,
      organizationId: scope.organizationId,
      invoice: { deletedAt: null },
    },
  });

  if (!doc) {
    throw new TenantResourceNotFoundError("Invoice document not found");
  }

  return formatSafeDocumentResponse(doc);
}

export async function downloadInvoiceDocument(
  ctx: OrganizationContext,
  invoiceId: string,
  documentId: string,
  storage: DocumentStorageAdapter = defaultDocumentStorage,
) {
  const scope = createTenantScope(ctx);

  const doc = await prisma.invoiceDocument.findFirst({
    where: {
      id: documentId,
      invoiceId,
      organizationId: scope.organizationId,
      invoice: { deletedAt: null },
    },
  });

  if (!doc) {
    throw new TenantResourceNotFoundError("Invoice document not found");
  }

  if (doc.generationStatus !== "READY") {
    throw new InvoiceServiceError(
      "DOCUMENT_NOT_READY",
      `Document is not ready for download (status: "${doc.generationStatus}")`,
      409,
    );
  }

  const buffer = await storage.get(doc.storageKey);
  const actualChecksum = computeSha256(buffer);

  if (actualChecksum !== doc.checksum || buffer.length !== doc.fileSize) {
    throw new DocumentStorageError(
      "DOCUMENT_INTEGRITY_ERROR",
      "Document checksum or file size verification failed",
      500,
    );
  }

  return {
    buffer,
    fileName: doc.fileName,
    mimeType: doc.mimeType,
    checksum: doc.checksum,
  };
}
