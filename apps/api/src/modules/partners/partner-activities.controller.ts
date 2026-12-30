import type { RequestHandler } from "express";
import {
  TenantResourceNotFoundError,
  requireOrganizationContext,
} from "../../infrastructure/database/tenant-scope.js";
import {
  listPartnerActivitiesQuerySchema,
  partnerActivityIdParamSchema,
  partnerIdParamSchema,
} from "./partners.schemas.js";
import {
  AuditLogStorageNotConfiguredError,
  getPartnerActivityById,
  listPartnerActivities,
  listPartnerAuditLogs,
} from "./partner-activities.service.js";

export const listPartnerActivitiesController: RequestHandler = async (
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

    const parsedQuery = listPartnerActivitiesQuerySchema.safeParse(req.query);
    if (!parsedQuery.success) {
      res.status(400).json({
        success: false,
        message: "Invalid partner activity query parameters",
        errors: parsedQuery.error.flatten().fieldErrors,
      });
      return;
    }

    const result = await listPartnerActivities(
      ctx,
      parsedParams.data.partnerId,
      parsedQuery.data,
    );

    res.status(200).json({
      success: true,
      message: "Partner activities retrieved successfully",
      data: result.activities,
      pagination: result.pagination,
    });
  } catch (error) {
    if (error instanceof TenantResourceNotFoundError) {
      res.status(404).json({ success: false, message: error.message });
      return;
    }
    next(error);
  }
};

export const getPartnerActivityDetailsController: RequestHandler = async (
  req,
  res,
  next,
) => {
  try {
    const ctx = requireOrganizationContext(req);

    const parsedParams = partnerActivityIdParamSchema.safeParse(req.params);
    if (!parsedParams.success) {
      res.status(400).json({
        success: false,
        message: "Invalid partner or activity ID",
        errors: parsedParams.error.flatten().fieldErrors,
      });
      return;
    }

    const activity = await getPartnerActivityById(
      ctx,
      parsedParams.data.partnerId,
      parsedParams.data.activityId,
    );

    res.status(200).json({
      success: true,
      message: "Partner activity retrieved successfully",
      data: activity,
    });
  } catch (error) {
    if (error instanceof TenantResourceNotFoundError) {
      res.status(404).json({ success: false, message: error.message });
      return;
    }
    next(error);
  }
};

export const listPartnerAuditLogsController: RequestHandler = async (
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

    await listPartnerAuditLogs(ctx, parsedParams.data.partnerId);
  } catch (error) {
    if (error instanceof TenantResourceNotFoundError) {
      res.status(404).json({ success: false, message: error.message });
      return;
    }
    if (error instanceof AuditLogStorageNotConfiguredError) {
      res.status(501).json({ success: false, message: error.message });
      return;
    }
    next(error);
  }
};
