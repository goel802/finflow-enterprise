import type { RequestHandler } from "express";
import { requireOrganizationContext } from "../../infrastructure/database/tenant-scope.js";
import {
  auditLogIdParamSchema,
  listAuditLogsQuerySchema,
} from "./audit.schemas.js";
import { getAuditLogById, listAuditLogs } from "./audit.service.js";

export const listAuditLogsController: RequestHandler = async (
  req,
  res,
  next,
) => {
  try {
    const ctx = requireOrganizationContext(req);
    const parsed = listAuditLogsQuerySchema.safeParse(req.query);
    if (!parsed.success) {
      res.status(400).json({
        success: false,
        message: "Invalid audit log query parameters",
        errors: parsed.error.flatten().fieldErrors,
      });
      return;
    }

    const result = await listAuditLogs(ctx, parsed.data);
    res.status(200).json({
      success: true,
      data: result,
    });
  } catch (error) {
    next(error);
  }
};

export const getAuditLogByIdController: RequestHandler = async (
  req,
  res,
  next,
) => {
  try {
    const ctx = requireOrganizationContext(req);
    const parsed = auditLogIdParamSchema.safeParse(req.params);
    if (!parsed.success) {
      res.status(400).json({
        success: false,
        message: "Invalid audit log ID",
        errors: parsed.error.flatten().fieldErrors,
      });
      return;
    }

    const log = await getAuditLogById(ctx, parsed.data.auditLogId);
    res.status(200).json({
      success: true,
      data: log,
    });
  } catch (error) {
    next(error);
  }
};
