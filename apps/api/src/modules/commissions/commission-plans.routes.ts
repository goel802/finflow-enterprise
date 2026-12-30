import { Router, type Router as RouterType } from "express";
import { authenticate } from "../../middleware/authenticate.js";
import { requirePermission } from "../../middleware/authorize.js";
import { resolveOrganizationContext } from "../../middleware/organization-context.js";
import {
  archiveCommissionPlanController,
  archiveCommissionRuleController,
  createCommissionPlanController,
  createCommissionRuleController,
  getCommissionPlanDetailsController,
  getCommissionRuleDetailsController,
  listCommissionPlansController,
  listCommissionRulesController,
  updateCommissionPlanController,
  updateCommissionPlanStatusController,
  updateCommissionRuleController,
  updateCommissionRuleStatusController,
} from "./commission-plans.controller.js";

export const commissionPlansRouter: RouterType = Router();

commissionPlansRouter.post(
  "/",
  authenticate,
  resolveOrganizationContext,
  requirePermission("commissions.create"),
  createCommissionPlanController,
);

commissionPlansRouter.get(
  "/",
  authenticate,
  resolveOrganizationContext,
  requirePermission("commissions.read"),
  listCommissionPlansController,
);

commissionPlansRouter.get(
  "/:planId",
  authenticate,
  resolveOrganizationContext,
  requirePermission("commissions.read"),
  getCommissionPlanDetailsController,
);

commissionPlansRouter.patch(
  "/:planId",
  authenticate,
  resolveOrganizationContext,
  requirePermission("commissions.update"),
  updateCommissionPlanController,
);

commissionPlansRouter.patch(
  "/:planId/status",
  authenticate,
  resolveOrganizationContext,
  requirePermission("commissions.update"),
  updateCommissionPlanStatusController,
);

commissionPlansRouter.delete(
  "/:planId",
  authenticate,
  resolveOrganizationContext,
  requirePermission("commissions.update"),
  archiveCommissionPlanController,
);

commissionPlansRouter.get(
  "/:planId/rules",
  authenticate,
  resolveOrganizationContext,
  requirePermission("commissions.read"),
  listCommissionRulesController,
);

commissionPlansRouter.post(
  "/:planId/rules",
  authenticate,
  resolveOrganizationContext,
  requirePermission("commissions.create"),
  createCommissionRuleController,
);

commissionPlansRouter.get(
  "/:planId/rules/:ruleId",
  authenticate,
  resolveOrganizationContext,
  requirePermission("commissions.read"),
  getCommissionRuleDetailsController,
);

commissionPlansRouter.patch(
  "/:planId/rules/:ruleId",
  authenticate,
  resolveOrganizationContext,
  requirePermission("commissions.update"),
  updateCommissionRuleController,
);

commissionPlansRouter.patch(
  "/:planId/rules/:ruleId/status",
  authenticate,
  resolveOrganizationContext,
  requirePermission("commissions.update"),
  updateCommissionRuleStatusController,
);

commissionPlansRouter.delete(
  "/:planId/rules/:ruleId",
  authenticate,
  resolveOrganizationContext,
  requirePermission("commissions.update"),
  archiveCommissionRuleController,
);
