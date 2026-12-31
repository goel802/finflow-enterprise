import type { Request, RequestHandler } from "express";
import { requireOrganizationContext } from "../../infrastructure/database/tenant-scope.js";
import {
  defaultSecurityAuditLogger,
  type SecurityAuditEventType,
} from "../auth/security-audit.service.js";
import {
  allocatePaymentSchema,
  createPaymentSchema,
  createRefundSchema,
  listPaymentsQuerySchema,
  listRefundsQuerySchema,
  paymentAllocationParamSchema,
  paymentIdParamSchema,
  paymentSummaryQuerySchema,
  paymentTransitionSchema,
  refundIdParamSchema,
  refundTransitionSchema,
  reverseAllocationSchema,
  updatePaymentSchema,
} from "./payments.schemas.js";
import {
  transitionPaymentStatus,
  transitionRefundStatus,
} from "./payment-lifecycle.service.js";
import {
  createRefundRequest,
  getRefundById,
  listPaymentRefunds,
  reversePaymentAllocation,
} from "./payment-refund.service.js";
import {
  allocatePaymentToInvoices,
  getPaymentAllocations,
} from "./payment-allocation.service.js";
import { createPayment, updatePayment } from "./payments.service.js";
import {
  getPaymentById,
  getPaymentSummary,
  listPayments,
} from "./payments-read.service.js";

function recordPaymentAudit(
  req: Request,
  userId: string,
  organizationId: string,
  paymentId: string,
  eventType: SecurityAuditEventType = "PAYMENT_CREATED",
  action = "payments.create",
): void {
  const reqIdHeader = req.get("x-request-id");
  const requestId =
    typeof req.id === "string"
      ? req.id
      : typeof req.id === "number"
        ? String(req.id)
        : (reqIdHeader ?? null);
  const userAgent = req.get("user-agent");

  defaultSecurityAuditLogger.record({
    eventType,
    userId,
    organizationId,
    action,
    resource: paymentId,
    requestId,
    ipAddress: req.ip ? req.ip.slice(0, 45) : null,
    userAgent: userAgent ? userAgent.slice(0, 512) : null,
    outcome: "success",
  });
}

export const createPaymentController: RequestHandler = async (
  req,
  res,
  next,
) => {
  try {
    const ctx = requireOrganizationContext(req);

    const idempotencyKeyRaw = req.get("idempotency-key")?.trim();
    if (idempotencyKeyRaw !== undefined && idempotencyKeyRaw.length > 128) {
      res.status(400).json({
        success: false,
        message: "Idempotency-Key header cannot exceed 128 characters",
      });
      return;
    }

    const parsed = createPaymentSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({
        success: false,
        message: "Invalid payment payload",
        errors: parsed.error.flatten().fieldErrors,
      });
      return;
    }

    const result = await createPayment(
      ctx,
      parsed.data,
      idempotencyKeyRaw && idempotencyKeyRaw.length > 0
        ? idempotencyKeyRaw
        : undefined,
    );

    if (!result.idempotentReplay) {
      recordPaymentAudit(
        req,
        ctx.userId,
        ctx.organizationId,
        result.payment.id,
      );
    }

    res.status(result.idempotentReplay ? 200 : 201).json({
      success: true,
      idempotentReplay: result.idempotentReplay,
      data: result.payment,
    });
  } catch (error) {
    next(error);
  }
};

export const listPaymentsController: RequestHandler = async (
  req,
  res,
  next,
) => {
  try {
    const ctx = requireOrganizationContext(req);
    const parsed = listPaymentsQuerySchema.safeParse(req.query);
    if (!parsed.success) {
      res.status(400).json({
        success: false,
        message: "Invalid payment query parameters",
        errors: parsed.error.flatten().fieldErrors,
      });
      return;
    }

    const result = await listPayments(ctx, parsed.data);
    res.status(200).json({
      success: true,
      data: result.items,
      pagination: result.pagination,
    });
  } catch (error) {
    next(error);
  }
};

export const getPaymentDetailsController: RequestHandler = async (
  req,
  res,
  next,
) => {
  try {
    const ctx = requireOrganizationContext(req);
    const parsed = paymentIdParamSchema.safeParse(req.params);
    if (!parsed.success) {
      res.status(400).json({
        success: false,
        message: "Invalid payment ID",
        errors: parsed.error.flatten().fieldErrors,
      });
      return;
    }

    const payment = await getPaymentById(ctx, parsed.data.paymentId);
    res.status(200).json({
      success: true,
      data: payment,
    });
  } catch (error) {
    next(error);
  }
};

export const getPaymentSummaryController: RequestHandler = async (
  req,
  res,
  next,
) => {
  try {
    const ctx = requireOrganizationContext(req);
    const parsed = paymentSummaryQuerySchema.safeParse(req.query);
    if (!parsed.success) {
      res.status(400).json({
        success: false,
        message: "Invalid payment summary query parameters",
        errors: parsed.error.flatten().fieldErrors,
      });
      return;
    }

    const summary = await getPaymentSummary(ctx, parsed.data);
    res.status(200).json({
      success: true,
      data: summary,
    });
  } catch (error) {
    next(error);
  }
};

export const updatePaymentController: RequestHandler = async (
  req,
  res,
  next,
) => {
  try {
    const ctx = requireOrganizationContext(req);
    const paramParsed = paymentIdParamSchema.safeParse(req.params);
    if (!paramParsed.success) {
      res.status(400).json({
        success: false,
        message: "Invalid payment ID",
        errors: paramParsed.error.flatten().fieldErrors,
      });
      return;
    }

    const bodyParsed = updatePaymentSchema.safeParse(req.body);
    if (!bodyParsed.success) {
      res.status(400).json({
        success: false,
        message: "Invalid payment update payload",
        errors: bodyParsed.error.flatten().fieldErrors,
      });
      return;
    }

    const updated = await updatePayment(
      ctx,
      paramParsed.data.paymentId,
      bodyParsed.data,
    );

    recordPaymentAudit(
      req,
      ctx.userId,
      ctx.organizationId,
      updated.id,
      "PAYMENT_UPDATED",
      "payments.create",
    );

    res.status(200).json({
      success: true,
      data: updated,
    });
  } catch (error) {
    next(error);
  }
};

export const allocatePaymentController: RequestHandler = async (
  req,
  res,
  next,
) => {
  try {
    const ctx = requireOrganizationContext(req);
    const paramParsed = paymentIdParamSchema.safeParse(req.params);
    if (!paramParsed.success) {
      res.status(400).json({
        success: false,
        message: "Invalid payment ID",
        errors: paramParsed.error.flatten().fieldErrors,
      });
      return;
    }

    const bodyParsed = allocatePaymentSchema.safeParse(req.body);
    if (!bodyParsed.success) {
      res.status(400).json({
        success: false,
        message: "Invalid payment allocation payload",
        errors: bodyParsed.error.flatten().fieldErrors,
      });
      return;
    }

    const result = await allocatePaymentToInvoices(
      ctx,
      paramParsed.data.paymentId,
      bodyParsed.data,
    );

    recordPaymentAudit(
      req,
      ctx.userId,
      ctx.organizationId,
      paramParsed.data.paymentId,
      "PAYMENT_ALLOCATED",
      "payments.create",
    );

    res.status(201).json({
      success: true,
      data: result,
    });
  } catch (error) {
    next(error);
  }
};

export const getPaymentAllocationsController: RequestHandler = async (
  req,
  res,
  next,
) => {
  try {
    const ctx = requireOrganizationContext(req);
    const paramParsed = paymentIdParamSchema.safeParse(req.params);
    if (!paramParsed.success) {
      res.status(400).json({
        success: false,
        message: "Invalid payment ID",
        errors: paramParsed.error.flatten().fieldErrors,
      });
      return;
    }

    const result = await getPaymentAllocations(ctx, paramParsed.data.paymentId);
    res.status(200).json({
      success: true,
      data: result,
    });
  } catch (error) {
    next(error);
  }
};

export const createRefundController: RequestHandler = async (
  req,
  res,
  next,
) => {
  try {
    const ctx = requireOrganizationContext(req);
    const paramParsed = paymentIdParamSchema.safeParse(req.params);
    if (!paramParsed.success) {
      res.status(400).json({
        success: false,
        message: "Invalid payment ID",
        errors: paramParsed.error.flatten().fieldErrors,
      });
      return;
    }

    const bodyParsed = createRefundSchema.safeParse(req.body);
    if (!bodyParsed.success) {
      res.status(400).json({
        success: false,
        message: "Invalid refund payload",
        errors: bodyParsed.error.flatten().fieldErrors,
      });
      return;
    }

    const refund = await createRefundRequest(
      ctx,
      paramParsed.data.paymentId,
      bodyParsed.data,
    );

    recordPaymentAudit(
      req,
      ctx.userId,
      ctx.organizationId,
      refund.id,
      "PAYMENT_REFUND_REQUESTED",
      "payments.refund",
    );

    res.status(201).json({
      success: true,
      data: refund,
    });
  } catch (error) {
    next(error);
  }
};

export const listPaymentRefundsController: RequestHandler = async (
  req,
  res,
  next,
) => {
  try {
    const ctx = requireOrganizationContext(req);
    const paramParsed = paymentIdParamSchema.safeParse(req.params);
    if (!paramParsed.success) {
      res.status(400).json({
        success: false,
        message: "Invalid payment ID",
        errors: paramParsed.error.flatten().fieldErrors,
      });
      return;
    }

    const queryParsed = listRefundsQuerySchema.safeParse(req.query);
    if (!queryParsed.success) {
      res.status(400).json({
        success: false,
        message: "Invalid refund query parameters",
        errors: queryParsed.error.flatten().fieldErrors,
      });
      return;
    }

    const result = await listPaymentRefunds(
      ctx,
      paramParsed.data.paymentId,
      queryParsed.data,
    );

    res.status(200).json({
      success: true,
      data: result.items,
      pagination: result.pagination,
    });
  } catch (error) {
    next(error);
  }
};

export const getRefundDetailsController: RequestHandler = async (
  req,
  res,
  next,
) => {
  try {
    const ctx = requireOrganizationContext(req);
    const paramParsed = refundIdParamSchema.safeParse(req.params);
    if (!paramParsed.success) {
      res.status(400).json({
        success: false,
        message: "Invalid refund ID",
        errors: paramParsed.error.flatten().fieldErrors,
      });
      return;
    }

    const refund = await getRefundById(ctx, paramParsed.data.refundId);
    res.status(200).json({
      success: true,
      data: refund,
    });
  } catch (error) {
    next(error);
  }
};

export const reversePaymentAllocationController: RequestHandler = async (
  req,
  res,
  next,
) => {
  try {
    const ctx = requireOrganizationContext(req);
    const paramParsed = paymentAllocationParamSchema.safeParse(req.params);
    if (!paramParsed.success) {
      res.status(400).json({
        success: false,
        message: "Invalid payment or allocation ID",
        errors: paramParsed.error.flatten().fieldErrors,
      });
      return;
    }

    const bodyParsed = reverseAllocationSchema.safeParse(req.body);
    if (!bodyParsed.success) {
      res.status(400).json({
        success: false,
        message: "Invalid reversal payload",
        errors: bodyParsed.error.flatten().fieldErrors,
      });
      return;
    }

    const result = await reversePaymentAllocation(
      ctx,
      paramParsed.data.paymentId,
      paramParsed.data.allocationId,
      bodyParsed.data,
    );

    recordPaymentAudit(
      req,
      ctx.userId,
      ctx.organizationId,
      result.allocationId,
      "PAYMENT_ALLOCATION_REVERSED",
      "payments.refund",
    );

    res.status(200).json({
      success: true,
      data: result,
    });
  } catch (error) {
    next(error);
  }
};

export const transitionPaymentController: RequestHandler = async (
  req,
  res,
  next,
) => {
  try {
    const ctx = requireOrganizationContext(req);
    const paramParsed = paymentIdParamSchema.safeParse(req.params);
    if (!paramParsed.success) {
      res.status(400).json({
        success: false,
        message: "Invalid payment ID",
        errors: paramParsed.error.flatten().fieldErrors,
      });
      return;
    }

    const bodyParsed = paymentTransitionSchema.safeParse(req.body);
    if (!bodyParsed.success) {
      res.status(400).json({
        success: false,
        message: "Invalid payment transition payload",
        errors: bodyParsed.error.flatten().fieldErrors,
      });
      return;
    }

    const updated = await transitionPaymentStatus(
      ctx,
      paramParsed.data.paymentId,
      bodyParsed.data,
    );

    const eventMap: Record<string, SecurityAuditEventType> = {
      PROCESSING: "PAYMENT_PROCESSING_STARTED",
      SUCCEEDED: "PAYMENT_SUCCEEDED",
      FAILED: "PAYMENT_FAILED",
      CANCELLED: "PAYMENT_CANCELLED",
    };

    recordPaymentAudit(
      req,
      ctx.userId,
      ctx.organizationId,
      updated.id,
      eventMap[bodyParsed.data.toStatus] ?? "PAYMENT_UPDATED",
      "payments.refund",
    );

    res.status(200).json({
      success: true,
      data: updated,
    });
  } catch (error) {
    next(error);
  }
};

export const transitionRefundController: RequestHandler = async (
  req,
  res,
  next,
) => {
  try {
    const ctx = requireOrganizationContext(req);
    const paramParsed = refundIdParamSchema.safeParse(req.params);
    if (!paramParsed.success) {
      res.status(400).json({
        success: false,
        message: "Invalid refund ID",
        errors: paramParsed.error.flatten().fieldErrors,
      });
      return;
    }

    const bodyParsed = refundTransitionSchema.safeParse(req.body);
    if (!bodyParsed.success) {
      res.status(400).json({
        success: false,
        message: "Invalid refund transition payload",
        errors: bodyParsed.error.flatten().fieldErrors,
      });
      return;
    }

    const updated = await transitionRefundStatus(
      ctx,
      paramParsed.data.refundId,
      bodyParsed.data,
    );

    const eventMap: Record<string, SecurityAuditEventType> = {
      PROCESSING: "PAYMENT_REFUND_PROCESSING_STARTED",
      SUCCEEDED: "PAYMENT_REFUND_SUCCEEDED",
      FAILED: "PAYMENT_REFUND_FAILED",
      CANCELLED: "PAYMENT_REFUND_CANCELLED",
    };

    recordPaymentAudit(
      req,
      ctx.userId,
      ctx.organizationId,
      updated.id,
      eventMap[bodyParsed.data.toStatus] ?? "PAYMENT_UPDATED",
      "payments.refund",
    );

    res.status(200).json({
      success: true,
      data: updated,
    });
  } catch (error) {
    next(error);
  }
};
