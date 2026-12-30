import type { NextFunction, Request, RequestHandler, Response } from "express";
import { requireOrganizationContext } from "../../infrastructure/database/tenant-scope.js";
import { defaultSecurityAuditLogger } from "../auth/security-audit.service.js";
import { CommissionCalculationError } from "./commission-calculators.js";
import { calculateCommissionSchema } from "./commission-calculation.schemas.js";
import { calculateAndCreateCommission } from "./commission-calculation.service.js";

function recordCalculationAudit(
  req: Request,
  userId: string,
  organizationId: string,
  commissionId: string,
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
    eventType: "COMMISSION_CALCULATED",
    userId,
    organizationId,
    action: "commissions.create",
    resource: commissionId,
    requestId,
    ipAddress: req.ip ? req.ip.slice(0, 45) : null,
    userAgent: userAgent ? userAgent.slice(0, 512) : null,
    outcome: "success",
  });
}

export const calculateCommissionController: RequestHandler = async (
  req,
  res: Response,
  next: NextFunction,
) => {
  try {
    const ctx = requireOrganizationContext(req);
    const parsed = calculateCommissionSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({
        success: false,
        message: "Invalid commission calculation payload",
        errors: parsed.error.flatten().fieldErrors,
      });
      return;
    }

    const commission = await calculateAndCreateCommission(ctx, parsed.data);
    recordCalculationAudit(req, ctx.userId, ctx.organizationId, commission.id);

    res.status(201).json({
      success: true,
      message: "Commission calculated successfully",
      data: commission,
    });
  } catch (error) {
    if (error instanceof CommissionCalculationError) {
      res.status(error.statusCode).json({
        success: false,
        code: error.code,
        message: error.message,
      });
      return;
    }
    next(error);
  }
};
