import type { Request, RequestHandler } from "express";
import {
  TenantResourceNotFoundError,
  requireOrganizationContext,
} from "../../infrastructure/database/tenant-scope.js";
import { defaultSecurityAuditLogger, type SecurityAuditEventType } from "../auth/security-audit.service.js";
import {
  createCustomerSchema,
  customerIdParamSchema,
  listCustomersQuerySchema,
  updateCustomerSchema,
  updateCustomerStatusSchema,
} from "./customers.schemas.js";
import {
  CustomerCodeConflictError,
  CustomerConflictError,
  CustomerValidationError,
  archiveCustomer,
  createCustomer,
  getCustomerById,
  listCustomers,
  updateCustomer,
  updateCustomerStatus,
} from "./customers.service.js";

function recordCustomerAudit(
  req: Request,
  eventType: SecurityAuditEventType,
  userId: string,
  organizationId: string,
  action: string,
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
    eventType,
    userId,
    organizationId,
    action,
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

    recordCustomerAudit(
      req,
      "CUSTOMER_CREATED",
      ctx.userId,
      ctx.organizationId,
      "customers.create",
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

export const updateCustomerController: RequestHandler = async (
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

    const parsedBody = updateCustomerSchema.safeParse(req.body);
    if (!parsedBody.success) {
      res.status(400).json({
        success: false,
        message: "Invalid customer update payload",
        errors: parsedBody.error.flatten().fieldErrors,
      });
      return;
    }

    const customer = await updateCustomer(
      ctx,
      parsedParams.data.customerId,
      parsedBody.data,
    );

    recordCustomerAudit(
      req,
      "CUSTOMER_UPDATED",
      ctx.userId,
      ctx.organizationId,
      "customers.update",
      customer.id,
    );

    res.status(200).json({
      success: true,
      message: "Customer updated successfully",
      data: customer,
    });
  } catch (error) {
    if (error instanceof TenantResourceNotFoundError) {
      res.status(404).json({ success: false, message: error.message });
      return;
    }
    if (error instanceof CustomerValidationError) {
      res.status(400).json({ success: false, message: error.message });
      return;
    }
    if (error instanceof CustomerConflictError) {
      res.status(409).json({ success: false, message: error.message });
      return;
    }
    next(error);
  }
};

export const updateCustomerStatusController: RequestHandler = async (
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

    const parsedBody = updateCustomerStatusSchema.safeParse(req.body);
    if (!parsedBody.success) {
      res.status(400).json({
        success: false,
        message: "Invalid customer status payload",
        errors: parsedBody.error.flatten().fieldErrors,
      });
      return;
    }

    const result = await updateCustomerStatus(
      ctx,
      parsedParams.data.customerId,
      parsedBody.data,
    );

    if (result.changed) {
      recordCustomerAudit(
        req,
        "CUSTOMER_STATUS_CHANGED",
        ctx.userId,
        ctx.organizationId,
        "customers.update",
        result.customer.id,
      );
    }

    res.status(200).json({
      success: true,
      message: "Customer status updated successfully",
      data: result.customer,
    });
  } catch (error) {
    if (error instanceof TenantResourceNotFoundError) {
      res.status(404).json({ success: false, message: error.message });
      return;
    }
    if (error instanceof CustomerConflictError) {
      res.status(409).json({ success: false, message: error.message });
      return;
    }
    next(error);
  }
};

export const archiveCustomerController: RequestHandler = async (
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

    const result = await archiveCustomer(ctx, parsedParams.data.customerId);

    if (!result.alreadyArchived) {
      recordCustomerAudit(
        req,
        "CUSTOMER_ARCHIVED",
        ctx.userId,
        ctx.organizationId,
        "customers.delete",
        result.id,
      );
    }

    res.status(200).json({
      success: true,
      message: "Customer archived successfully",
      data: {
        id: result.id,
        customerCode: result.customerCode,
        status: result.status,
        deletedAt: result.deletedAt,
      },
    });
  } catch (error) {
    if (error instanceof TenantResourceNotFoundError) {
      res.status(404).json({ success: false, message: error.message });
      return;
    }
    next(error);
  }
};
