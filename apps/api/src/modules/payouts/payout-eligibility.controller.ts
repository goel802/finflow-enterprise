import type { NextFunction, RequestHandler, Response } from "express";
import {
  TenantResourceNotFoundError,
  requireOrganizationContext,
} from "../../infrastructure/database/tenant-scope.js";
import {
  eligibilitySelectionSchema,
  eligibleCommissionIdParamSchema,
  listEligibleCommissionsQuerySchema,
} from "./payout-eligibility.schemas.js";
import {
  getEligibleCommissionDetails,
  listEligibleCommissions,
  previewCommissionSelection,
  validateCommissionSelection,
} from "./payout-eligibility.service.js";

function handleEligibilityError(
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

export const listEligibleCommissionsController: RequestHandler = async (
  req,
  res,
  next,
) => {
  try {
    const ctx = requireOrganizationContext(req);
    const parsed = listEligibleCommissionsQuerySchema.safeParse(req.query);
    if (!parsed.success) {
      res.status(400).json({
        success: false,
        message: "Invalid eligible commissions query parameters",
        errors: parsed.error.flatten().fieldErrors,
      });
      return;
    }

    const result = await listEligibleCommissions(ctx, parsed.data);
    res.status(200).json({
      success: true,
      message: "Eligible commissions fetched successfully",
      data: result,
    });
  } catch (error) {
    handleEligibilityError(error, res, next);
  }
};

export const getEligibleCommissionDetailsController: RequestHandler = async (
  req,
  res,
  next,
) => {
  try {
    const ctx = requireOrganizationContext(req);
    const params = eligibleCommissionIdParamSchema.safeParse(req.params);
    if (!params.success) {
      res.status(400).json({
        success: false,
        message: "Invalid commission ID",
        errors: params.error.flatten().fieldErrors,
      });
      return;
    }

    const details = await getEligibleCommissionDetails(
      ctx,
      params.data.commissionId,
    );
    res.status(200).json({
      success: true,
      message: "Commission eligibility details fetched successfully",
      data: details,
    });
  } catch (error) {
    handleEligibilityError(error, res, next);
  }
};

export const validateCommissionSelectionController: RequestHandler = async (
  req,
  res,
  next,
) => {
  try {
    const ctx = requireOrganizationContext(req);
    const parsed = eligibilitySelectionSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({
        success: false,
        message: "Invalid commission selection payload",
        errors: parsed.error.flatten().fieldErrors,
      });
      return;
    }

    const result = await validateCommissionSelection(ctx, parsed.data);
    res.status(200).json({
      success: true,
      message: "Commission selection validated successfully",
      data: result,
    });
  } catch (error) {
    handleEligibilityError(error, res, next);
  }
};

export const previewCommissionSelectionController: RequestHandler = async (
  req,
  res,
  next,
) => {
  try {
    const ctx = requireOrganizationContext(req);
    const parsed = eligibilitySelectionSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({
        success: false,
        message: "Invalid commission preview payload",
        errors: parsed.error.flatten().fieldErrors,
      });
      return;
    }

    const result = await previewCommissionSelection(ctx, parsed.data);
    res.status(200).json({
      success: true,
      message: "Commission payout preview generated successfully",
      data: result,
    });
  } catch (error) {
    handleEligibilityError(error, res, next);
  }
};
