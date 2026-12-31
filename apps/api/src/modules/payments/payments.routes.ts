import { Router, type Router as RouterType } from "express";
import { authenticate } from "../../middleware/authenticate.js";
import { requirePermission } from "../../middleware/authorize.js";
import { resolveOrganizationContext } from "../../middleware/organization-context.js";
import {
  allocatePaymentController,
  createPaymentController,
  createRefundController,
  getPaymentAllocationsController,
  getPaymentDetailsController,
  getPaymentSummaryController,
  getRefundDetailsController,
  listPaymentRefundsController,
  listPaymentsController,
  reversePaymentAllocationController,
  transitionPaymentController,
  transitionRefundController,
  updatePaymentController,
} from "./payments.controller.js";

export const paymentsRouter: RouterType = Router();
export const refundsRouter: RouterType = Router();

paymentsRouter.get(
  "/",
  authenticate,
  resolveOrganizationContext,
  requirePermission("payments.read"),
  listPaymentsController,
);

paymentsRouter.get(
  "/summary",
  authenticate,
  resolveOrganizationContext,
  requirePermission("payments.read"),
  getPaymentSummaryController,
);

paymentsRouter.get(
  "/:paymentId",
  authenticate,
  resolveOrganizationContext,
  requirePermission("payments.read"),
  getPaymentDetailsController,
);

paymentsRouter.post(
  "/",
  authenticate,
  resolveOrganizationContext,
  requirePermission("payments.create"),
  createPaymentController,
);

paymentsRouter.patch(
  "/:paymentId",
  authenticate,
  resolveOrganizationContext,
  requirePermission("payments.create"),
  updatePaymentController,
);

paymentsRouter.post(
  "/:paymentId/allocations",
  authenticate,
  resolveOrganizationContext,
  requirePermission("payments.create"),
  allocatePaymentController,
);

paymentsRouter.get(
  "/:paymentId/allocations",
  authenticate,
  resolveOrganizationContext,
  requirePermission("payments.read"),
  getPaymentAllocationsController,
);

paymentsRouter.post(
  "/:paymentId/allocations/:allocationId/reverse",
  authenticate,
  resolveOrganizationContext,
  requirePermission("payments.refund"),
  reversePaymentAllocationController,
);

paymentsRouter.post(
  "/:paymentId/refunds",
  authenticate,
  resolveOrganizationContext,
  requirePermission("payments.refund"),
  createRefundController,
);

paymentsRouter.get(
  "/:paymentId/refunds",
  authenticate,
  resolveOrganizationContext,
  requirePermission("payments.read"),
  listPaymentRefundsController,
);

refundsRouter.get(
  "/:refundId",
  authenticate,
  resolveOrganizationContext,
  requirePermission("payments.read"),
  getRefundDetailsController,
);

paymentsRouter.post(
  "/:paymentId/transitions",
  authenticate,
  resolveOrganizationContext,
  requirePermission("payments.refund"),
  transitionPaymentController,
);

refundsRouter.post(
  "/:refundId/transitions",
  authenticate,
  resolveOrganizationContext,
  requirePermission("payments.refund"),
  transitionRefundController,
);
