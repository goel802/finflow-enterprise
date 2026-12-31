import type { NextFunction, RequestHandler, Response } from "express";
import {
  TenantResourceNotFoundError,
  requireOrganizationContext,
} from "../../infrastructure/database/tenant-scope.js";
import { PayoutBatchError } from "./payout-eligibility.service.js";
import {
  payoutActivitiesQuerySchema,
  payoutHistoryQuerySchema,
  payoutSummaryQuerySchema,
} from "./payout-read.schemas.js";
import {
  getPayoutDashboardSummary,
  getPayoutHistory,
  listPayoutActivities,
} from "./payout-read.service.js";
import { payoutIdParamSchema } from "./payouts.schemas.js";

function handleReadError(
  error: unknown,
  res: Response,
  next: NextFunction,
): void {
  if (error instanceof TenantResourceNotFoundError) {
    res.status(404).json({ success: false, message: error.message });
    return;
  }
  if (error instanceof PayoutBatchError) {
    res.status(error.statusCode).json({
      success: false,
      code: error.code,
      message: error.message,
    });
    return;
  }
  next(error);
}

export const getPayoutHistoryController: RequestHandler = async (
  req,
  res,
  next,
) => {
  try {
    const { organizationId } = requireOrganizationContext(req);
    const paramsParsed = payoutIdParamSchema.safeParse(req.params);
    if (!paramsParsed.success) {
      res.status(400).json({
        success: false,
        message: "Invalid payoutId",
        errors: paramsParsed.error.flatten(),
      });
      return;
    }

    const queryParsed = payoutHistoryQuerySchema.safeParse(req.query);
    if (!queryParsed.success) {
      res.status(400).json({
        success: false,
        message: "Validation failed",
        errors: queryParsed.error.flatten(),
      });
      return;
    }

    const result = await getPayoutHistory(
      organizationId,
      paramsParsed.data.payoutId,
      queryParsed.data,
    );
    res.status(200).json({ success: true, data: result });
  } catch (error) {
    handleReadError(error, res, next);
  }
};

export const listPayoutActivitiesController: RequestHandler = async (
  req,
  res,
  next,
) => {
  try {
    const { organizationId } = requireOrganizationContext(req);
    const paramsParsed = payoutIdParamSchema.safeParse(req.params);
    if (!paramsParsed.success) {
      res.status(400).json({
        success: false,
        message: "Invalid payoutId",
        errors: paramsParsed.error.flatten(),
      });
      return;
    }

    const queryParsed = payoutActivitiesQuerySchema.safeParse(req.query);
    if (!queryParsed.success) {
      res.status(400).json({
        success: false,
        message: "Validation failed",
        errors: queryParsed.error.flatten(),
      });
      return;
    }

    const result = await listPayoutActivities(
      organizationId,
      paramsParsed.data.payoutId,
      queryParsed.data,
    );
    res.status(200).json({ success: true, data: result });
  } catch (error) {
    handleReadError(error, res, next);
  }
};

export const getPayoutDashboardSummaryController: RequestHandler = async (
  req,
  res,
  next,
) => {
  try {
    const { organizationId } = requireOrganizationContext(req);
    const queryParsed = payoutSummaryQuerySchema.safeParse(req.query);
    if (!queryParsed.success) {
      res.status(400).json({
        success: false,
        message: "Validation failed",
        errors: queryParsed.error.flatten(),
      });
      return;
    }

    const result = await getPayoutDashboardSummary(
      organizationId,
      queryParsed.data,
    );
    res.status(200).json({ success: true, data: result });
  } catch (error) {
    handleReadError(error, res, next);
  }
};
