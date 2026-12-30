import type { Request, RequestHandler, Response, NextFunction } from "express";
import {
  TenantResourceNotFoundError,
  requireOrganizationContext,
} from "../../infrastructure/database/tenant-scope.js";
import {
  defaultSecurityAuditLogger,
  type SecurityAuditEventType,
} from "../auth/security-audit.service.js";
import {
  createCommissionPlanSchema,
  createCommissionRuleSchema,
  listCommissionPlansQuerySchema,
  planIdParamSchema,
  planRuleParamsSchema,
  updateCommissionPlanSchema,
  updateCommissionPlanStatusSchema,
  updateCommissionRuleSchema,
  updateCommissionRuleStatusSchema,
} from "./commission-plans.schemas.js";
import {
  CommissionPlanConflictError,
  CommissionPlanValidationError,
  archiveCommissionPlan,
  archiveCommissionRule,
  createCommissionPlan,
  createCommissionRule,
  getCommissionPlanById,
  getCommissionRuleById,
  listCommissionPlans,
  listCommissionRules,
  updateCommissionPlan,
  updateCommissionPlanStatus,
  updateCommissionRule,
  updateCommissionRuleStatus,
} from "./commission-plans.service.js";

function recordCommissionAudit(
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

function handleCommissionPlanError(
  error: unknown,
  res: Response,
  next: NextFunction,
): void {
  if (error instanceof TenantResourceNotFoundError) {
    res.status(404).json({ success: false, message: error.message });
    return;
  }
  if (error instanceof CommissionPlanConflictError) {
    res.status(409).json({ success: false, message: error.message });
    return;
  }
  if (error instanceof CommissionPlanValidationError) {
    res.status(400).json({ success: false, message: error.message });
    return;
  }
  next(error);
}

export const createCommissionPlanController: RequestHandler = async (
  req,
  res,
  next,
) => {
  try {
    const ctx = requireOrganizationContext(req);
    const parsed = createCommissionPlanSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({
        success: false,
        message: "Invalid commission plan payload",
        errors: parsed.error.flatten().fieldErrors,
      });
      return;
    }

    const plan = await createCommissionPlan(ctx, parsed.data);
    recordCommissionAudit(
      req,
      "COMMISSION_PLAN_CREATED",
      ctx.userId,
      ctx.organizationId,
      "commissions.create",
      plan.id,
    );

    res.status(201).json({
      success: true,
      message: "Commission plan created successfully",
      data: plan,
    });
  } catch (error) {
    handleCommissionPlanError(error, res, next);
  }
};

export const listCommissionPlansController: RequestHandler = async (
  req,
  res,
  next,
) => {
  try {
    const ctx = requireOrganizationContext(req);
    const parsed = listCommissionPlansQuerySchema.safeParse(req.query);
    if (!parsed.success) {
      res.status(400).json({
        success: false,
        message: "Invalid commission plan query parameters",
        errors: parsed.error.flatten().fieldErrors,
      });
      return;
    }

    const result = await listCommissionPlans(ctx, parsed.data);
    res.status(200).json({
      success: true,
      message: "Commission plans fetched successfully",
      data: result,
    });
  } catch (error) {
    handleCommissionPlanError(error, res, next);
  }
};

export const getCommissionPlanDetailsController: RequestHandler = async (
  req,
  res,
  next,
) => {
  try {
    const ctx = requireOrganizationContext(req);
    const params = planIdParamSchema.safeParse(req.params);
    if (!params.success) {
      res.status(400).json({
        success: false,
        message: "Invalid commission plan ID",
        errors: params.error.flatten().fieldErrors,
      });
      return;
    }

    const plan = await getCommissionPlanById(ctx, params.data.planId);
    res.status(200).json({
      success: true,
      message: "Commission plan fetched successfully",
      data: plan,
    });
  } catch (error) {
    handleCommissionPlanError(error, res, next);
  }
};

export const updateCommissionPlanController: RequestHandler = async (
  req,
  res,
  next,
) => {
  try {
    const ctx = requireOrganizationContext(req);
    const params = planIdParamSchema.safeParse(req.params);
    if (!params.success) {
      res.status(400).json({
        success: false,
        message: "Invalid commission plan ID",
        errors: params.error.flatten().fieldErrors,
      });
      return;
    }

    const parsed = updateCommissionPlanSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({
        success: false,
        message: "Invalid commission plan update payload",
        errors: parsed.error.flatten().fieldErrors,
      });
      return;
    }

    const plan = await updateCommissionPlan(
      ctx,
      params.data.planId,
      parsed.data,
    );
    recordCommissionAudit(
      req,
      "COMMISSION_PLAN_UPDATED",
      ctx.userId,
      ctx.organizationId,
      "commissions.update",
      plan.id,
    );

    res.status(200).json({
      success: true,
      message: "Commission plan updated successfully",
      data: plan,
    });
  } catch (error) {
    handleCommissionPlanError(error, res, next);
  }
};

export const updateCommissionPlanStatusController: RequestHandler = async (
  req,
  res,
  next,
) => {
  try {
    const ctx = requireOrganizationContext(req);
    const params = planIdParamSchema.safeParse(req.params);
    if (!params.success) {
      res.status(400).json({
        success: false,
        message: "Invalid commission plan ID",
        errors: params.error.flatten().fieldErrors,
      });
      return;
    }

    const parsed = updateCommissionPlanStatusSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({
        success: false,
        message: "Invalid commission plan status payload",
        errors: parsed.error.flatten().fieldErrors,
      });
      return;
    }

    const result = await updateCommissionPlanStatus(
      ctx,
      params.data.planId,
      parsed.data,
    );
    if (result.changed) {
      recordCommissionAudit(
        req,
        "COMMISSION_PLAN_STATUS_CHANGED",
        ctx.userId,
        ctx.organizationId,
        "commissions.update",
        result.plan.id,
      );
    }

    res.status(200).json({
      success: true,
      message: "Commission plan status updated successfully",
      data: result.plan,
    });
  } catch (error) {
    handleCommissionPlanError(error, res, next);
  }
};

export const archiveCommissionPlanController: RequestHandler = async (
  req,
  res,
  next,
) => {
  try {
    const ctx = requireOrganizationContext(req);
    const params = planIdParamSchema.safeParse(req.params);
    if (!params.success) {
      res.status(400).json({
        success: false,
        message: "Invalid commission plan ID",
        errors: params.error.flatten().fieldErrors,
      });
      return;
    }

    const result = await archiveCommissionPlan(ctx, params.data.planId);
    if (result.archived) {
      recordCommissionAudit(
        req,
        "COMMISSION_PLAN_ARCHIVED",
        ctx.userId,
        ctx.organizationId,
        "commissions.update",
        result.plan.id,
      );
    }

    res.status(200).json({
      success: true,
      message: "Commission plan archived successfully",
      data: result.plan,
    });
  } catch (error) {
    handleCommissionPlanError(error, res, next);
  }
};

export const listCommissionRulesController: RequestHandler = async (
  req,
  res,
  next,
) => {
  try {
    const ctx = requireOrganizationContext(req);
    const params = planIdParamSchema.safeParse(req.params);
    if (!params.success) {
      res.status(400).json({
        success: false,
        message: "Invalid commission plan ID",
        errors: params.error.flatten().fieldErrors,
      });
      return;
    }

    const rules = await listCommissionRules(ctx, params.data.planId);
    res.status(200).json({
      success: true,
      message: "Commission rules fetched successfully",
      data: rules,
    });
  } catch (error) {
    handleCommissionPlanError(error, res, next);
  }
};

export const createCommissionRuleController: RequestHandler = async (
  req,
  res,
  next,
) => {
  try {
    const ctx = requireOrganizationContext(req);
    const params = planIdParamSchema.safeParse(req.params);
    if (!params.success) {
      res.status(400).json({
        success: false,
        message: "Invalid commission plan ID",
        errors: params.error.flatten().fieldErrors,
      });
      return;
    }

    const parsed = createCommissionRuleSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({
        success: false,
        message: "Invalid commission rule payload",
        errors: parsed.error.flatten().fieldErrors,
      });
      return;
    }

    const rule = await createCommissionRule(ctx, params.data.planId, parsed.data);
    recordCommissionAudit(
      req,
      "COMMISSION_RULE_CREATED",
      ctx.userId,
      ctx.organizationId,
      "commissions.create",
      rule.id,
    );

    res.status(201).json({
      success: true,
      message: "Commission rule created successfully",
      data: rule,
    });
  } catch (error) {
    handleCommissionPlanError(error, res, next);
  }
};

export const getCommissionRuleDetailsController: RequestHandler = async (
  req,
  res,
  next,
) => {
  try {
    const ctx = requireOrganizationContext(req);
    const params = planRuleParamsSchema.safeParse(req.params);
    if (!params.success) {
      res.status(400).json({
        success: false,
        message: "Invalid commission plan or rule ID",
        errors: params.error.flatten().fieldErrors,
      });
      return;
    }

    const rule = await getCommissionRuleById(
      ctx,
      params.data.planId,
      params.data.ruleId,
    );
    res.status(200).json({
      success: true,
      message: "Commission rule fetched successfully",
      data: rule,
    });
  } catch (error) {
    handleCommissionPlanError(error, res, next);
  }
};

export const updateCommissionRuleController: RequestHandler = async (
  req,
  res,
  next,
) => {
  try {
    const ctx = requireOrganizationContext(req);
    const params = planRuleParamsSchema.safeParse(req.params);
    if (!params.success) {
      res.status(400).json({
        success: false,
        message: "Invalid commission plan or rule ID",
        errors: params.error.flatten().fieldErrors,
      });
      return;
    }

    const parsed = updateCommissionRuleSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({
        success: false,
        message: "Invalid commission rule update payload",
        errors: parsed.error.flatten().fieldErrors,
      });
      return;
    }

    const rule = await updateCommissionRule(
      ctx,
      params.data.planId,
      params.data.ruleId,
      parsed.data,
    );
    recordCommissionAudit(
      req,
      "COMMISSION_RULE_UPDATED",
      ctx.userId,
      ctx.organizationId,
      "commissions.update",
      rule.id,
    );

    res.status(200).json({
      success: true,
      message: "Commission rule updated successfully",
      data: rule,
    });
  } catch (error) {
    handleCommissionPlanError(error, res, next);
  }
};

export const updateCommissionRuleStatusController: RequestHandler = async (
  req,
  res,
  next,
) => {
  try {
    const ctx = requireOrganizationContext(req);
    const params = planRuleParamsSchema.safeParse(req.params);
    if (!params.success) {
      res.status(400).json({
        success: false,
        message: "Invalid commission plan or rule ID",
        errors: params.error.flatten().fieldErrors,
      });
      return;
    }

    const parsed = updateCommissionRuleStatusSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({
        success: false,
        message: "Invalid commission rule status payload",
        errors: parsed.error.flatten().fieldErrors,
      });
      return;
    }

    const rule = await updateCommissionRuleStatus(
      ctx,
      params.data.planId,
      params.data.ruleId,
      parsed.data,
    );
    recordCommissionAudit(
      req,
      "COMMISSION_RULE_STATUS_CHANGED",
      ctx.userId,
      ctx.organizationId,
      "commissions.update",
      rule.id,
    );

    res.status(200).json({
      success: true,
      message: "Commission rule status updated successfully",
      data: rule,
    });
  } catch (error) {
    handleCommissionPlanError(error, res, next);
  }
};

export const archiveCommissionRuleController: RequestHandler = async (
  req,
  res,
  next,
) => {
  try {
    const ctx = requireOrganizationContext(req);
    const params = planRuleParamsSchema.safeParse(req.params);
    if (!params.success) {
      res.status(400).json({
        success: false,
        message: "Invalid commission plan or rule ID",
        errors: params.error.flatten().fieldErrors,
      });
      return;
    }

    const rule = await archiveCommissionRule(
      ctx,
      params.data.planId,
      params.data.ruleId,
    );
    recordCommissionAudit(
      req,
      "COMMISSION_RULE_ARCHIVED",
      ctx.userId,
      ctx.organizationId,
      "commissions.update",
      rule.id,
    );

    res.status(200).json({
      success: true,
      message: "Commission rule deactivated successfully",
      data: rule,
    });
  } catch (error) {
    handleCommissionPlanError(error, res, next);
  }
};
