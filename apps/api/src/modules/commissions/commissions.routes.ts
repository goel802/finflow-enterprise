import { Router, type Router as RouterType } from "express";
import { authenticate } from "../../middleware/authenticate.js";
import { requirePermission } from "../../middleware/authorize.js";
import { resolveOrganizationContext } from "../../middleware/organization-context.js";
import { calculateCommissionController } from "./commissions.controller.js";

export const commissionsRouter: RouterType = Router();

commissionsRouter.post(
  "/calculate",
  authenticate,
  resolveOrganizationContext,
  requirePermission("commissions.create"),
  calculateCommissionController,
);
