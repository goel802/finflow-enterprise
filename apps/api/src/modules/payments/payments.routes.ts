import { Router, type Router as RouterType } from "express";
import { authenticate } from "../../middleware/authenticate.js";
import { requirePermission } from "../../middleware/authorize.js";
import { resolveOrganizationContext } from "../../middleware/organization-context.js";
import { createPaymentController } from "./payments.controller.js";

export const paymentsRouter: RouterType = Router();

paymentsRouter.post(
  "/",
  authenticate,
  resolveOrganizationContext,
  requirePermission("payments.create"),
  createPaymentController,
);
