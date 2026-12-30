import type { NextFunction, Request, RequestHandler, Response } from "express";
import {
  TenantResourceNotFoundError,
  requireOrganizationContext,
} from "../../infrastructure/database/tenant-scope.js";
import {
  defaultSecurityAuditLogger,
  type SecurityAuditEventType,
} from "../auth/security-audit.service.js";
import {
  approveAdjustmentSchema,
  approveCommissionSchema,
  commissionAdjustmentParamsSchema,
  commissionIdParamSchema,
  createCommissionAdjustmentSchema,
  holdCommissionSchema,
  listPendingReviewQuerySchema,
  rejectAdjustmentSchema,
  rejectCommissionSchema,
  releaseHoldCommissionSchema,
  reviewDecisionSchema,
} from "./commission-workflow.schemas.js";
import {
  CommissionWorkflowConflictError,
  CommissionWorkflowValidationError,
  approveCommission,
  approveCommissionAdjustment,
  createCommissionAdjustment,
  getCommissionAdjustmentById,
  getCommissionReviewDetails,
  holdCommission,
  listCommissionAdjustments,
  listPendingReviewCommissions,
  recordCommissionReviewDecision,
  rejectCommission,
  rejectCommissionAdjustment,
  releaseCommissionHold,
} from "./commission-workflow.service.js";

function recordWorkflowAudit(
  req: Request,
  eventType: SecurityAuditEventType,
  userId: string,
  organizationId: string,
  action: string,
  resourceId: string,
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
    resource: resourceId,
    requestId,
    ipAddress: req.ip ? req.ip.slice(0, 45) : null,
    userAgent: userAgent ? userAgent.slice(0, 512) : null,
    outcome: "success",
  });
}

function handleWorkflowError(
  error: unknown,
  res: Response,
  next: NextFunction,
): void {
  if (error instanceof TenantResourceNotFoundError) {
    res.status(404).json({ success: false, message: error.message });
    return;
  }
  if (error instanceof CommissionWorkflowConflictError) {
    res.status(409).json({ success: false, message: error.message });
    return;
  }
  if (error instanceof CommissionWorkflowValidationError) {
    res.status(400).json({ success: false, message: error.message });
    return;
  }
  next(error);
}

export const listPendingReviewCommissionsController: RequestHandler = async (
  req,
  res,
  next,
) => {
  try {
    const ctx = requireOrganizationContext(req);
    const parsed = listPendingReviewQuerySchema.safeParse(req.query);
    if (!parsed.success) {
      res.status(400).json({
        success: false,
        message: "Invalid pending-review query parameters",
        errors: parsed.error.flatten().fieldErrors,
      });
      return;
    }

    const result = await listPendingReviewCommissions(ctx, parsed.data);
    res.status(200).json({
      success: true,
      message: "Pending-review commissions fetched successfully",
      data: result,
    });
  } catch (error) {
    handleWorkflowError(error, res, next);
  }
};

export const getCommissionReviewDetailsController: RequestHandler = async (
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

    const details = await getCommissionReviewDetails(
      ctx,
      params.data.commissionId,
    );
    res.status(200).json({
      success: true,
      message: "Commission review details fetched successfully",
      data: details,
    });
  } catch (error) {
    handleWorkflowError(error, res, next);
  }
};

export const recordCommissionReviewDecisionController: RequestHandler = async (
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

    const parsed = reviewDecisionSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({
        success: false,
        message: "Invalid commission review decision payload",
        errors: parsed.error.flatten().fieldErrors,
      });
      return;
    }

    const updated = await recordCommissionReviewDecision(
      ctx,
      params.data.commissionId,
      parsed.data,
    );
    recordWorkflowAudit(
      req,
      "COMMISSION_REVIEWED",
      ctx.userId,
      ctx.organizationId,
      "commissions.approve",
      updated.id,
    );

    res.status(200).json({
      success: true,
      message: "Commission review decision recorded successfully",
      data: updated,
    });
  } catch (error) {
    handleWorkflowError(error, res, next);
  }
};

export const approveCommissionController: RequestHandler = async (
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

    const parsed = approveCommissionSchema.safeParse(req.body ?? {});
    if (!parsed.success) {
      res.status(400).json({
        success: false,
        message: "Invalid commission approval payload",
        errors: parsed.error.flatten().fieldErrors,
      });
      return;
    }

    const updated = await approveCommission(
      ctx,
      params.data.commissionId,
      parsed.data,
    );
    recordWorkflowAudit(
      req,
      "COMMISSION_APPROVED",
      ctx.userId,
      ctx.organizationId,
      "commissions.approve",
      updated.id,
    );

    res.status(200).json({
      success: true,
      message: "Commission approved successfully",
      data: updated,
    });
  } catch (error) {
    handleWorkflowError(error, res, next);
  }
};

export const rejectCommissionController: RequestHandler = async (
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

    const parsed = rejectCommissionSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({
        success: false,
        message: "Invalid commission rejection payload",
        errors: parsed.error.flatten().fieldErrors,
      });
      return;
    }

    const updated = await rejectCommission(
      ctx,
      params.data.commissionId,
      parsed.data,
    );
    recordWorkflowAudit(
      req,
      "COMMISSION_REJECTED",
      ctx.userId,
      ctx.organizationId,
      "commissions.approve",
      updated.id,
    );

    res.status(200).json({
      success: true,
      message: "Commission rejected successfully",
      data: updated,
    });
  } catch (error) {
    handleWorkflowError(error, res, next);
  }
};

export const holdCommissionController: RequestHandler = async (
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

    const parsed = holdCommissionSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({
        success: false,
        message: "Invalid commission hold payload",
        errors: parsed.error.flatten().fieldErrors,
      });
      return;
    }

    const updated = await holdCommission(
      ctx,
      params.data.commissionId,
      parsed.data,
    );
    recordWorkflowAudit(
      req,
      "COMMISSION_HELD",
      ctx.userId,
      ctx.organizationId,
      "commissions.update",
      updated.id,
    );

    res.status(200).json({
      success: true,
      message: "Commission placed on hold successfully",
      data: updated,
    });
  } catch (error) {
    handleWorkflowError(error, res, next);
  }
};

export const releaseHoldCommissionController: RequestHandler = async (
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

    const parsed = releaseHoldCommissionSchema.safeParse(req.body ?? {});
    if (!parsed.success) {
      res.status(400).json({
        success: false,
        message: "Invalid commission hold-release payload",
        errors: parsed.error.flatten().fieldErrors,
      });
      return;
    }

    const updated = await releaseCommissionHold(
      ctx,
      params.data.commissionId,
      parsed.data,
    );
    recordWorkflowAudit(
      req,
      "COMMISSION_HOLD_RELEASED",
      ctx.userId,
      ctx.organizationId,
      "commissions.update",
      updated.id,
    );

    res.status(200).json({
      success: true,
      message: "Commission hold released successfully",
      data: updated,
    });
  } catch (error) {
    handleWorkflowError(error, res, next);
  }
};

export const createCommissionAdjustmentController: RequestHandler = async (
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

    const parsed = createCommissionAdjustmentSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({
        success: false,
        message: "Invalid commission adjustment payload",
        errors: parsed.error.flatten().fieldErrors,
      });
      return;
    }

    const adjustment = await createCommissionAdjustment(
      ctx,
      params.data.commissionId,
      parsed.data,
    );
    recordWorkflowAudit(
      req,
      "COMMISSION_ADJUSTMENT_REQUESTED",
      ctx.userId,
      ctx.organizationId,
      "commissions.update",
      adjustment.id,
    );

    res.status(201).json({
      success: true,
      message: "Commission adjustment requested successfully",
      data: adjustment,
    });
  } catch (error) {
    handleWorkflowError(error, res, next);
  }
};

export const listCommissionAdjustmentsController: RequestHandler = async (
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

    const result = await listCommissionAdjustments(
      ctx,
      params.data.commissionId,
    );
    res.status(200).json({
      success: true,
      message: "Commission adjustments fetched successfully",
      data: result,
    });
  } catch (error) {
    handleWorkflowError(error, res, next);
  }
};

export const getCommissionAdjustmentDetailsController: RequestHandler = async (
  req,
  res,
  next,
) => {
  try {
    const ctx = requireOrganizationContext(req);
    const params = commissionAdjustmentParamsSchema.safeParse(req.params);
    if (!params.success) {
      res.status(400).json({
        success: false,
        message: "Invalid commission or adjustment ID",
        errors: params.error.flatten().fieldErrors,
      });
      return;
    }

    const adjustment = await getCommissionAdjustmentById(
      ctx,
      params.data.commissionId,
      params.data.adjustmentId,
    );
    res.status(200).json({
      success: true,
      message: "Commission adjustment fetched successfully",
      data: adjustment,
    });
  } catch (error) {
    handleWorkflowError(error, res, next);
  }
};

export const approveCommissionAdjustmentController: RequestHandler = async (
  req,
  res,
  next,
) => {
  try {
    const ctx = requireOrganizationContext(req);
    const params = commissionAdjustmentParamsSchema.safeParse(req.params);
    if (!params.success) {
      res.status(400).json({
        success: false,
        message: "Invalid commission or adjustment ID",
        errors: params.error.flatten().fieldErrors,
      });
      return;
    }

    const parsed = approveAdjustmentSchema.safeParse(req.body ?? {});
    if (!parsed.success) {
      res.status(400).json({
        success: false,
        message: "Invalid adjustment approval payload",
        errors: parsed.error.flatten().fieldErrors,
      });
      return;
    }

    const adjustment = await approveCommissionAdjustment(
      ctx,
      params.data.commissionId,
      params.data.adjustmentId,
      parsed.data,
    );
    recordWorkflowAudit(
      req,
      "COMMISSION_ADJUSTMENT_APPROVED",
      ctx.userId,
      ctx.organizationId,
      "commissions.approve",
      adjustment.id,
    );

    res.status(200).json({
      success: true,
      message: "Commission adjustment approved successfully",
      data: adjustment,
    });
  } catch (error) {
    handleWorkflowError(error, res, next);
  }
};

export const rejectCommissionAdjustmentController: RequestHandler = async (
  req,
  res,
  next,
) => {
  try {
    const ctx = requireOrganizationContext(req);
    const params = commissionAdjustmentParamsSchema.safeParse(req.params);
    if (!params.success) {
      res.status(400).json({
        success: false,
        message: "Invalid commission or adjustment ID",
        errors: params.error.flatten().fieldErrors,
      });
      return;
    }

    const parsed = rejectAdjustmentSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({
        success: false,
        message: "Invalid adjustment rejection payload",
        errors: parsed.error.flatten().fieldErrors,
      });
      return;
    }

    const adjustment = await rejectCommissionAdjustment(
      ctx,
      params.data.commissionId,
      params.data.adjustmentId,
      parsed.data,
    );
    recordWorkflowAudit(
      req,
      "COMMISSION_ADJUSTMENT_REJECTED",
      ctx.userId,
      ctx.organizationId,
      "commissions.approve",
      adjustment.id,
    );

    res.status(200).json({
      success: true,
      message: "Commission adjustment rejected successfully",
      data: adjustment,
    });
  } catch (error) {
    handleWorkflowError(error, res, next);
  }
};
