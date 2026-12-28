import type { Request, RequestHandler } from "express";
import { requireOrganizationContext } from "../../infrastructure/database/tenant-scope.js";
import {
  defaultSecurityAuditLogger,
  type SecurityAuditEventType,
} from "../auth/security-audit.service.js";
import {
  assignMemberRolesSchema,
  createOrganizationSchema,
  listMembersQuerySchema,
  listOrganizationsQuerySchema,
  updateMembershipStatusSchema,
  updateOrganizationSchema,
} from "./organizations.schemas.js";
import {
  OrganizationConflictError,
  OrganizationForbiddenError,
  OrganizationValidationError,
  OwnerProtectionError,
  assignMemberRoles,
  createOrganizationForUser,
  getMemberRoles,
  getOrganizationDetails,
  getOrganizationMemberById,
  listOrganizationMembers,
  listUserOrganizations,
  removeOrganizationMember,
  updateOrganizationMemberStatus,
  updateOrganizationProfile,
} from "./organizations.service.js";

function auditOrgEvent(
  req: Request,
  eventType: SecurityAuditEventType,
  userId: string,
  organizationId: string,
  resource: string,
  outcome: "success" | "warning" = "success",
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
    organizationId,
    resource,
    requestId,
    ipAddress: req.ip ? req.ip.slice(0, 45) : null,
    userAgent: userAgent ? userAgent.slice(0, 512) : null,
    outcome,
  });
}

export const createOrganizationController: RequestHandler = async (
  req,
  res,
  next,
) => {
  try {
    const userId = req.auth?.userId;
    if (!userId) {
      res.status(401).json({ success: false, message: "Authentication required" });
      return;
    }

    const parsed = createOrganizationSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({
        success: false,
        message: "Invalid organization data",
        errors: parsed.error.flatten().fieldErrors,
      });
      return;
    }

    const organization = await createOrganizationForUser(userId, parsed.data);
    auditOrgEvent(
      req,
      "ORGANIZATION_CREATED",
      userId,
      organization.id,
      organization.id,
    );

    res.status(201).json({
      success: true,
      message: "Organization created successfully",
      data: { organization },
    });
  } catch (error) {
    if (error instanceof OrganizationConflictError) {
      res.status(409).json({ success: false, message: error.message });
      return;
    }
    next(error);
  }
};

export const listOrganizationsController: RequestHandler = async (
  req,
  res,
  next,
) => {
  try {
    const userId = req.auth?.userId;
    if (!userId) {
      res.status(401).json({ success: false, message: "Authentication required" });
      return;
    }

    const parsed = listOrganizationsQuerySchema.safeParse(req.query);
    if (!parsed.success) {
      res.status(400).json({
        success: false,
        message: "Invalid query parameters",
        errors: parsed.error.flatten().fieldErrors,
      });
      return;
    }

    const result = await listUserOrganizations(userId, parsed.data);
    res.status(200).json({
      success: true,
      data: result,
    });
  } catch (error) {
    next(error);
  }
};

export const getOrganizationDetailController: RequestHandler = async (
  req,
  res,
  next,
) => {
  try {
    const ctx = requireOrganizationContext(req);
    const organization = await getOrganizationDetails(ctx);
    res.status(200).json({
      success: true,
      data: { organization },
    });
  } catch (error) {
    next(error);
  }
};

export const updateOrganizationController: RequestHandler = async (
  req,
  res,
  next,
) => {
  try {
    const ctx = requireOrganizationContext(req);
    const parsed = updateOrganizationSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({
        success: false,
        message: "Invalid organization update data",
        errors: parsed.error.flatten().fieldErrors,
      });
      return;
    }

    const organization = await updateOrganizationProfile(ctx, parsed.data);
    auditOrgEvent(
      req,
      "ORGANIZATION_UPDATED",
      ctx.userId,
      ctx.organizationId,
      ctx.organizationId,
    );

    res.status(200).json({
      success: true,
      message: "Organization updated successfully",
      data: { organization },
    });
  } catch (error) {
    next(error);
  }
};

export const listMembersController: RequestHandler = async (
  req,
  res,
  next,
) => {
  try {
    const ctx = requireOrganizationContext(req);
    const parsed = listMembersQuerySchema.safeParse(req.query);
    if (!parsed.success) {
      res.status(400).json({
        success: false,
        message: "Invalid query parameters",
        errors: parsed.error.flatten().fieldErrors,
      });
      return;
    }

    const result = await listOrganizationMembers(ctx, parsed.data);
    res.status(200).json({
      success: true,
      data: result,
    });
  } catch (error) {
    next(error);
  }
};

export const getMemberDetailController: RequestHandler = async (
  req,
  res,
  next,
) => {
  try {
    const ctx = requireOrganizationContext(req);
    const membershipId =
      typeof req.params.membershipId === "string"
        ? req.params.membershipId.trim()
        : "";
    if (!membershipId) {
      res.status(400).json({ success: false, message: "Membership ID is required" });
      return;
    }

    const member = await getOrganizationMemberById(ctx, membershipId);
    res.status(200).json({
      success: true,
      data: { member },
    });
  } catch (error) {
    next(error);
  }
};

export const updateMemberStatusController: RequestHandler = async (
  req,
  res,
  next,
) => {
  try {
    const ctx = requireOrganizationContext(req);
    const membershipId =
      typeof req.params.membershipId === "string"
        ? req.params.membershipId.trim()
        : "";
    if (!membershipId) {
      res.status(400).json({ success: false, message: "Membership ID is required" });
      return;
    }

    const parsed = updateMembershipStatusSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({
        success: false,
        message: "Invalid membership status update",
        errors: parsed.error.flatten().fieldErrors,
      });
      return;
    }

    const member = await updateOrganizationMemberStatus(
      ctx,
      membershipId,
      parsed.data,
    );
    auditOrgEvent(
      req,
      parsed.data.status === "SUSPENDED"
        ? "MEMBER_SUSPENDED"
        : "MEMBER_REACTIVATED",
      ctx.userId,
      ctx.organizationId,
      membershipId,
    );

    res.status(200).json({
      success: true,
      message: "Membership status updated successfully",
      data: { member },
    });
  } catch (error) {
    if (error instanceof OwnerProtectionError) {
      const ctx = req.organization;
      if (ctx) {
        auditOrgEvent(
          req,
          "OWNER_PROTECTION_BLOCKED",
          ctx.userId,
          ctx.organizationId,
          String(req.params.membershipId ?? ""),
          "warning",
        );
      }
      res.status(409).json({ success: false, message: error.message });
      return;
    }
    if (error instanceof OrganizationConflictError) {
      res.status(409).json({ success: false, message: error.message });
      return;
    }
    next(error);
  }
};

export const removeMemberController: RequestHandler = async (
  req,
  res,
  next,
) => {
  try {
    const ctx = requireOrganizationContext(req);
    const membershipId =
      typeof req.params.membershipId === "string"
        ? req.params.membershipId.trim()
        : "";
    if (!membershipId) {
      res.status(400).json({ success: false, message: "Membership ID is required" });
      return;
    }

    await removeOrganizationMember(ctx, membershipId);
    auditOrgEvent(
      req,
      "MEMBER_REMOVED",
      ctx.userId,
      ctx.organizationId,
      membershipId,
    );

    res.status(200).json({
      success: true,
      message: "Member removed from organization",
    });
  } catch (error) {
    if (error instanceof OwnerProtectionError) {
      const ctx = req.organization;
      if (ctx) {
        auditOrgEvent(
          req,
          "OWNER_PROTECTION_BLOCKED",
          ctx.userId,
          ctx.organizationId,
          String(req.params.membershipId ?? ""),
          "warning",
        );
      }
      res.status(409).json({ success: false, message: error.message });
      return;
    }
    next(error);
  }
};

export const getMemberRolesController: RequestHandler = async (
  req,
  res,
  next,
) => {
  try {
    const ctx = requireOrganizationContext(req);
    const membershipId =
      typeof req.params.membershipId === "string"
        ? req.params.membershipId.trim()
        : "";
    if (!membershipId) {
      res.status(400).json({ success: false, message: "Membership ID is required" });
      return;
    }

    const result = await getMemberRoles(ctx, membershipId);
    res.status(200).json({
      success: true,
      data: result,
    });
  } catch (error) {
    next(error);
  }
};

export const assignMemberRolesController: RequestHandler = async (
  req,
  res,
  next,
) => {
  try {
    const ctx = requireOrganizationContext(req);
    const membershipId =
      typeof req.params.membershipId === "string"
        ? req.params.membershipId.trim()
        : "";
    if (!membershipId) {
      res.status(400).json({ success: false, message: "Membership ID is required" });
      return;
    }

    const parsed = assignMemberRolesSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({
        success: false,
        message: "Invalid role assignment payload",
        errors: parsed.error.flatten().fieldErrors,
      });
      return;
    }

    const result = await assignMemberRoles(ctx, membershipId, parsed.data);

    if (result.addedRoleIds.length > 0) {
      auditOrgEvent(
        req,
        "MEMBER_ROLE_ASSIGNED",
        ctx.userId,
        ctx.organizationId,
        membershipId,
      );
    }
    if (result.removedRoleIds.length > 0) {
      auditOrgEvent(
        req,
        "MEMBER_ROLE_REMOVED",
        ctx.userId,
        ctx.organizationId,
        membershipId,
      );
    }

    res.status(200).json({
      success: true,
      message: "Membership roles updated successfully",
      data: {
        membershipId: result.membershipId,
        organizationId: result.organizationId,
        roles: result.roles,
      },
    });
  } catch (error) {
    if (error instanceof OrganizationValidationError) {
      res.status(400).json({ success: false, message: error.message });
      return;
    }
    if (error instanceof OrganizationForbiddenError) {
      const ctx = req.organization;
      if (ctx) {
        auditOrgEvent(
          req,
          "OWNER_ROLE_CHANGE_BLOCKED",
          ctx.userId,
          ctx.organizationId,
          String(req.params.membershipId ?? ""),
          "warning",
        );
      }
      res.status(403).json({ success: false, message: error.message });
      return;
    }
    if (error instanceof OwnerProtectionError) {
      const ctx = req.organization;
      if (ctx) {
        auditOrgEvent(
          req,
          "OWNER_ROLE_CHANGE_BLOCKED",
          ctx.userId,
          ctx.organizationId,
          String(req.params.membershipId ?? ""),
          "warning",
        );
      }
      res.status(409).json({ success: false, message: error.message });
      return;
    }
    if (error instanceof OrganizationConflictError) {
      res.status(409).json({ success: false, message: error.message });
      return;
    }
    next(error);
  }
};
