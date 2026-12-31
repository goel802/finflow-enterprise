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
