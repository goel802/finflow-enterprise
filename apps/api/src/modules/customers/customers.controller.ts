import type { Request, RequestHandler } from "express";
import {
  TenantResourceNotFoundError,
  requireOrganizationContext,
} from "../../infrastructure/database/tenant-scope.js";
import { defaultSecurityAuditLogger } from "../auth/security-audit.service.js";
import {
  createCustomerSchema,
  customerIdParamSchema,
  listCustomersQuerySchema,
} from "./customers.schemas.js";
import {
  CustomerCodeConflictError,
  createCustomer,
  getCustomerById,
  listCustomers,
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

export const listCustomersController: RequestHandler = async (
  req,
  res,
  next,
) => {
  try {
    const ctx = requireOrganizationContext(req);

    const parsed = listCustomersQuerySchema.safeParse(req.query);
    if (!parsed.success) {
      res.status(400).json({
        success: false,
        message: "Invalid customer query parameters",
        errors: parsed.error.flatten().fieldErrors,
      });
      return;
    }

    const result = await listCustomers(ctx, parsed.data);

    res.status(200).json({
      success: true,
      message: "Customers fetched successfully",
      data: result.customers,
      pagination: result.pagination,
    });
  } catch (error) {
    next(error);
  }
};

export const getCustomerDetailsController: RequestHandler = async (
  req,
  res,
  next,
) => {
  try {
    const ctx = requireOrganizationContext(req);

    const parsedParams = customerIdParamSchema.safeParse(req.params);
    if (!parsedParams.success) {
      res.status(400).json({
        success: false,
        message: "Invalid customer ID",
        errors: parsedParams.error.flatten().fieldErrors,
      });
      return;
    }

    const customer = await getCustomerById(ctx, parsedParams.data.customerId);

    res.status(200).json({
      success: true,
      message: "Customer fetched successfully",
      data: customer,
    });
  } catch (error) {
    if (error instanceof TenantResourceNotFoundError) {
      res.status(404).json({
        success: false,
        message: error.message,
      });
      return;
    }
    next(error);
  }
};
