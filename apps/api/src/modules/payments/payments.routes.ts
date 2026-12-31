import { Router, type Router as RouterType } from "express";
import { authenticate } from "../../middleware/authenticate.js";
import { requirePermission } from "../../middleware/authorize.js";
import { resolveOrganizationContext } from "../../middleware/organization-context.js";
import {
  allocatePaymentController,
  createPaymentController,
  getPaymentAllocationsController,
  getPaymentDetailsController,
  getPaymentSummaryController,
  listPaymentsController,
  updatePaymentController,
} from "./payments.controller.js";

export const paymentsRouter: RouterType = Router();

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
