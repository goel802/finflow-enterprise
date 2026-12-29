import { Router, type Router as RouterType } from "express";
import { authenticate } from "../../middleware/authenticate.js";
import { requirePermission } from "../../middleware/authorize.js";
import { resolveOrganizationContext } from "../../middleware/organization-context.js";
import {
  archiveCustomerController,
  createCustomerController,
  getCustomerDetailsController,
  listCustomersController,
  updateCustomerController,
  updateCustomerStatusController,
} from "./customers.controller.js";

export const customersRouter: RouterType = Router();

customersRouter.get(
  "/",
  authenticate,
  resolveOrganizationContext,
  requirePermission("customers.read"),
  listCustomersController,
);

customersRouter.get(
  "/:customerId",
  authenticate,
  resolveOrganizationContext,
  requirePermission("customers.read"),
  getCustomerDetailsController,
);

customersRouter.post(
  "/",
  authenticate,
  resolveOrganizationContext,
  requirePermission("customers.create"),
  createCustomerController,
);

customersRouter.patch(
  "/:customerId",
  authenticate,
  resolveOrganizationContext,
  requirePermission("customers.update"),
  updateCustomerController,
);

customersRouter.patch(
  "/:customerId/status",
  authenticate,
  resolveOrganizationContext,
  requirePermission("customers.update"),
  updateCustomerStatusController,
);

customersRouter.delete(
  "/:customerId",
  authenticate,
  resolveOrganizationContext,
  requirePermission("customers.delete"),
  archiveCustomerController,
);
