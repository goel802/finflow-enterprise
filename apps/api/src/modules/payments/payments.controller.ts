import type { Request, RequestHandler } from "express";
import { requireOrganizationContext } from "../../infrastructure/database/tenant-scope.js";
import { defaultSecurityAuditLogger } from "../auth/security-audit.service.js";
import { createPaymentSchema } from "./payments.schemas.js";
import { createPayment } from "./payments.service.js";

function recordPaymentAudit(
  req: Request,
  userId: string,
  organizationId: string,
  paymentId: string,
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
    eventType: "PAYMENT_CREATED",
    userId,
    organizationId,
    action: "payments.create",
    resource: paymentId,
    requestId,
    ipAddress: req.ip ? req.ip.slice(0, 45) : null,
    userAgent: userAgent ? userAgent.slice(0, 512) : null,
    outcome: "success",
  });
}

export const createPaymentController: RequestHandler = async (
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

    const parsed = createPaymentSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({
        success: false,
        message: "Invalid payment payload",
        errors: parsed.error.flatten().fieldErrors,
      });
      return;
    }

    const result = await createPayment(
      ctx,
      parsed.data,
      idempotencyKeyRaw && idempotencyKeyRaw.length > 0
        ? idempotencyKeyRaw
        : undefined,
    );

    if (!result.idempotentReplay) {
      recordPaymentAudit(
        req,
        ctx.userId,
        ctx.organizationId,
        result.payment.id,
      );
    }

    res.status(result.idempotentReplay ? 200 : 201).json({
      success: true,
      idempotentReplay: result.idempotentReplay,
      data: result.payment,
    });
  } catch (error) {
    next(error);
  }
};
