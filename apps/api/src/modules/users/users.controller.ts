import type { Request, RequestHandler } from "express";
import { requireOrganizationContext } from "../../infrastructure/database/tenant-scope.js";
import {
  defaultSecurityAuditLogger,
  type SecurityAuditEventType,
} from "../auth/security-audit.service.js";
import {
  assignUserRolesSchema,
  createUserSchema,
  listUsersQuerySchema,
  updateUserProfileSchema,
  updateUserStatusSchema,
  userIdParamSchema,
  userRoleParamSchema,
} from "./users.schemas.js";
import {
  createOrganizationUser,
  getOrganizationUserById,
  listOrganizationUsers,
  listUserRolesInOrganization,
  replaceUserRolesInOrganization,
  revokeUserRoleInOrganization,
  updateOrganizationUserProfile,
  updateOrganizationUserStatus,
} from "./users.service.js";

function recordUserAudit(
  req: Request,
  userId: string,
  organizationId: string,
  targetUserId: string,
  eventType: SecurityAuditEventType,
  action: string,
  outcome: "success" | "warning" = "success",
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
    resource: targetUserId,
    requestId,
    ipAddress: req.ip ? req.ip.slice(0, 45) : null,
    userAgent: userAgent ? userAgent.slice(0, 512) : null,
    outcome,
  });
}

export const createUserController: RequestHandler = async (req, res, next) => {
  try {
    const ctx = requireOrganizationContext(req);
    const parsed = createUserSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({
        success: false,
        message: "Invalid user payload",
        errors: parsed.error.flatten().fieldErrors,
      });
      return;
    }

    const user = await createOrganizationUser(ctx, parsed.data);
    res.status(201).json({ success: true, data: user });
  } catch (error) {
    next(error);
  }
};

export const listUsersController: RequestHandler = async (req, res, next) => {
  try {
    const ctx = requireOrganizationContext(req);
    const parsed = listUsersQuerySchema.safeParse(req.query);
    if (!parsed.success) {
      res.status(400).json({
        success: false,
        message: "Invalid user query parameters",
        errors: parsed.error.flatten().fieldErrors,
      });
      return;
    }

    const result = await listOrganizationUsers(ctx, parsed.data);
    res.status(200).json({ success: true, data: result });
  } catch (error) {
    next(error);
  }
};

export const getUserDetailsController: RequestHandler = async (
  req,
  res,
  next,
) => {
  try {
    const ctx = requireOrganizationContext(req);
    const parsed = userIdParamSchema.safeParse(req.params);
    if (!parsed.success) {
      res.status(400).json({
        success: false,
        message: "Invalid user ID",
        errors: parsed.error.flatten().fieldErrors,
      });
      return;
    }

    const user = await getOrganizationUserById(ctx, parsed.data.userId);
    res.status(200).json({ success: true, data: user });
  } catch (error) {
    next(error);
  }
};

export const updateUserProfileController: RequestHandler = async (
  req,
  res,
  next,
) => {
  try {
    const ctx = requireOrganizationContext(req);
    const paramParsed = userIdParamSchema.safeParse(req.params);
    if (!paramParsed.success) {
      res.status(400).json({
        success: false,
        message: "Invalid user ID",
        errors: paramParsed.error.flatten().fieldErrors,
      });
      return;
    }

    const bodyParsed = updateUserProfileSchema.safeParse(req.body);
    if (!bodyParsed.success) {
      res.status(400).json({
        success: false,
        message: "Invalid user update payload",
        errors: bodyParsed.error.flatten().fieldErrors,
      });
      return;
    }

    const user = await updateOrganizationUserProfile(
      ctx,
      paramParsed.data.userId,
      bodyParsed.data,
    );
    res.status(200).json({ success: true, data: user });
  } catch (error) {
    next(error);
  }
};

export const updateUserStatusController: RequestHandler = async (
  req,
  res,
  next,
) => {
  try {
    const ctx = requireOrganizationContext(req);
    const paramParsed = userIdParamSchema.safeParse(req.params);
    if (!paramParsed.success) {
      res.status(400).json({
        success: false,
        message: "Invalid user ID",
        errors: paramParsed.error.flatten().fieldErrors,
      });
      return;
    }

    const bodyParsed = updateUserStatusSchema.safeParse(req.body);
    if (!bodyParsed.success) {
      res.status(400).json({
        success: false,
        message: "Invalid user status payload",
        errors: bodyParsed.error.flatten().fieldErrors,
      });
      return;
    }

    const { user, previousStatus } = await updateOrganizationUserStatus(
      ctx,
      paramParsed.data.userId,
      bodyParsed.data,
    );

    if (previousStatus !== bodyParsed.data.status) {
      recordUserAudit(
        req,
        ctx.userId,
        ctx.organizationId,
        user.id,
        bodyParsed.data.status === "SUSPENDED"
          ? "MEMBER_SUSPENDED"
          : "MEMBER_REACTIVATED",
        "users.deactivate",
      );
    }

    res.status(200).json({ success: true, data: user });
  } catch (error) {
    next(error);
  }
};

export const listUserRolesController: RequestHandler = async (
  req,
  res,
  next,
) => {
  try {
    const ctx = requireOrganizationContext(req);
    const parsed = userIdParamSchema.safeParse(req.params);
    if (!parsed.success) {
      res.status(400).json({
        success: false,
        message: "Invalid user ID",
        errors: parsed.error.flatten().fieldErrors,
      });
      return;
    }

    const result = await listUserRolesInOrganization(ctx, parsed.data.userId);
    res.status(200).json({ success: true, data: result });
  } catch (error) {
    next(error);
  }
};

export const assignUserRolesController: RequestHandler = async (
  req,
  res,
  next,
) => {
  try {
    const ctx = requireOrganizationContext(req);
    const paramParsed = userIdParamSchema.safeParse(req.params);
    if (!paramParsed.success) {
      res.status(400).json({
        success: false,
        message: "Invalid user ID",
        errors: paramParsed.error.flatten().fieldErrors,
      });
      return;
    }

    const bodyParsed = assignUserRolesSchema.safeParse(req.body);
    if (!bodyParsed.success) {
      res.status(400).json({
        success: false,
        message: "Invalid role assignment payload",
        errors: bodyParsed.error.flatten().fieldErrors,
      });
      return;
    }

    const result = await replaceUserRolesInOrganization(
      ctx,
      paramParsed.data.userId,
      bodyParsed.data.roleIds,
    );

    recordUserAudit(
      req,
      ctx.userId,
      ctx.organizationId,
      paramParsed.data.userId,
      "MEMBER_ROLE_ASSIGNED",
      "roles.assign",
    );

    res.status(200).json({ success: true, data: result });
  } catch (error) {
    next(error);
  }
};

export const revokeUserRoleController: RequestHandler = async (
  req,
  res,
  next,
) => {
  try {
    const ctx = requireOrganizationContext(req);
    const parsed = userRoleParamSchema.safeParse(req.params);
    if (!parsed.success) {
      res.status(400).json({
        success: false,
        message: "Invalid user or role ID",
        errors: parsed.error.flatten().fieldErrors,
      });
      return;
    }

    const result = await revokeUserRoleInOrganization(
      ctx,
      parsed.data.userId,
      parsed.data.roleId,
    );

    recordUserAudit(
      req,
      ctx.userId,
      ctx.organizationId,
      parsed.data.userId,
      "MEMBER_ROLE_REMOVED",
      "roles.assign",
    );

    res.status(200).json({ success: true, data: result });
  } catch (error) {
    next(error);
  }
};
