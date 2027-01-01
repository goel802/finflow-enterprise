import { Router, type Router as RouterType } from "express";
import { authenticate } from "../../middleware/authenticate.js";
import { requirePermission } from "../../middleware/authorize.js";
import { resolveOrganizationContext } from "../../middleware/organization-context.js";
import {
  getAuditLogByIdController,
  listAuditLogsController,
} from "./audit.controller.js";

/**
 * Strictly append-only read API for organization audit logs.
 * No PATCH/PUT/DELETE routes are exposed.
 */
export const auditLogsRouter: RouterType = Router();

auditLogsRouter.get(
  "/",
  authenticate,
  resolveOrganizationContext,
  requirePermission("audit_logs.read"),
  listAuditLogsController,
);

auditLogsRouter.get(
  "/:auditLogId",
  authenticate,
  resolveOrganizationContext,
  requirePermission("audit_logs.read"),
  getAuditLogByIdController,
);
