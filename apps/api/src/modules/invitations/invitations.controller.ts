import type { Request, RequestHandler } from "express";
import { requireOrganizationContext } from "../../infrastructure/database/tenant-scope.js";
import {
  defaultSecurityAuditLogger,
  type SecurityAuditEventType,
} from "../auth/security-audit.service.js";
import { verifyAccessToken } from "../auth/token.service.js";
import {
  acceptInvitationSchema,
  createInvitationSchema,
  listInvitationsQuerySchema,
} from "./invitations.schemas.js";
import {
  InvitationConflictError,
  InvitationForbiddenError,
  InvitationTokenError,
  InvitationValidationError,
  acceptOrganizationInvitation,
  createOrganizationInvitation,
  listOrganizationInvitations,
  resendOrganizationInvitation,
  revokeOrganizationInvitation,
} from "./invitations.service.js";

function auditInvitationEvent(
  req: Request,
  eventType: SecurityAuditEventType,
  userId: string | null,
  organizationId: string | null,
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
    userAgent: userAgent ? userAgent.slice(0, 255) : null,
    outcome,
  });
}

export const createInvitationController: RequestHandler = async (
  req,
  res,
  next,
) => {
  try {
    const ctx = requireOrganizationContext(req);
    const parsed = createInvitationSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({
        success: false,
        message: "Invalid invitation payload",
        errors: parsed.error.flatten().fieldErrors,
      });
      return;
    }

    const result = await createOrganizationInvitation(ctx, parsed.data);

    auditInvitationEvent(
      req,
      "INVITATION_CREATED",
      ctx.userId,
      ctx.organizationId,
      result.invitation.id,
    );
    if (result.emailDelivered) {
      auditInvitationEvent(
        req,
        "INVITATION_SENT",
        ctx.userId,
        ctx.organizationId,
        result.invitation.id,
      );
    }

    res.status(201).json({
      success: true,
      message: result.emailDelivered
        ? "Invitation created and email sent"
        : "Invitation created (email delivery is not configured in this environment)",
      data: {
        invitation: result.invitation,
        emailDelivered: result.emailDelivered,
      },
    });
  } catch (error) {
    if (error instanceof InvitationValidationError) {
      res.status(400).json({ success: false, message: error.message });
      return;
    }
    if (error instanceof InvitationForbiddenError) {
      res.status(403).json({ success: false, message: error.message });
      return;
    }
    if (error instanceof InvitationConflictError) {
      res.status(409).json({ success: false, message: error.message });
      return;
    }
    next(error);
  }
};

export const listInvitationsController: RequestHandler = async (
  req,
  res,
  next,
) => {
  try {
    const ctx = requireOrganizationContext(req);
    const parsed = listInvitationsQuerySchema.safeParse(req.query);
    if (!parsed.success) {
      res.status(400).json({
        success: false,
        message: "Invalid invitation query parameters",
        errors: parsed.error.flatten().fieldErrors,
      });
      return;
    }

    const result = await listOrganizationInvitations(ctx, parsed.data);
    res.status(200).json({
      success: true,
      data: result,
    });
  } catch (error) {
    next(error);
  }
};

export const resendInvitationController: RequestHandler = async (
  req,
  res,
  next,
) => {
  try {
    const ctx = requireOrganizationContext(req);
    const invitationId =
      typeof req.params.invitationId === "string"
        ? req.params.invitationId.trim()
        : "";
    if (!invitationId) {
      res.status(400).json({ success: false, message: "Invitation ID is required" });
      return;
    }

    const result = await resendOrganizationInvitation(ctx, invitationId);
    auditInvitationEvent(
      req,
      "INVITATION_RESENT",
      ctx.userId,
      ctx.organizationId,
      result.invitation.id,
    );

    res.status(200).json({
      success: true,
      message: result.emailDelivered
        ? "Invitation resent successfully"
        : "Invitation token rotated (email delivery is not configured in this environment)",
      data: {
        invitation: result.invitation,
        emailDelivered: result.emailDelivered,
      },
    });
  } catch (error) {
    if (error instanceof InvitationConflictError) {
      res.status(409).json({ success: false, message: error.message });
      return;
    }
    next(error);
  }
};

export const revokeInvitationController: RequestHandler = async (
  req,
  res,
  next,
) => {
  try {
    const ctx = requireOrganizationContext(req);
    const invitationId =
      typeof req.params.invitationId === "string"
        ? req.params.invitationId.trim()
        : "";
    if (!invitationId) {
      res.status(400).json({ success: false, message: "Invitation ID is required" });
      return;
    }

    await revokeOrganizationInvitation(ctx, invitationId);
    auditInvitationEvent(
      req,
      "INVITATION_REVOKED",
      ctx.userId,
      ctx.organizationId,
      invitationId,
    );

    res.status(200).json({
      success: true,
      message: "Invitation revoked successfully",
    });
  } catch (error) {
    if (error instanceof InvitationConflictError) {
      res.status(409).json({ success: false, message: error.message });
      return;
    }
    next(error);
  }
};

export const acceptInvitationController: RequestHandler = async (
  req,
  res,
  next,
) => {
  try {
    const parsed = acceptInvitationSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({
        success: false,
        message: "Invalid invitation acceptance payload",
        errors: parsed.error.flatten().fieldErrors,
      });
      return;
    }

    let authenticatedUserId: string | null = null;
    const authHeader = req.headers.authorization;
    if (authHeader !== undefined) {
      const match = /^Bearer\s+(\S+)$/.exec(authHeader);
      if (!match) {
        res.status(401).json({
          success: false,
          message: "Invalid Authorization header format",
        });
        return;
      }
      try {
        const claims = await verifyAccessToken(match[1]);
        authenticatedUserId = claims.sub;
      } catch {
        res.status(401).json({
          success: false,
          message: "Invalid or expired access token",
        });
        return;
      }
    }

    const result = await acceptOrganizationInvitation(
      parsed.data,
      authenticatedUserId,
    );

    auditInvitationEvent(
      req,
      "INVITATION_ACCEPTED",
      result.userId,
      result.organizationId,
      result.membershipId,
    );

    res.status(200).json({
      success: true,
      message: "Invitation accepted successfully",
      data: result,
    });
  } catch (error) {
    if (error instanceof InvitationTokenError) {
      res.status(401).json({ success: false, message: error.message });
      return;
    }
    if (error instanceof InvitationValidationError) {
      res.status(400).json({ success: false, message: error.message });
      return;
    }
    if (error instanceof InvitationConflictError) {
      res.status(409).json({ success: false, message: error.message });
      return;
    }
    next(error);
  }
};
