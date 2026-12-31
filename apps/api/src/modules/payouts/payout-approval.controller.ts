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
import { batchIdParamSchema } from "./payout-batches.schemas.js";
import {
  approveBatchSchema,
  rejectBatchSchema,
  reviewQueueQuerySchema,
  submitBatchSchema,
} from "./payout-approval.schemas.js";
import {
  approvePayoutBatch,
  listPayoutReviewQueue,
  rejectPayoutBatch,
  submitPayoutBatch,
} from "./payout-approval.service.js";

function recordApprovalAudit(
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

function handleApprovalError(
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

export const submitPayoutBatchController: RequestHandler = async (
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

    const parsed = submitBatchSchema.safeParse(req.body ?? {});
    if (!parsed.success) {
      res.status(400).json({
        success: false,
        message: "Invalid batch submission payload",
        errors: parsed.error.flatten().fieldErrors,
      });
      return;
    }

    const batch = await submitPayoutBatch(
      ctx,
      params.data.batchId,
      parsed.data,
    );
    recordApprovalAudit(
      req,
      "PAYOUT_BATCH_SUBMITTED",
      ctx.userId,
      ctx.organizationId,
      "payouts.create",
      batch.id,
    );

    res.status(200).json({
      success: true,
      message: "Payout batch submitted for review successfully",
      data: batch,
    });
  } catch (error) {
    handleApprovalError(error, res, next);
  }
};

export const listPayoutReviewQueueController: RequestHandler = async (
  req,
  res,
  next,
) => {
  try {
    const ctx = requireOrganizationContext(req);
    const parsed = reviewQueueQuerySchema.safeParse(req.query);
    if (!parsed.success) {
      res.status(400).json({
        success: false,
        message: "Invalid payout review queue query parameters",
        errors: parsed.error.flatten().fieldErrors,
      });
      return;
    }

    const result = await listPayoutReviewQueue(ctx, parsed.data);
    res.status(200).json({
      success: true,
      message: "Payout review queue fetched successfully",
      data: result,
    });
  } catch (error) {
    handleApprovalError(error, res, next);
  }
};

export const approvePayoutBatchController: RequestHandler = async (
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

    const parsed = approveBatchSchema.safeParse(req.body ?? {});
    if (!parsed.success) {
      res.status(400).json({
        success: false,
        message: "Invalid batch approval payload",
        errors: parsed.error.flatten().fieldErrors,
      });
      return;
    }

    const batch = await approvePayoutBatch(
      ctx,
      params.data.batchId,
      parsed.data,
    );
    recordApprovalAudit(
      req,
      "PAYOUT_BATCH_APPROVED",
      ctx.userId,
      ctx.organizationId,
      "payouts.approve",
      batch.id,
    );

    res.status(200).json({
      success: true,
      message: "Payout batch approved successfully",
      data: batch,
    });
  } catch (error) {
    handleApprovalError(error, res, next);
  }
};

export const rejectPayoutBatchController: RequestHandler = async (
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

    const parsed = rejectBatchSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({
        success: false,
        message: "Invalid batch rejection payload",
        errors: parsed.error.flatten().fieldErrors,
      });
      return;
    }

    const batch = await rejectPayoutBatch(
      ctx,
      params.data.batchId,
      parsed.data,
    );
    recordApprovalAudit(
      req,
      "PAYOUT_BATCH_REJECTED",
      ctx.userId,
      ctx.organizationId,
      "payouts.approve",
      batch.id,
    );

    res.status(200).json({
      success: true,
      message: "Payout batch rejected successfully",
      data: batch,
    });
  } catch (error) {
    handleApprovalError(error, res, next);
  }
};
