import type { NextFunction, Request, RequestHandler, Response } from "express";
import {
  TenantResourceNotFoundError,
  requireOrganizationContext,
} from "../../infrastructure/database/tenant-scope.js";
import {
  defaultSecurityAuditLogger,
  type SecurityAuditEventType,
} from "../auth/security-audit.service.js";
import { PayoutBatchError } from "./payout-eligibility.service.js";
import {
  cancelPayoutSchema,
  listPayoutItemsQuerySchema,
  listPayoutsQuerySchema,
  payoutIdParamSchema,
  updatePayoutSchema,
} from "./payouts.schemas.js";
import {
  cancelIndividualPayout,
  getPayoutById,
  listPayoutItems,
  listPayouts,
  updateIndividualPayout,
} from "./payouts.service.js";

function recordIndividualPayoutAudit(
  req: Request,
  eventType: SecurityAuditEventType,
  userId: string,
  organizationId: string,
  action: string,
  payoutId: string,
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
    resource: payoutId,
    requestId,
    ipAddress: req.ip ? req.ip.slice(0, 45) : null,
    userAgent: userAgent ? userAgent.slice(0, 512) : null,
    outcome: "success",
  });
}

function handlePayoutError(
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

export const listPayoutsController: RequestHandler = async (req, res, next) => {
  try {
    const ctx = requireOrganizationContext(req);
    const parsed = listPayoutsQuerySchema.safeParse(req.query);
    if (!parsed.success) {
      res.status(400).json({
        success: false,
        message: "Invalid payouts query parameters",
        errors: parsed.error.flatten().fieldErrors,
      });
      return;
    }

    const result = await listPayouts(ctx, parsed.data);
    res.status(200).json({
      success: true,
      message: "Payouts fetched successfully",
      data: result,
    });
  } catch (error) {
    handlePayoutError(error, res, next);
  }
};

export const getPayoutDetailsController: RequestHandler = async (
  req,
  res,
  next,
) => {
  try {
    const ctx = requireOrganizationContext(req);
    const params = payoutIdParamSchema.safeParse(req.params);
    if (!params.success) {
      res.status(400).json({
        success: false,
        message: "Invalid payout ID",
        errors: params.error.flatten().fieldErrors,
      });
      return;
    }

    const payout = await getPayoutById(ctx, params.data.payoutId);
    res.status(200).json({
      success: true,
      message: "Payout fetched successfully",
      data: payout,
    });
  } catch (error) {
    handlePayoutError(error, res, next);
  }
};

export const listPayoutItemsController: RequestHandler = async (
  req,
  res,
  next,
) => {
  try {
    const ctx = requireOrganizationContext(req);
    const params = payoutIdParamSchema.safeParse(req.params);
    if (!params.success) {
      res.status(400).json({
        success: false,
        message: "Invalid payout ID",
        errors: params.error.flatten().fieldErrors,
      });
      return;
    }

    const parsed = listPayoutItemsQuerySchema.safeParse(req.query);
    if (!parsed.success) {
      res.status(400).json({
        success: false,
        message: "Invalid payout items query parameters",
        errors: parsed.error.flatten().fieldErrors,
      });
      return;
    }

    const result = await listPayoutItems(ctx, params.data.payoutId, parsed.data);
    res.status(200).json({
      success: true,
      message: "Payout items fetched successfully",
      data: result,
    });
  } catch (error) {
    handlePayoutError(error, res, next);
  }
};

export const updateIndividualPayoutController: RequestHandler = async (
  req,
  res,
  next,
) => {
  try {
    const ctx = requireOrganizationContext(req);
    const params = payoutIdParamSchema.safeParse(req.params);
    if (!params.success) {
      res.status(400).json({
        success: false,
        message: "Invalid payout ID",
        errors: params.error.flatten().fieldErrors,
      });
      return;
    }

    const parsed = updatePayoutSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({
        success: false,
        message: "Invalid payout update payload",
        errors: parsed.error.flatten().fieldErrors,
      });
      return;
    }

    const payout = await updateIndividualPayout(
      ctx,
      params.data.payoutId,
      parsed.data,
    );
    recordIndividualPayoutAudit(
      req,
      "PAYOUT_UPDATED",
      ctx.userId,
      ctx.organizationId,
      "payouts.create",
      payout.id,
    );

    res.status(200).json({
      success: true,
      message: "Payout updated successfully",
      data: payout,
    });
  } catch (error) {
    handlePayoutError(error, res, next);
  }
};

export const cancelIndividualPayoutController: RequestHandler = async (
  req,
  res,
  next,
) => {
  try {
    const ctx = requireOrganizationContext(req);
    const params = payoutIdParamSchema.safeParse(req.params);
    if (!params.success) {
      res.status(400).json({
        success: false,
        message: "Invalid payout ID",
        errors: params.error.flatten().fieldErrors,
      });
      return;
    }

    const parsed = cancelPayoutSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({
        success: false,
        message: "Invalid payout cancellation payload",
        errors: parsed.error.flatten().fieldErrors,
      });
      return;
    }

    const payout = await cancelIndividualPayout(
      ctx,
      params.data.payoutId,
      parsed.data,
    );
    recordIndividualPayoutAudit(
      req,
      "PAYOUT_CANCELLED",
      ctx.userId,
      ctx.organizationId,
      "payouts.create",
      payout.id,
    );

    res.status(200).json({
      success: true,
      message: "Payout cancelled successfully",
      data: payout,
    });
  } catch (error) {
    handlePayoutError(error, res, next);
  }
};
