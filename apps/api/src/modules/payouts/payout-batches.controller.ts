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
  batchIdParamSchema,
  cancelDraftPayoutBatchSchema,
  createPayoutBatchSchema,
  listPayoutBatchesQuerySchema,
  updateDraftPayoutBatchSchema,
} from "./payout-batches.schemas.js";
import {
  cancelDraftPayoutBatch,
  createPayoutBatch,
  getPayoutBatchById,
  listPayoutBatches,
  updateDraftPayoutBatch,
} from "./payout-batches.service.js";

function recordPayoutAudit(
  req: Request,
  eventType: SecurityAuditEventType,
  userId: string,
  organizationId: string,
  action: string,
  batchId: string,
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
    resource: batchId,
    requestId,
    ipAddress: req.ip ? req.ip.slice(0, 45) : null,
    userAgent: userAgent ? userAgent.slice(0, 512) : null,
    outcome: "success",
  });
}

function handlePayoutBatchError(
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

export const createPayoutBatchController: RequestHandler = async (
  req,
  res,
  next,
) => {
  try {
    const ctx = requireOrganizationContext(req);
    const idempotencyKeyHeader = req.get("idempotency-key")?.trim();
    if (
      idempotencyKeyHeader !== undefined &&
      (idempotencyKeyHeader.length === 0 || idempotencyKeyHeader.length > 128)
    ) {
      res.status(400).json({
        success: false,
        message: "Idempotency-Key header must be between 1 and 128 characters",
      });
      return;
    }

    const parsed = createPayoutBatchSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({
        success: false,
        message: "Invalid payout batch payload",
        errors: parsed.error.flatten().fieldErrors,
      });
      return;
    }

    const result = await createPayoutBatch(
      ctx,
      parsed.data,
      idempotencyKeyHeader,
    );

    if (!result.idempotentReplay) {
      recordPayoutAudit(
        req,
        "PAYOUT_BATCH_CREATED",
        ctx.userId,
        ctx.organizationId,
        "payouts.create",
        result.batch.id,
      );
    }

    res.status(result.idempotentReplay ? 200 : 201).json({
      success: true,
      message: result.idempotentReplay
        ? "Payout batch retrieved from idempotency cache"
        : "Payout batch created successfully",
      data: result.batch,
    });
  } catch (error) {
    handlePayoutBatchError(error, res, next);
  }
};

export const listPayoutBatchesController: RequestHandler = async (
  req,
  res,
  next,
) => {
  try {
    const ctx = requireOrganizationContext(req);
    const parsed = listPayoutBatchesQuerySchema.safeParse(req.query);
    if (!parsed.success) {
      res.status(400).json({
        success: false,
        message: "Invalid payout batch query parameters",
        errors: parsed.error.flatten().fieldErrors,
      });
      return;
    }

    const result = await listPayoutBatches(ctx, parsed.data);
    res.status(200).json({
      success: true,
      message: "Payout batches fetched successfully",
      data: result,
    });
  } catch (error) {
    handlePayoutBatchError(error, res, next);
  }
};

export const getPayoutBatchDetailsController: RequestHandler = async (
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

    const batch = await getPayoutBatchById(ctx, params.data.batchId);
    res.status(200).json({
      success: true,
      message: "Payout batch fetched successfully",
      data: batch,
    });
  } catch (error) {
    handlePayoutBatchError(error, res, next);
  }
};

export const updateDraftPayoutBatchController: RequestHandler = async (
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

    const parsed = updateDraftPayoutBatchSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({
        success: false,
        message: "Invalid payout batch update payload",
        errors: parsed.error.flatten().fieldErrors,
      });
      return;
    }

    const batch = await updateDraftPayoutBatch(
      ctx,
      params.data.batchId,
      parsed.data,
    );
    recordPayoutAudit(
      req,
      "PAYOUT_BATCH_UPDATED",
      ctx.userId,
      ctx.organizationId,
      "payouts.create",
      batch.id,
    );

    res.status(200).json({
      success: true,
      message: "Payout batch updated successfully",
      data: batch,
    });
  } catch (error) {
    handlePayoutBatchError(error, res, next);
  }
};

export const cancelDraftPayoutBatchController: RequestHandler = async (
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

    const parsed = cancelDraftPayoutBatchSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({
        success: false,
        message: "Invalid payout batch cancellation payload",
        errors: parsed.error.flatten().fieldErrors,
      });
      return;
    }

    const batch = await cancelDraftPayoutBatch(
      ctx,
      params.data.batchId,
      parsed.data,
    );
    recordPayoutAudit(
      req,
      "PAYOUT_BATCH_CANCELLED",
      ctx.userId,
      ctx.organizationId,
      "payouts.create",
      batch.id,
    );

    res.status(200).json({
      success: true,
      message: "Payout batch cancelled successfully",
      data: batch,
    });
  } catch (error) {
    handlePayoutBatchError(error, res, next);
  }
};

