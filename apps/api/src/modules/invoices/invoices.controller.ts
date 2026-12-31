import type { Request, RequestHandler } from "express";
import { requireOrganizationContext } from "../../infrastructure/database/tenant-scope.js";
import {
  defaultSecurityAuditLogger,
  type SecurityAuditEventType,
} from "../auth/security-audit.service.js";
import {
  approvalQueueQuerySchema,
  createInvoiceSchema,
  generateInvoicePdfSchema,
  invoiceDocumentParamSchema,
  invoiceIdParamSchema,
  invoiceSummaryQuerySchema,
  lifecycleVersionSchema,
  listInvoiceDocumentsQuerySchema,
  listInvoicesQuerySchema,
  rejectInvoiceSchema,
  updateInvoiceItemsSchema,
  updateInvoiceSchema,
} from "./invoices.schemas.js";
import {
  downloadInvoiceDocument,
  generateInvoicePdf,
  getInvoiceDocumentMetadata,
  listInvoiceDocuments,
} from "./invoice-document.service.js";
import { getInvoicePaymentHistory } from "../payments/payment-allocation.service.js";
import {
  approveInvoice,
  issueInvoice,
  rejectInvoice,
  resubmitInvoice,
  submitInvoice,
} from "./invoice-lifecycle.service.js";
import {
  createDraftInvoice,
  deleteDraftInvoice,
  updateDraftInvoice,
  updateDraftInvoiceItems,
} from "./invoices.service.js";
import {
  getInvoiceApprovalQueue,
  getInvoiceById,
  getInvoiceSummary,
  listInvoices,
} from "./invoices-read.service.js";

function recordInvoiceAudit(
  req: Request,
  userId: string,
  organizationId: string,
  invoiceId: string,
  eventType: SecurityAuditEventType = "INVOICE_CREATED",
  action = "invoices.create",
): void {
  const reqIdHeader = req.get("x-request-id");
  const requestId =
    typeof req.id === "string"
      ? req.id
      : typeof req.id === "number"
        ? String(req.id)
        : (reqIdHeader ?? null);
  const userAgent = req.get("user-agent");

  defaultSecurityAuditLogger.record({
    eventType,
    userId,
    organizationId,
    action,
    resource: invoiceId,
    requestId,
    ipAddress: req.ip ? req.ip.slice(0, 45) : null,
    userAgent: userAgent ? userAgent.slice(0, 512) : null,
    outcome: "success",
  });
}

export const createInvoiceController: RequestHandler = async (
  req,
  res,
  next,
) => {
  try {
    const ctx = requireOrganizationContext(req);

    const idempotencyKeyRaw = req.get("idempotency-key")?.trim();
    if (idempotencyKeyRaw !== undefined && idempotencyKeyRaw.length > 128) {
      res.status(400).json({
        success: false,
        message: "Idempotency-Key header cannot exceed 128 characters",
      });
      return;
    }

    const parsed = createInvoiceSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({
        success: false,
        message: "Invalid invoice payload",
        errors: parsed.error.flatten().fieldErrors,
      });
      return;
    }

    const result = await createDraftInvoice(
      ctx,
      parsed.data,
      idempotencyKeyRaw && idempotencyKeyRaw.length > 0
        ? idempotencyKeyRaw
        : undefined,
    );

    if (!result.idempotentReplay) {
      recordInvoiceAudit(
        req,
        ctx.userId,
        ctx.organizationId,
        result.invoice.id,
      );
    }

    res.status(result.idempotentReplay ? 200 : 201).json({
      success: true,
      idempotentReplay: result.idempotentReplay,
      data: result.invoice,
    });
  } catch (error) {
    next(error);
  }
};

export const listInvoicesController: RequestHandler = async (
  req,
  res,
  next,
) => {
  try {
    const ctx = requireOrganizationContext(req);
    const parsed = listInvoicesQuerySchema.safeParse(req.query);
    if (!parsed.success) {
      res.status(400).json({
        success: false,
        message: "Invalid invoice query parameters",
        errors: parsed.error.flatten().fieldErrors,
      });
      return;
    }

    const result = await listInvoices(ctx, parsed.data);
    res.status(200).json({
      success: true,
      data: result.items,
      pagination: result.pagination,
    });
  } catch (error) {
    next(error);
  }
};

export const getInvoiceDetailsController: RequestHandler = async (
  req,
  res,
  next,
) => {
  try {
    const ctx = requireOrganizationContext(req);
    const parsed = invoiceIdParamSchema.safeParse(req.params);
    if (!parsed.success) {
      res.status(400).json({
        success: false,
        message: "Invalid invoice ID",
        errors: parsed.error.flatten().fieldErrors,
      });
      return;
    }

    const invoice = await getInvoiceById(ctx, parsed.data.invoiceId);
    res.status(200).json({
      success: true,
      data: invoice,
    });
  } catch (error) {
    next(error);
  }
};

export const getInvoiceSummaryController: RequestHandler = async (
  req,
  res,
  next,
) => {
  try {
    const ctx = requireOrganizationContext(req);
    const parsed = invoiceSummaryQuerySchema.safeParse(req.query);
    if (!parsed.success) {
      res.status(400).json({
        success: false,
        message: "Invalid invoice summary query parameters",
        errors: parsed.error.flatten().fieldErrors,
      });
      return;
    }

    const summary = await getInvoiceSummary(ctx, parsed.data);
    res.status(200).json({
      success: true,
      data: summary,
    });
  } catch (error) {
    next(error);
  }
};

export const updateInvoiceController: RequestHandler = async (
  req,
  res,
  next,
) => {
  try {
    const ctx = requireOrganizationContext(req);
    const paramParsed = invoiceIdParamSchema.safeParse(req.params);
    if (!paramParsed.success) {
      res.status(400).json({
        success: false,
        message: "Invalid invoice ID",
        errors: paramParsed.error.flatten().fieldErrors,
      });
      return;
    }

    const bodyParsed = updateInvoiceSchema.safeParse(req.body);
    if (!bodyParsed.success) {
      res.status(400).json({
        success: false,
        message: "Invalid invoice update payload",
        errors: bodyParsed.error.flatten().fieldErrors,
      });
      return;
    }

    const updated = await updateDraftInvoice(
      ctx,
      paramParsed.data.invoiceId,
      bodyParsed.data,
    );

    recordInvoiceAudit(
      req,
      ctx.userId,
      ctx.organizationId,
      updated.id,
      "INVOICE_UPDATED",
      "invoices.update",
    );

    res.status(200).json({
      success: true,
      data: updated,
    });
  } catch (error) {
    next(error);
  }
};

export const updateInvoiceItemsController: RequestHandler = async (
  req,
  res,
  next,
) => {
  try {
    const ctx = requireOrganizationContext(req);
    const paramParsed = invoiceIdParamSchema.safeParse(req.params);
    if (!paramParsed.success) {
      res.status(400).json({
        success: false,
        message: "Invalid invoice ID",
        errors: paramParsed.error.flatten().fieldErrors,
      });
      return;
    }

    const bodyParsed = updateInvoiceItemsSchema.safeParse(req.body);
    if (!bodyParsed.success) {
      res.status(400).json({
        success: false,
        message: "Invalid invoice items payload",
        errors: bodyParsed.error.flatten().fieldErrors,
      });
      return;
    }

    const updated = await updateDraftInvoiceItems(
      ctx,
      paramParsed.data.invoiceId,
      bodyParsed.data,
    );

    recordInvoiceAudit(
      req,
      ctx.userId,
      ctx.organizationId,
      updated.id,
      "INVOICE_UPDATED",
      "invoices.update",
    );

    res.status(200).json({
      success: true,
      data: updated,
    });
  } catch (error) {
    next(error);
  }
};

export const deleteInvoiceController: RequestHandler = async (
  req,
  res,
  next,
) => {
  try {
    const ctx = requireOrganizationContext(req);
    const paramParsed = invoiceIdParamSchema.safeParse(req.params);
    if (!paramParsed.success) {
      res.status(400).json({
        success: false,
        message: "Invalid invoice ID",
        errors: paramParsed.error.flatten().fieldErrors,
      });
      return;
    }

    const result = await deleteDraftInvoice(ctx, paramParsed.data.invoiceId);

    recordInvoiceAudit(
      req,
      ctx.userId,
      ctx.organizationId,
      result.id,
      "INVOICE_DELETED",
      "invoices.update",
    );

    res.status(200).json({
      success: true,
      data: result,
    });
  } catch (error) {
    next(error);
  }
};

export const getInvoiceApprovalQueueController: RequestHandler = async (
  req,
  res,
  next,
) => {
  try {
    const ctx = requireOrganizationContext(req);
    const parsed = approvalQueueQuerySchema.safeParse(req.query);
    if (!parsed.success) {
      res.status(400).json({
        success: false,
        message: "Invalid approval queue query parameters",
        errors: parsed.error.flatten().fieldErrors,
      });
      return;
    }

    const result = await getInvoiceApprovalQueue(ctx, parsed.data);
    res.status(200).json({
      success: true,
      data: result.items,
      pagination: result.pagination,
    });
  } catch (error) {
    next(error);
  }
};

function createLifecycleActionController(
  actionFn: typeof submitInvoice,
  auditEvent: SecurityAuditEventType,
  auditAction: string,
): RequestHandler {
  return async (req, res, next) => {
    try {
      const ctx = requireOrganizationContext(req);
      const paramParsed = invoiceIdParamSchema.safeParse(req.params);
      if (!paramParsed.success) {
        res.status(400).json({
          success: false,
          message: "Invalid invoice ID",
          errors: paramParsed.error.flatten().fieldErrors,
        });
        return;
      }

      const bodyParsed = lifecycleVersionSchema.safeParse(req.body ?? {});
      if (!bodyParsed.success) {
        res.status(400).json({
          success: false,
          message: "Invalid lifecycle action payload",
          errors: bodyParsed.error.flatten().fieldErrors,
        });
        return;
      }

      const invoice = await actionFn(
        ctx,
        paramParsed.data.invoiceId,
        bodyParsed.data,
      );

      recordInvoiceAudit(
        req,
        ctx.userId,
        ctx.organizationId,
        invoice.id,
        auditEvent,
        auditAction,
      );

      res.status(200).json({
        success: true,
        data: invoice,
      });
    } catch (error) {
      next(error);
    }
  };
}

export const submitInvoiceController: RequestHandler =
  createLifecycleActionController(
    submitInvoice,
    "INVOICE_SUBMITTED",
    "invoices.update",
  );

export const approveInvoiceController: RequestHandler =
  createLifecycleActionController(
    approveInvoice,
    "INVOICE_APPROVED",
    "invoices.issue",
  );

export const resubmitInvoiceController: RequestHandler =
  createLifecycleActionController(
    resubmitInvoice,
    "INVOICE_RESUBMITTED",
    "invoices.update",
  );

export const issueInvoiceController: RequestHandler =
  createLifecycleActionController(
    issueInvoice,
    "INVOICE_ISSUED",
    "invoices.issue",
  );

export const rejectInvoiceController: RequestHandler = async (
  req,
  res,
  next,
) => {
  try {
    const ctx = requireOrganizationContext(req);
    const paramParsed = invoiceIdParamSchema.safeParse(req.params);
    if (!paramParsed.success) {
      res.status(400).json({
        success: false,
        message: "Invalid invoice ID",
        errors: paramParsed.error.flatten().fieldErrors,
      });
      return;
    }

    const bodyParsed = rejectInvoiceSchema.safeParse(req.body);
    if (!bodyParsed.success) {
      res.status(400).json({
        success: false,
        message: "Invalid rejection payload",
        errors: bodyParsed.error.flatten().fieldErrors,
      });
      return;
    }

    const invoice = await rejectInvoice(
      ctx,
      paramParsed.data.invoiceId,
      bodyParsed.data,
    );

    recordInvoiceAudit(
      req,
      ctx.userId,
      ctx.organizationId,
      invoice.id,
      "INVOICE_REJECTED",
      "invoices.issue",
    );

    res.status(200).json({
      success: true,
      data: invoice,
    });
  } catch (error) {
    next(error);
  }
};

export const generateInvoicePdfController: RequestHandler = async (
  req,
  res,
  next,
) => {
  try {
    const ctx = requireOrganizationContext(req);
    const paramParsed = invoiceIdParamSchema.safeParse(req.params);
    if (!paramParsed.success) {
      res.status(400).json({
        success: false,
        message: "Invalid invoice ID",
        errors: paramParsed.error.flatten().fieldErrors,
      });
      return;
    }

    const bodyParsed = generateInvoicePdfSchema.safeParse(req.body ?? {});
    if (!bodyParsed.success) {
      res.status(400).json({
        success: false,
        message: "Invalid PDF generation payload",
        errors: bodyParsed.error.flatten().fieldErrors,
      });
      return;
    }

    const result = await generateInvoicePdf(
      ctx,
      paramParsed.data.invoiceId,
      bodyParsed.data.mode,
    );

    if (!result.reused) {
      recordInvoiceAudit(
        req,
        ctx.userId,
        ctx.organizationId,
        result.document.id,
        "INVOICE_DOCUMENT_GENERATED",
        "invoices.update",
      );
    }

    res.status(result.reused ? 200 : 201).json({
      success: true,
      reused: result.reused,
      data: result.document,
    });
  } catch (error) {
    next(error);
  }
};

export const listInvoiceDocumentsController: RequestHandler = async (
  req,
  res,
  next,
) => {
  try {
    const ctx = requireOrganizationContext(req);
    const paramParsed = invoiceIdParamSchema.safeParse(req.params);
    if (!paramParsed.success) {
      res.status(400).json({
        success: false,
        message: "Invalid invoice ID",
        errors: paramParsed.error.flatten().fieldErrors,
      });
      return;
    }

    const queryParsed = listInvoiceDocumentsQuerySchema.safeParse(req.query);
    if (!queryParsed.success) {
      res.status(400).json({
        success: false,
        message: "Invalid document list query parameters",
        errors: queryParsed.error.flatten().fieldErrors,
      });
      return;
    }

    const result = await listInvoiceDocuments(
      ctx,
      paramParsed.data.invoiceId,
      queryParsed.data.page,
      queryParsed.data.limit,
    );

    res.status(200).json({
      success: true,
      data: result.items,
      pagination: result.pagination,
    });
  } catch (error) {
    next(error);
  }
};

export const getInvoiceDocumentMetadataController: RequestHandler = async (
  req,
  res,
  next,
) => {
  try {
    const ctx = requireOrganizationContext(req);
    const paramParsed = invoiceDocumentParamSchema.safeParse(req.params);
    if (!paramParsed.success) {
      res.status(400).json({
        success: false,
        message: "Invalid invoice or document ID",
        errors: paramParsed.error.flatten().fieldErrors,
      });
      return;
    }

    const doc = await getInvoiceDocumentMetadata(
      ctx,
      paramParsed.data.invoiceId,
      paramParsed.data.documentId,
    );

    res.status(200).json({
      success: true,
      data: doc,
    });
  } catch (error) {
    next(error);
  }
};

export const downloadInvoiceDocumentController: RequestHandler = async (
  req,
  res,
  next,
) => {
  try {
    const ctx = requireOrganizationContext(req);
    const paramParsed = invoiceDocumentParamSchema.safeParse(req.params);
    if (!paramParsed.success) {
      res.status(400).json({
        success: false,
        message: "Invalid invoice or document ID",
        errors: paramParsed.error.flatten().fieldErrors,
      });
      return;
    }

    const file = await downloadInvoiceDocument(
      ctx,
      paramParsed.data.invoiceId,
      paramParsed.data.documentId,
    );

    recordInvoiceAudit(
      req,
      ctx.userId,
      ctx.organizationId,
      paramParsed.data.documentId,
      "INVOICE_DOCUMENT_DOWNLOADED",
      "invoices.read",
    );

    res.setHeader("Content-Type", file.mimeType);
    res.setHeader(
      "Content-Disposition",
      `attachment; filename="${file.fileName}"`,
    );
    res.setHeader("Cache-Control", "private, no-store, max-age=0");
    res.setHeader("X-Content-Type-Options", "nosniff");
    res.setHeader("ETag", `"${file.checksum}"`);
    res.status(200).send(file.buffer);
  } catch (error) {
    next(error);
  }
};

export const getInvoicePaymentsController: RequestHandler = async (
  req,
  res,
  next,
) => {
  try {
    const ctx = requireOrganizationContext(req);
    const paramParsed = invoiceIdParamSchema.safeParse(req.params);
    if (!paramParsed.success) {
      res.status(400).json({
        success: false,
        message: "Invalid invoice ID",
        errors: paramParsed.error.flatten().fieldErrors,
      });
      return;
    }

    const result = await getInvoicePaymentHistory(
      ctx,
      paramParsed.data.invoiceId,
    );

    res.status(200).json({
      success: true,
      data: result,
    });
  } catch (error) {
    next(error);
  }
};
