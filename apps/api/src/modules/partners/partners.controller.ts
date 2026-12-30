import type { Request, RequestHandler } from "express";
import {
  TenantResourceNotFoundError,
  requireOrganizationContext,
} from "../../infrastructure/database/tenant-scope.js";
import { defaultSecurityAuditLogger } from "../auth/security-audit.service.js";
import {
  createPartnerSchema,
  listPartnersQuerySchema,
  partnerIdParamSchema,
} from "./partners.schemas.js";
import {
  PartnerCodeConflictError,
  createPartner,
  getPartnerById,
  listPartners,
} from "./partners.service.js";

function recordPartnerCreatedAudit(
  req: Request,
  userId: string,
  organizationId: string,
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
    eventType: "PARTNER_CREATED",
    userId,
    organizationId,
    action: "partners.create",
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

    recordPartnerCreatedAudit(req, ctx.userId, ctx.organizationId, partner.id);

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
