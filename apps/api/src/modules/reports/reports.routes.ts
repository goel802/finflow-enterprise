import { Router, type Router as RouterType } from "express";
import { authenticate } from "../../middleware/authenticate.js";
import { requirePermission } from "../../middleware/authorize.js";
import { resolveOrganizationContext } from "../../middleware/organization-context.js";
import { getDashboardSummaryController } from "./reports.controller.js";

export const reportsRouter: RouterType = Router();

reportsRouter.get(
  "/dashboard",
  authenticate,
  resolveOrganizationContext,
  requirePermission("reports.read"),
  getDashboardSummaryController,
);
