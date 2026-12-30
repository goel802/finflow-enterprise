import type { Request, RequestHandler } from "express";
import {
  TenantResourceNotFoundError,
  requireOrganizationContext,
} from "../../infrastructure/database/tenant-scope.js";
import {
  defaultSecurityAuditLogger,
  type SecurityAuditEventType,
} from "../auth/security-audit.service.js";
import {
  createPartnerSchema,
  listPartnersQuerySchema,
  partnerIdParamSchema,
  updatePartnerSchema,
  updatePartnerStatusSchema,
} from "./partners.schemas.js";
import {
  PartnerCodeConflictError,
  PartnerConflictError,
  PartnerValidationError,
  archivePartner,
  createPartner,
  getPartnerById,
  listPartners,
  updatePartner,
  updatePartnerStatus,
} from "./partners.service.js";

function recordPartnerAudit(
  req: Request,
  eventType: SecurityAuditEventType,
  userId: string,
  organizationId: string,
  action: string,
  partnerId: string,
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
    resource: partnerId,
    requestId,
    ipAddress: req.ip ? req.ip.slice(0, 45) : null,
    userAgent: userAgent ? userAgent.slice(0, 512) : null,
    outcome: "success",
  });
}

export const createPartnerController: RequestHandler = async (
  req,
  res,
  next,
) => {
  try {
    const ctx = requireOrganizationContext(req);

    const parsed = createPartnerSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({
        success: false,
        message: "Invalid partner payload",
        errors: parsed.error.flatten().fieldErrors,
      });
      return;
    }

    const partner = await createPartner(ctx, parsed.data);

    recordPartnerAudit(
      req,
      "PARTNER_CREATED",
      ctx.userId,
      ctx.organizationId,
      "partners.create",
      partner.id,
    );

    res.status(201).json({
      success: true,
      message: "Partner created successfully",
      data: partner,
    });
  } catch (error) {
    if (error instanceof PartnerCodeConflictError) {
      res.status(409).json({
        success: false,
        message: error.message,
      });
      return;
    }
    next(error);
  }
};

export const listPartnersController: RequestHandler = async (
  req,
  res,
  next,
) => {
  try {
    const ctx = requireOrganizationContext(req);

    const parsed = listPartnersQuerySchema.safeParse(req.query);
    if (!parsed.success) {
      res.status(400).json({
        success: false,
        message: "Invalid partner query parameters",
        errors: parsed.error.flatten().fieldErrors,
      });
      return;
    }

    const result = await listPartners(ctx, parsed.data);

    res.status(200).json({
      success: true,
      message: "Partners fetched successfully",
      data: result.partners,
      pagination: result.pagination,
    });
  } catch (error) {
    next(error);
  }
};

export const getPartnerDetailsController: RequestHandler = async (
  req,
  res,
  next,
) => {
  try {
    const ctx = requireOrganizationContext(req);

    const parsedParams = partnerIdParamSchema.safeParse(req.params);
    if (!parsedParams.success) {
      res.status(400).json({
        success: false,
        message: "Invalid partner ID",
        errors: parsedParams.error.flatten().fieldErrors,
      });
      return;
    }

    const partner = await getPartnerById(ctx, parsedParams.data.partnerId);

    res.status(200).json({
      success: true,
      message: "Partner fetched successfully",
      data: partner,
    });
  } catch (error) {
    if (error instanceof TenantResourceNotFoundError) {
      res.status(404).json({ success: false, message: error.message });
      return;
    }
    next(error);
  }
};

export const updatePartnerController: RequestHandler = async (
  req,
  res,
  next,
) => {
  try {
    const ctx = requireOrganizationContext(req);

    const parsedParams = partnerIdParamSchema.safeParse(req.params);
    if (!parsedParams.success) {
      res.status(400).json({
        success: false,
        message: "Invalid partner ID",
        errors: parsedParams.error.flatten().fieldErrors,
      });
      return;
    }

    const parsedBody = updatePartnerSchema.safeParse(req.body);
    if (!parsedBody.success) {
      res.status(400).json({
        success: false,
        message: "Invalid partner update payload",
        errors: parsedBody.error.flatten().fieldErrors,
      });
      return;
    }

    const partner = await updatePartner(
      ctx,
      parsedParams.data.partnerId,
      parsedBody.data,
    );

    recordPartnerAudit(
      req,
      "PARTNER_UPDATED",
      ctx.userId,
      ctx.organizationId,
      "partners.update",
      partner.id,
    );

    res.status(200).json({
      success: true,
      message: "Partner updated successfully",
      data: partner,
    });
  } catch (error) {
    if (error instanceof TenantResourceNotFoundError) {
      res.status(404).json({ success: false, message: error.message });
      return;
    }
    if (error instanceof PartnerValidationError) {
      res.status(400).json({ success: false, message: error.message });
      return;
    }
    if (error instanceof PartnerConflictError) {
      res.status(409).json({ success: false, message: error.message });
      return;
    }
    next(error);
  }
};

export const updatePartnerStatusController: RequestHandler = async (
  req,
  res,
  next,
) => {
  try {
    const ctx = requireOrganizationContext(req);

    const parsedParams = partnerIdParamSchema.safeParse(req.params);
    if (!parsedParams.success) {
      res.status(400).json({
        success: false,
        message: "Invalid partner ID",
        errors: parsedParams.error.flatten().fieldErrors,
      });
      return;
    }

    const parsedBody = updatePartnerStatusSchema.safeParse(req.body);
    if (!parsedBody.success) {
      res.status(400).json({
        success: false,
        message: "Invalid partner status payload",
        errors: parsedBody.error.flatten().fieldErrors,
      });
      return;
    }

    const result = await updatePartnerStatus(
      ctx,
      parsedParams.data.partnerId,
      parsedBody.data,
    );

    if (result.changed) {
      recordPartnerAudit(
        req,
        "PARTNER_STATUS_CHANGED",
        ctx.userId,
        ctx.organizationId,
        "partners.update",
        result.partner.id,
      );
    }

    res.status(200).json({
      success: true,
      message: "Partner status updated successfully",
      data: result.partner,
    });
  } catch (error) {
    if (error instanceof TenantResourceNotFoundError) {
      res.status(404).json({ success: false, message: error.message });
      return;
    }
    if (error instanceof PartnerConflictError) {
      res.status(409).json({ success: false, message: error.message });
      return;
    }
    next(error);
  }
};

export const archivePartnerController: RequestHandler = async (
  req,
  res,
  next,
) => {
  try {
    const ctx = requireOrganizationContext(req);

    const parsedParams = partnerIdParamSchema.safeParse(req.params);
    if (!parsedParams.success) {
      res.status(400).json({
        success: false,
        message: "Invalid partner ID",
        errors: parsedParams.error.flatten().fieldErrors,
      });
      return;
    }

    const result = await archivePartner(ctx, parsedParams.data.partnerId);

    if (!result.alreadyArchived) {
      recordPartnerAudit(
        req,
        "PARTNER_ARCHIVED",
        ctx.userId,
        ctx.organizationId,
        "partners.delete",
        result.id,
      );
    }

    res.status(200).json({
      success: true,
      message: "Partner archived successfully",
      data: {
        id: result.id,
        partnerCode: result.partnerCode,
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
