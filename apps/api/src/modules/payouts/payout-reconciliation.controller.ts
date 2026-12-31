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
  createReconciliationBodySchema,
  listPendingReconciliationQuerySchema,
  listReconciliationsQuerySchema,
  reconciliationIdParamSchema,
  reconciliationSummaryQuerySchema,
  resolveReconciliationBodySchema,
  reviewReconciliationBodySchema,
} from "./payout-reconciliation.schemas.js";
import {
  createPayoutReconciliation,
  getReconciliationDetails,
  getReconciliationSummary,
  listPendingReconciliations,
  listReconciliations,
  resolveReconciliationDiscrepancy,
  reviewReconciliationDiscrepancy,
} from "./payout-reconciliation.service.js";
import { payoutIdParamSchema } from "./payouts.schemas.js";

function recordReconciliationAudit(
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

function handleReconciliationError(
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

export const listPendingReconciliationsController: RequestHandler = async (
  req,
  res,
  next,
) => {
  try {
    const { organizationId } = requireOrganizationContext(req);
    const parsed = listPendingReconciliationQuerySchema.safeParse(req.query);
    if (!parsed.success) {
      res.status(400).json({
        success: false,
        message: "Validation failed",
        errors: parsed.error.flatten(),
      });
      return;
    }

    const result = await listPendingReconciliations(organizationId, parsed.data);
    res.status(200).json({ success: true, data: result });
  } catch (error) {
    handleReconciliationError(error, res, next);
  }
};

export const createPayoutReconciliationController: RequestHandler = async (
  req,
  res,
  next,
) => {
  try {
    const { organizationId, userId } = requireOrganizationContext(req);
    const paramsParsed = payoutIdParamSchema.safeParse(req.params);
    if (!paramsParsed.success) {
      res.status(400).json({
        success: false,
        message: "Invalid payoutId",
        errors: paramsParsed.error.flatten(),
      });
      return;
    }

    const bodyParsed = createReconciliationBodySchema.safeParse(req.body);
    if (!bodyParsed.success) {
      res.status(400).json({
        success: false,
        message: "Validation failed",
        errors: bodyParsed.error.flatten(),
      });
      return;
    }

    const result = await createPayoutReconciliation({
      organizationId,
      payoutId: paramsParsed.data.payoutId,
      userId,
      input: bodyParsed.data,
    });

    recordReconciliationAudit(
      req,
      "PAYOUT_RECONCILIATION_CREATED",
      userId,
      organizationId,
      "payouts.process",
      result.id,
    );

    res.status(201).json({ success: true, data: result });
  } catch (error) {
    handleReconciliationError(error, res, next);
  }
};

export const listReconciliationsController: RequestHandler = async (
  req,
  res,
  next,
) => {
  try {
    const { organizationId } = requireOrganizationContext(req);
    const parsed = listReconciliationsQuerySchema.safeParse(req.query);
    if (!parsed.success) {
      res.status(400).json({
        success: false,
        message: "Validation failed",
        errors: parsed.error.flatten(),
      });
      return;
    }

    const result = await listReconciliations(organizationId, parsed.data);
    res.status(200).json({ success: true, data: result });
  } catch (error) {
    handleReconciliationError(error, res, next);
  }
};

export const getReconciliationDetailsController: RequestHandler = async (
  req,
  res,
  next,
) => {
  try {
    const { organizationId } = requireOrganizationContext(req);
    const paramsParsed = reconciliationIdParamSchema.safeParse(req.params);
    if (!paramsParsed.success) {
      res.status(400).json({
        success: false,
        message: "Invalid reconciliationId",
        errors: paramsParsed.error.flatten(),
      });
      return;
    }

    const result = await getReconciliationDetails(
      organizationId,
      paramsParsed.data.reconciliationId,
    );
    res.status(200).json({ success: true, data: result });
  } catch (error) {
    handleReconciliationError(error, res, next);
  }
};

export const reviewReconciliationDiscrepancyController: RequestHandler = async (
  req,
  res,
  next,
) => {
  try {
    const { organizationId, userId } = requireOrganizationContext(req);
    const paramsParsed = reconciliationIdParamSchema.safeParse(req.params);
    if (!paramsParsed.success) {
      res.status(400).json({
        success: false,
        message: "Invalid reconciliationId",
        errors: paramsParsed.error.flatten(),
      });
      return;
    }

    const bodyParsed = reviewReconciliationBodySchema.safeParse(req.body);
    if (!bodyParsed.success) {
      res.status(400).json({
        success: false,
        message: "Validation failed",
        errors: bodyParsed.error.flatten(),
      });
      return;
    }

    const result = await reviewReconciliationDiscrepancy({
      organizationId,
      reconciliationId: paramsParsed.data.reconciliationId,
      userId,
      input: bodyParsed.data,
    });

    recordReconciliationAudit(
      req,
      "PAYOUT_RECONCILIATION_REVIEWED",
      userId,
      organizationId,
      "payouts.process",
      result.id,
    );

    res.status(200).json({
      success: true,
      data: {
        ...result,
        expectedAmount: result.expectedAmount.toFixed(4),
        actualAmount: result.actualAmount.toFixed(4),
        difference: result.discrepancyAmount.toFixed(4),
      },
    });
  } catch (error) {
    handleReconciliationError(error, res, next);
  }
};

export const resolveReconciliationDiscrepancyController: RequestHandler = async (
  req,
  res,
  next,
) => {
  try {
    const { organizationId, userId } = requireOrganizationContext(req);
    const paramsParsed = reconciliationIdParamSchema.safeParse(req.params);
    if (!paramsParsed.success) {
      res.status(400).json({
        success: false,
        message: "Invalid reconciliationId",
        errors: paramsParsed.error.flatten(),
      });
      return;
    }

    const bodyParsed = resolveReconciliationBodySchema.safeParse(req.body);
    if (!bodyParsed.success) {
      res.status(400).json({
        success: false,
        message: "Validation failed",
        errors: bodyParsed.error.flatten(),
      });
      return;
    }

    const result = await resolveReconciliationDiscrepancy({
      organizationId,
      reconciliationId: paramsParsed.data.reconciliationId,
      userId,
      input: bodyParsed.data,
    });

    recordReconciliationAudit(
      req,
      "PAYOUT_RECONCILIATION_RESOLVED",
      userId,
      organizationId,
      "payouts.approve",
      result.id,
    );

    res.status(200).json({
      success: true,
      data: {
        ...result,
        expectedAmount: result.expectedAmount.toFixed(4),
        actualAmount: result.actualAmount.toFixed(4),
        difference: result.discrepancyAmount.toFixed(4),
      },
    });
  } catch (error) {
    handleReconciliationError(error, res, next);
  }
};

export const getReconciliationSummaryController: RequestHandler = async (
  req,
  res,
  next,
) => {
  try {
    const { organizationId } = requireOrganizationContext(req);
    const parsed = reconciliationSummaryQuerySchema.safeParse(req.query);
    if (!parsed.success) {
      res.status(400).json({
        success: false,
        message: "Validation failed",
        errors: parsed.error.flatten(),
      });
      return;
    }

    const result = await getReconciliationSummary(organizationId, parsed.data);
    res.status(200).json({ success: true, data: result });
  } catch (error) {
    handleReconciliationError(error, res, next);
  }
};
