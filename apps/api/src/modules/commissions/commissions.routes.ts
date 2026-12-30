import { Router, type Router as RouterType } from "express";
import { authenticate } from "../../middleware/authenticate.js";
import { requirePermission } from "../../middleware/authorize.js";
import { resolveOrganizationContext } from "../../middleware/organization-context.js";
import { calculateCommissionController } from "./commissions.controller.js";
import {
  getCommissionDetailsController,
  getCommissionSummaryController,
  listCommissionActivitiesController,
  listCommissionStatusHistoryController,
  listCommissionsController,
} from "./commission-read.controller.js";
import {
  approveCommissionAdjustmentController,
  approveCommissionController,
  createCommissionAdjustmentController,
  getCommissionAdjustmentDetailsController,
  getCommissionReviewDetailsController,
  holdCommissionController,
  listCommissionAdjustmentsController,
  listPendingReviewCommissionsController,
  recordCommissionReviewDecisionController,
  rejectCommissionAdjustmentController,
  rejectCommissionController,
  releaseHoldCommissionController,
} from "./commission-workflow.controller.js";

export const commissionsRouter: RouterType = Router();

commissionsRouter.get(
  "/",
  authenticate,
  resolveOrganizationContext,
  requirePermission("commissions.read"),
  listCommissionsController,
);

commissionsRouter.get(
  "/summary",
  authenticate,
  resolveOrganizationContext,
  requirePermission("commissions.read"),
  getCommissionSummaryController,
);

commissionsRouter.post(
  "/calculate",
  authenticate,
  resolveOrganizationContext,
  requirePermission("commissions.create"),
  calculateCommissionController,
);

commissionsRouter.get(
  "/pending-review",
  authenticate,
  resolveOrganizationContext,
  requirePermission("commissions.read"),
  listPendingReviewCommissionsController,
);

commissionsRouter.get(
  "/:commissionId",
  authenticate,
  resolveOrganizationContext,
  requirePermission("commissions.read"),
  getCommissionDetailsController,
);

commissionsRouter.get(
  "/:commissionId/history",
  authenticate,
  resolveOrganizationContext,
  requirePermission("commissions.read"),
  listCommissionStatusHistoryController,
);

commissionsRouter.get(
  "/:commissionId/activities",
  authenticate,
  resolveOrganizationContext,
  requirePermission("commissions.read"),
  listCommissionActivitiesController,
);

commissionsRouter.get(
  "/:commissionId/review",
  authenticate,
  resolveOrganizationContext,
  requirePermission("commissions.read"),
  getCommissionReviewDetailsController,
);

commissionsRouter.post(
  "/:commissionId/review",
  authenticate,
  resolveOrganizationContext,
  requirePermission("commissions.approve"),
  recordCommissionReviewDecisionController,
);

commissionsRouter.post(
  "/:commissionId/approve",
  authenticate,
  resolveOrganizationContext,
  requirePermission("commissions.approve"),
  approveCommissionController,
);

commissionsRouter.post(
  "/:commissionId/reject",
  authenticate,
  resolveOrganizationContext,
  requirePermission("commissions.approve"),
  rejectCommissionController,
);

commissionsRouter.post(
  "/:commissionId/hold",
  authenticate,
  resolveOrganizationContext,
  requirePermission("commissions.update"),
  holdCommissionController,
);

commissionsRouter.post(
  "/:commissionId/release-hold",
  authenticate,
  resolveOrganizationContext,
  requirePermission("commissions.update"),
  releaseHoldCommissionController,
);

commissionsRouter.post(
  "/:commissionId/adjustments",
  authenticate,
  resolveOrganizationContext,
  requirePermission("commissions.update"),
  createCommissionAdjustmentController,
);

commissionsRouter.get(
  "/:commissionId/adjustments",
  authenticate,
  resolveOrganizationContext,
  requirePermission("commissions.read"),
  listCommissionAdjustmentsController,
);

commissionsRouter.get(
  "/:commissionId/adjustments/:adjustmentId",
  authenticate,
  resolveOrganizationContext,
  requirePermission("commissions.read"),
  getCommissionAdjustmentDetailsController,
);

commissionsRouter.post(
  "/:commissionId/adjustments/:adjustmentId/approve",
  authenticate,
  resolveOrganizationContext,
  requirePermission("commissions.approve"),
  approveCommissionAdjustmentController,
);

commissionsRouter.post(
  "/:commissionId/adjustments/:adjustmentId/reject",
  authenticate,
  resolveOrganizationContext,
  requirePermission("commissions.approve"),
  rejectCommissionAdjustmentController,
);
