import { Router, type Router as RouterType } from "express";
import { authenticate } from "../../middleware/authenticate.js";
import { requirePermission } from "../../middleware/authorize.js";
import { resolveOrganizationContext } from "../../middleware/organization-context.js";
import {
  createCustomerController,
  getCustomerDetailsController,
  listCustomersController,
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
