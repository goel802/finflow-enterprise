import type { NextFunction, RequestHandler, Response } from "express";
import {
  TenantResourceNotFoundError,
  requireOrganizationContext,
} from "../../infrastructure/database/tenant-scope.js";
import {
  commissionSummaryQuerySchema,
  listCommissionActivitiesQuerySchema,
  listCommissionHistoryQuerySchema,
  listCommissionsQuerySchema,
} from "./commission-read.schemas.js";
import {
  getCommissionDetails,
  getCommissionSummary,
  listCommissionActivities,
  listCommissionStatusHistory,
  listCommissions,
} from "./commission-read.service.js";
import { commissionIdParamSchema } from "./commission-workflow.schemas.js";

function handleReadError(
  error: unknown,
  res: Response,
  next: NextFunction,
): void {
  if (error instanceof TenantResourceNotFoundError) {
    res.status(404).json({ success: false, message: error.message });
    return;
  }
  next(error);
}

export const listCommissionsController: RequestHandler = async (
  req,
  res,
  next,
) => {
  try {
    const ctx = requireOrganizationContext(req);
    const parsed = listCommissionsQuerySchema.safeParse(req.query);
    if (!parsed.success) {
      res.status(400).json({
        success: false,
        code: "INVALID_FILTER",
        message: "Invalid commission query parameters",
        errors: parsed.error.flatten().fieldErrors,
      });
      return;
    }

    const result = await listCommissions(ctx, parsed.data);
    res.status(200).json({
      success: true,
      message: "Commissions fetched successfully",
      data: result,
    });
  } catch (error) {
    handleReadError(error, res, next);
  }
};

export const getCommissionSummaryController: RequestHandler = async (
  req,
  res,
  next,
) => {
  try {
    const ctx = requireOrganizationContext(req);
    const parsed = commissionSummaryQuerySchema.safeParse(req.query);
    if (!parsed.success) {
      res.status(400).json({
        success: false,
        code: "INVALID_FILTER",
        message: "Invalid commission summary query parameters",
        errors: parsed.error.flatten().fieldErrors,
      });
      return;
    }

    const summary = await getCommissionSummary(ctx, parsed.data);
    res.status(200).json({
      success: true,
      message: "Commission summary fetched successfully",
      data: summary,
    });
  } catch (error) {
    handleReadError(error, res, next);
  }
};

export const getCommissionDetailsController: RequestHandler = async (
  req,
  res,
  next,
) => {
  try {
    const ctx = requireOrganizationContext(req);
    const params = commissionIdParamSchema.safeParse(req.params);
    if (!params.success) {
      res.status(400).json({
        success: false,
        message: "Invalid commission ID",
        errors: params.error.flatten().fieldErrors,
      });
      return;
    }

    const details = await getCommissionDetails(ctx, params.data.commissionId);
    res.status(200).json({
      success: true,
      message: "Commission fetched successfully",
      data: details,
    });
  } catch (error) {
    handleReadError(error, res, next);
  }
};

export const listCommissionStatusHistoryController: RequestHandler = async (
  req,
  res,
  next,
) => {
  try {
    const ctx = requireOrganizationContext(req);
    const params = commissionIdParamSchema.safeParse(req.params);
    if (!params.success) {
      res.status(400).json({
        success: false,
        message: "Invalid commission ID",
        errors: params.error.flatten().fieldErrors,
      });
      return;
    }

    const parsed = listCommissionHistoryQuerySchema.safeParse(req.query);
    if (!parsed.success) {
      res.status(400).json({
        success: false,
        code: "INVALID_FILTER",
        message: "Invalid history query parameters",
        errors: parsed.error.flatten().fieldErrors,
      });
      return;
    }

    const result = await listCommissionStatusHistory(
      ctx,
      params.data.commissionId,
      parsed.data,
    );
    res.status(200).json({
      success: true,
      message: "Commission status history fetched successfully",
      data: result,
    });
  } catch (error) {
    handleReadError(error, res, next);
  }
};

export const listCommissionActivitiesController: RequestHandler = async (
  req,
  res,
  next,
) => {
  try {
    const ctx = requireOrganizationContext(req);
    const params = commissionIdParamSchema.safeParse(req.params);
    if (!params.success) {
      res.status(400).json({
        success: false,
        message: "Invalid commission ID",
        errors: params.error.flatten().fieldErrors,
      });
      return;
    }

    const parsed = listCommissionActivitiesQuerySchema.safeParse(req.query);
    if (!parsed.success) {
      res.status(400).json({
        success: false,
        code: "INVALID_FILTER",
        message: "Invalid activity query parameters",
        errors: parsed.error.flatten().fieldErrors,
      });
      return;
    }

    const result = await listCommissionActivities(
      ctx,
      params.data.commissionId,
      parsed.data,
    );
    res.status(200).json({
      success: true,
      message: "Commission activities fetched successfully",
      data: result,
    });
  } catch (error) {
    handleReadError(error, res, next);
  }
};
