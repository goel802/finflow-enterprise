import type { Request, RequestHandler } from "express";
import { requireOrganizationContext } from "../../infrastructure/database/tenant-scope.js";
import {
  defaultSecurityAuditLogger,
  type SecurityAuditEventType,
} from "../auth/security-audit.service.js";
import {
  createInvoiceSchema,
  invoiceIdParamSchema,
  invoiceSummaryQuerySchema,
  listInvoicesQuerySchema,
  updateInvoiceItemsSchema,
  updateInvoiceSchema,
} from "./invoices.schemas.js";
import {
  createDraftInvoice,
  deleteDraftInvoice,
  updateDraftInvoice,
  updateDraftInvoiceItems,
} from "./invoices.service.js";
import {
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
