import type { Request, RequestHandler } from "express";
import { requireOrganizationContext } from "../../infrastructure/database/tenant-scope.js";
import { defaultSecurityAuditLogger } from "../auth/security-audit.service.js";
import { createInvoiceSchema } from "./invoices.schemas.js";
import { createDraftInvoice } from "./invoices.service.js";

function recordInvoiceAudit(
  req: Request,
  userId: string,
  organizationId: string,
  invoiceId: string,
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
    eventType: "INVOICE_CREATED",
    userId,
    organizationId,
    action: "invoices.create",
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
