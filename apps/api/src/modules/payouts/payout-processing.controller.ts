import type { NextFunction, Request, RequestHandler, Response } from "express";
import {
  TenantResourceNotFoundError,
  requireOrganizationContext,
} from "../../infrastructure/database/tenant-scope.js";
import {
  defaultSecurityAuditLogger,
  type SecurityAuditEventType,
} from "../auth/security-audit.service.js";
import { batchIdParamSchema } from "./payout-batches.schemas.js";
import { PayoutBatchError } from "./payout-eligibility.service.js";
import {
  listFailedPayoutsQuerySchema,
  listProcessingAttemptsQuerySchema,
  processBatchBodySchema,
  processPayoutBodySchema,
  retryPayoutBodySchema,
} from "./payout-processing.schemas.js";
import {
  listFailedPayouts,
  listProcessingAttempts,
  processApprovedBatch,
  retryFailedPayout,
  startPayoutProcessing,
} from "./payout-processing.service.js";
import { payoutIdParamSchema } from "./payouts.schemas.js";

function recordProcessingAudit(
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

function handleProcessingError(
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

export const processPayoutController: RequestHandler = async (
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

    const idempotencyKey = req.get("idempotency-key")?.trim();
    if (
      idempotencyKey !== undefined &&
      (idempotencyKey.length === 0 || idempotencyKey.length > 128)
    ) {
      res.status(400).json({
        success: false,
        message: "Idempotency-Key header must be between 1 and 128 characters",
      });
      return;
    }

    const parsed = processPayoutBodySchema.safeParse(req.body ?? {});
    if (!parsed.success) {
      res.status(400).json({
        success: false,
        message: "Invalid payout processing payload",
        errors: parsed.error.flatten().fieldErrors,
      });
      return;
    }

    const result = await startPayoutProcessing(
      ctx,
      params.data.payoutId,
      parsed.data,
      idempotencyKey,
    );

    if (!result.idempotentReplay) {
      recordProcessingAudit(
        req,
        result.payoutStatus === "COMPLETED" ? "PAYOUT_COMPLETED" : "PAYOUT_FAILED",
        ctx.userId,
        ctx.organizationId,
        "payouts.process",
        params.data.payoutId,
      );
    }

    res.status(200).json({
      success: true,
      message: result.idempotentReplay
        ? "Payout processing retrieved from idempotency cache"
        : "Payout processing executed (sandbox mode)",
      data: result,
    });
  } catch (error) {
    handleProcessingError(error, res, next);
  }
};

export const processBatchController: RequestHandler = async (
  req,
  res,
  next,
) => {
  try {
    const ctx = requireOrganizationContext(req);
    const params = batchIdParamSchema.safeParse(req.params);
    if (!params.success) {
      res.status(400).json({
        success: false,
        message: "Invalid payout batch ID",
        errors: params.error.flatten().fieldErrors,
      });
      return;
    }

    const parsed = processBatchBodySchema.safeParse(req.body ?? {});
    if (!parsed.success) {
      res.status(400).json({
        success: false,
        message: "Invalid batch processing payload",
        errors: parsed.error.flatten().fieldErrors,
      });
      return;
    }

    const summary = await processApprovedBatch(
      ctx,
      params.data.batchId,
      parsed.data,
    );
    recordProcessingAudit(
      req,
      "PAYOUT_BATCH_PROCESSED",
      ctx.userId,
      ctx.organizationId,
      "payouts.process",
      params.data.batchId,
    );

    res.status(200).json({
      success: true,
      message: "Payout batch processing completed (sandbox mode)",
      data: summary,
    });
  } catch (error) {
    handleProcessingError(error, res, next);
  }
};

export const retryPayoutController: RequestHandler = async (req, res, next) => {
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

    const idempotencyKey = req.get("idempotency-key")?.trim();
    if (
      idempotencyKey !== undefined &&
      (idempotencyKey.length === 0 || idempotencyKey.length > 128)
    ) {
      res.status(400).json({
        success: false,
        message: "Idempotency-Key header must be between 1 and 128 characters",
      });
      return;
    }

    const parsed = retryPayoutBodySchema.safeParse(req.body ?? {});
    if (!parsed.success) {
      res.status(400).json({
        success: false,
        message: "Invalid payout retry payload",
        errors: parsed.error.flatten().fieldErrors,
      });
      return;
    }

    const result = await retryFailedPayout(
      ctx,
      params.data.payoutId,
      parsed.data,
      idempotencyKey,
    );

    if (!result.idempotentReplay) {
      recordProcessingAudit(
        req,
        "PAYOUT_RETRIED",
        ctx.userId,
        ctx.organizationId,
        "payouts.process",
        params.data.payoutId,
      );
    }

    res.status(200).json({
      success: true,
      message: result.idempotentReplay
        ? "Payout retry retrieved from idempotency cache"
        : "Payout retry executed (sandbox mode)",
      data: result,
    });
  } catch (error) {
    handleProcessingError(error, res, next);
  }
};

export const listProcessingAttemptsController: RequestHandler = async (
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

    const parsed = listProcessingAttemptsQuerySchema.safeParse(req.query);
    if (!parsed.success) {
      res.status(400).json({
        success: false,
        message: "Invalid processing attempts query parameters",
        errors: parsed.error.flatten().fieldErrors,
      });
      return;
    }

    const result = await listProcessingAttempts(
      ctx,
      params.data.payoutId,
      parsed.data,
    );
    res.status(200).json({
      success: true,
      message: "Payout processing attempts fetched successfully",
      data: result,
    });
  } catch (error) {
    handleProcessingError(error, res, next);
  }
};

export const listFailedPayoutsController: RequestHandler = async (
  req,
  res,
  next,
) => {
  try {
    const ctx = requireOrganizationContext(req);
    const parsed = listFailedPayoutsQuerySchema.safeParse(req.query);
    if (!parsed.success) {
      res.status(400).json({
        success: false,
        message: "Invalid failed payouts query parameters",
        errors: parsed.error.flatten().fieldErrors,
      });
      return;
    }

    const result = await listFailedPayouts(ctx, parsed.data);
    res.status(200).json({
      success: true,
      message: "Failed payouts fetched successfully",
      data: result,
    });
  } catch (error) {
    handleProcessingError(error, res, next);
  }
};
