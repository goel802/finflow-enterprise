import type { Request, RequestHandler } from "express";
import { requireOrganizationContext } from "../../infrastructure/database/tenant-scope.js";
import { defaultSecurityAuditLogger } from "../auth/security-audit.service.js";
import { createCustomerSchema } from "./customers.schemas.js";
import {
  CustomerCodeConflictError,
  createCustomer,
} from "./customers.service.js";

function recordCustomerCreatedAudit(
  req: Request,
  userId: string,
  organizationId: string,
  customerId: string,
): void {
  const reqIdHeader = req.get("x-request-id");
  const requestId =
    typeof req.id === "string"
      ? req.id
      : typeof req.id === "number"
        ? String(req.id)
        : reqIdHeader ?? null;
  const userAgent = req.get("user-agent");

  defaultSecurityAuditLogger.record({
    eventType: "CUSTOMER_CREATED",
    userId,
    organizationId,
    action: "customers.create",
    resource: customerId,
    requestId,
    ipAddress: req.ip ? req.ip.slice(0, 45) : null,
    userAgent: userAgent ? userAgent.slice(0, 512) : null,
    outcome: "success",
  });
}

export const createCustomerController: RequestHandler = async (
  req,
  res,
  next,
) => {
  try {
    const ctx = requireOrganizationContext(req);

    const parsed = createCustomerSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({
        success: false,
        message: "Invalid customer payload",
        errors: parsed.error.flatten().fieldErrors,
      });
      return;
    }

    const customer = await createCustomer(ctx, parsed.data);

    recordCustomerCreatedAudit(
      req,
      ctx.userId,
      ctx.organizationId,
      customer.id,
    );

    res.status(201).json({
      success: true,
      message: "Customer created successfully",
      data: customer,
    });
  } catch (error) {
    if (error instanceof CustomerCodeConflictError) {
      res.status(409).json({
        success: false,
        message: error.message,
      });
      return;
    }
    next(error);
  }
};
