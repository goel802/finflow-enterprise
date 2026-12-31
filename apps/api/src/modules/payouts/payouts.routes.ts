import { Router, type Router as RouterType } from "express";
import { authenticate } from "../../middleware/authenticate.js";
import { requirePermission } from "../../middleware/authorize.js";
import { resolveOrganizationContext } from "../../middleware/organization-context.js";
import {
  cancelDraftPayoutBatchController,
  createPayoutBatchController,
  getPayoutBatchDetailsController,
  listPayoutBatchesController,
  updateDraftPayoutBatchController,
} from "./payout-batches.controller.js";
import {
  getEligibleCommissionDetailsController,
  listEligibleCommissionsController,
  previewCommissionSelectionController,
  validateCommissionSelectionController,
} from "./payout-eligibility.controller.js";
import {
  approvePayoutBatchController,
  listPayoutReviewQueueController,
  rejectPayoutBatchController,
  submitPayoutBatchController,
} from "./payout-approval.controller.js";
import {
  listFailedPayoutsController,
  listProcessingAttemptsController,
  processBatchController,
  processPayoutController,
  retryPayoutController,
} from "./payout-processing.controller.js";
import {
  getPayoutDashboardSummaryController,
  getPayoutHistoryController,
  listPayoutActivitiesController,
} from "./payout-read.controller.js";
import {
  createPayoutReconciliationController,
  getReconciliationDetailsController,
  getReconciliationSummaryController,
  listPendingReconciliationsController,
  listReconciliationsController,
  resolveReconciliationDiscrepancyController,
  reviewReconciliationDiscrepancyController,
} from "./payout-reconciliation.controller.js";
import {
  cancelIndividualPayoutController,
  getPayoutDetailsController,
  listPayoutItemsController,
  listPayoutsController,
  updateIndividualPayoutController,
} from "./payouts.controller.js";

export const payoutsRouter: RouterType = Router();

// Phase 8.2 — Payout Eligibility & Commission Selection APIs
payoutsRouter.get(
  "/eligible-commissions",
  authenticate,
  resolveOrganizationContext,
  requirePermission("payouts.read"),
  listEligibleCommissionsController,
);

payoutsRouter.get(
  "/eligible-commissions/:commissionId",
  authenticate,
  resolveOrganizationContext,
  requirePermission("payouts.read"),
  getEligibleCommissionDetailsController,
);

payoutsRouter.post(
  "/eligibility/validate",
  authenticate,
  resolveOrganizationContext,
  requirePermission("payouts.read"),
  validateCommissionSelectionController,
);

payoutsRouter.post(
  "/eligibility/preview",
  authenticate,
  resolveOrganizationContext,
  requirePermission("payouts.read"),
  previewCommissionSelectionController,
);

// Phase 8.3 — Payout Batch Creation & Management APIs
payoutsRouter.post(
  "/batches",
  authenticate,
  resolveOrganizationContext,
  requirePermission("payouts.create"),
  createPayoutBatchController,
);

payoutsRouter.get(
  "/batches",
  authenticate,
  resolveOrganizationContext,
  requirePermission("payouts.read"),
  listPayoutBatchesController,
);

payoutsRouter.get(
  "/batches/:batchId",
  authenticate,
  resolveOrganizationContext,
  requirePermission("payouts.read"),
  getPayoutBatchDetailsController,
);

payoutsRouter.patch(
  "/batches/:batchId",
  authenticate,
  resolveOrganizationContext,
  requirePermission("payouts.create"),
  updateDraftPayoutBatchController,
);

payoutsRouter.post(
  "/batches/:batchId/cancel",
  authenticate,
  resolveOrganizationContext,
  requirePermission("payouts.create"),
  cancelDraftPayoutBatchController,
);

// Phase 8.5 — Payout Review, Approval & Rejection APIs
payoutsRouter.post(
  "/batches/:batchId/submit",
  authenticate,
  resolveOrganizationContext,
  requirePermission("payouts.create"),
  submitPayoutBatchController,
);

payoutsRouter.post(
  "/batches/:batchId/approve",
  authenticate,
  resolveOrganizationContext,
  requirePermission("payouts.approve"),
  approvePayoutBatchController,
);

payoutsRouter.post(
  "/batches/:batchId/reject",
  authenticate,
  resolveOrganizationContext,
  requirePermission("payouts.approve"),
  rejectPayoutBatchController,
);

payoutsRouter.get(
  "/review",
  authenticate,
  resolveOrganizationContext,
  requirePermission("payouts.read"),
  listPayoutReviewQueueController,
);

// Phase 8.6 — Payout Processing & Failure Handling APIs
payoutsRouter.get(
  "/failed",
  authenticate,
  resolveOrganizationContext,
  requirePermission("payouts.read"),
  listFailedPayoutsController,
);

payoutsRouter.post(
  "/batches/:batchId/process",
  authenticate,
  resolveOrganizationContext,
  requirePermission("payouts.process"),
  processBatchController,
);

payoutsRouter.post(
  "/:payoutId/process",
  authenticate,
  resolveOrganizationContext,
  requirePermission("payouts.process"),
  processPayoutController,
);

payoutsRouter.post(
  "/:payoutId/retry",
  authenticate,
  resolveOrganizationContext,
  requirePermission("payouts.process"),
  retryPayoutController,
);

payoutsRouter.get(
  "/:payoutId/processing-attempts",
  authenticate,
  resolveOrganizationContext,
  requirePermission("payouts.read"),
  listProcessingAttemptsController,
);

// Phase 8.7 — Payout Reconciliation APIs
payoutsRouter.get(
  "/reconciliation/pending",
  authenticate,
  resolveOrganizationContext,
  requirePermission("payouts.read"),
  listPendingReconciliationsController,
);

payoutsRouter.get(
  "/reconciliation/summary",
  authenticate,
  resolveOrganizationContext,
  requirePermission("payouts.read"),
  getReconciliationSummaryController,
);

payoutsRouter.get(
  "/reconciliation",
  authenticate,
  resolveOrganizationContext,
  requirePermission("payouts.read"),
  listReconciliationsController,
);

payoutsRouter.get(
  "/reconciliation/:reconciliationId",
  authenticate,
  resolveOrganizationContext,
  requirePermission("payouts.read"),
  getReconciliationDetailsController,
);

payoutsRouter.post(
  "/reconciliation/:reconciliationId/review",
  authenticate,
  resolveOrganizationContext,
  requirePermission("payouts.process"),
  reviewReconciliationDiscrepancyController,
);

payoutsRouter.post(
  "/reconciliation/:reconciliationId/resolve",
  authenticate,
  resolveOrganizationContext,
  requirePermission("payouts.approve"),
  resolveReconciliationDiscrepancyController,
);

payoutsRouter.post(
  "/:payoutId/reconciliation",
  authenticate,
  resolveOrganizationContext,
  requirePermission("payouts.process"),
  createPayoutReconciliationController,
);

// Phase 8.8 — Payout Summary, History & Activities APIs
payoutsRouter.get(
  "/summary",
  authenticate,
  resolveOrganizationContext,
  requirePermission("payouts.read"),
  getPayoutDashboardSummaryController,
);

payoutsRouter.get(
  "/:payoutId/history",
  authenticate,
  resolveOrganizationContext,
  requirePermission("payouts.read"),
  getPayoutHistoryController,
);

payoutsRouter.get(
  "/:payoutId/activities",
  authenticate,
  resolveOrganizationContext,
  requirePermission("payouts.read"),
  listPayoutActivitiesController,
);

// Phase 8.4 — Individual Payout Management APIs
payoutsRouter.get(
  "/",
  authenticate,
  resolveOrganizationContext,
  requirePermission("payouts.read"),
  listPayoutsController,
);

payoutsRouter.get(
  "/:payoutId",
  authenticate,
  resolveOrganizationContext,
  requirePermission("payouts.read"),
  getPayoutDetailsController,
);

payoutsRouter.get(
  "/:payoutId/items",
  authenticate,
  resolveOrganizationContext,
  requirePermission("payouts.read"),
  listPayoutItemsController,
);

payoutsRouter.patch(
  "/:payoutId",
  authenticate,
  resolveOrganizationContext,
  requirePermission("payouts.create"),
  updateIndividualPayoutController,
);

payoutsRouter.post(
  "/:payoutId/cancel",
  authenticate,
  resolveOrganizationContext,
  requirePermission("payouts.create"),
  cancelIndividualPayoutController,
);
