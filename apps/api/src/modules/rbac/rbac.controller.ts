import type { Request, RequestHandler } from "express";
import { requireOrganizationContext } from "../../infrastructure/database/tenant-scope.js";
import {
  defaultSecurityAuditLogger,
  type SecurityAuditEventType,
} from "../auth/security-audit.service.js";
import {
  createRoleSchema,
  listRolesQuerySchema,
  updateRolePermissionsSchema,
  updateRoleSchema,
} from "./rbac.schemas.js";
import {
  RbacConflictError,
  RbacForbiddenError,
  RbacValidationError,
  createOrganizationRole,
  deleteOrganizationRole,
  getOrganizationRoleById,
  listOrganizationRoles,
  listPermissionCatalog,
  replaceRolePermissions,
  updateOrganizationRole,
} from "./rbac.service.js";

function auditRbacEvent(
  req: Request,
  eventType: SecurityAuditEventType,
  userId: string,
) {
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
    requestId,
    ipAddress: req.ip ? req.ip.slice(0, 45) : null,
    userAgent: userAgent ? userAgent.slice(0, 512) : null,
    outcome: "success",
  });
}

function handleRbacKnownError(
  error: unknown,
  res: Parameters<RequestHandler>[1],
): boolean {
  if (
    error instanceof RbacValidationError ||
    error instanceof RbacForbiddenError ||
    error instanceof RbacConflictError
  ) {
    res.status(error.statusCode).json({
      success: false,
      message: error.message,
    });
    return true;
  }
  return false;
}

export const getPermissionsController: RequestHandler = async (
  req,
  res,
  next,
) => {
  try {
    requireOrganizationContext(req);
    const permissions = await listPermissionCatalog();
    res.status(200).json({
      success: true,
      data: { permissions },
    });
  } catch (error) {
    next(error);
  }
};

export const listRolesController: RequestHandler = async (req, res, next) => {
  try {
    const ctx = requireOrganizationContext(req);
    const parsed = listRolesQuerySchema.safeParse(req.query);
    if (!parsed.success) {
      res.status(400).json({
        success: false,
        message: "Invalid query parameters",
        errors: parsed.error.flatten().fieldErrors,
      });
      return;
    }

    const result = await listOrganizationRoles(ctx, parsed.data);
    res.status(200).json({
      success: true,
      data: result,
    });
  } catch (error) {
    next(error);
  }
};

export const createRoleController: RequestHandler = async (req, res, next) => {
  try {
    const ctx = requireOrganizationContext(req);
    const parsed = createRoleSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({
        success: false,
        message: "Invalid role data",
        errors: parsed.error.flatten().fieldErrors,
      });
      return;
    }

    const role = await createOrganizationRole(ctx, parsed.data);
    auditRbacEvent(req, "ROLE_CREATED", ctx.userId);

    res.status(201).json({
      success: true,
      message: "Role created successfully",
      data: { role },
    });
  } catch (error) {
    if (handleRbacKnownError(error, res)) return;
    next(error);
  }
};

export const getRoleDetailController: RequestHandler = async (
  req,
  res,
  next,
) => {
  try {
    const ctx = requireOrganizationContext(req);
    const roleId = typeof req.params.id === "string" ? req.params.id.trim() : "";
    if (!roleId) {
      res.status(400).json({ success: false, message: "Role ID is required" });
      return;
    }

    const role = await getOrganizationRoleById(ctx, roleId);
    res.status(200).json({
      success: true,
      data: { role },
    });
  } catch (error) {
    next(error);
  }
};

export const updateRoleController: RequestHandler = async (req, res, next) => {
  try {
    const ctx = requireOrganizationContext(req);
    const roleId = typeof req.params.id === "string" ? req.params.id.trim() : "";
    if (!roleId) {
      res.status(400).json({ success: false, message: "Role ID is required" });
      return;
    }

    const parsed = updateRoleSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({
        success: false,
        message: "Invalid role update data",
        errors: parsed.error.flatten().fieldErrors,
      });
      return;
    }

    const role = await updateOrganizationRole(ctx, roleId, parsed.data);
    auditRbacEvent(req, "ROLE_UPDATED", ctx.userId);

    res.status(200).json({
      success: true,
      message: "Role updated successfully",
      data: { role },
    });
  } catch (error) {
    if (handleRbacKnownError(error, res)) return;
    next(error);
  }
};

export const deleteRoleController: RequestHandler = async (req, res, next) => {
  try {
    const ctx = requireOrganizationContext(req);
    const roleId = typeof req.params.id === "string" ? req.params.id.trim() : "";
    if (!roleId) {
      res.status(400).json({ success: false, message: "Role ID is required" });
      return;
    }

    await deleteOrganizationRole(ctx, roleId);
    auditRbacEvent(req, "ROLE_DELETED", ctx.userId);

    res.status(200).json({
      success: true,
      message: "Role deleted successfully",
    });
  } catch (error) {
    if (handleRbacKnownError(error, res)) return;
    next(error);
  }
};

export const updateRolePermissionsController: RequestHandler = async (
  req,
  res,
  next,
) => {
  try {
    const ctx = requireOrganizationContext(req);
    const roleId = typeof req.params.id === "string" ? req.params.id.trim() : "";
    if (!roleId) {
      res.status(400).json({ success: false, message: "Role ID is required" });
      return;
    }

    const parsed = updateRolePermissionsSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({
        success: false,
        message: "Invalid permissions payload",
        errors: parsed.error.flatten().fieldErrors,
      });
      return;
    }

    const role = await replaceRolePermissions(ctx, roleId, parsed.data);
    auditRbacEvent(req, "ROLE_PERMISSIONS_UPDATED", ctx.userId);

    res.status(200).json({
      success: true,
      message: "Role permissions updated successfully",
      data: { role },
    });
  } catch (error) {
    if (handleRbacKnownError(error, res)) return;
    next(error);
  }
};
