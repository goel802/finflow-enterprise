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
import {
  createCustomerAddressController,
  createCustomerContactController,
  deleteCustomerAddressController,
  deleteCustomerContactController,
  listCustomerAddressesController,
  listCustomerContactsController,
  updateCustomerAddressController,
  updateCustomerContactController,
} from "./customer-subresources.controller.js";
import {
  getCustomerActivityDetailsController,
  listCustomerActivitiesController,
} from "./customer-activities.controller.js";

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

// Customer Addresses
customersRouter.get(
  "/:customerId/addresses",
  authenticate,
  resolveOrganizationContext,
  requirePermission("customers.read"),
  listCustomerAddressesController,
);

customersRouter.post(
  "/:customerId/addresses",
  authenticate,
  resolveOrganizationContext,
  requirePermission("customers.update"),
  createCustomerAddressController,
);

customersRouter.patch(
  "/:customerId/addresses/:addressId",
  authenticate,
  resolveOrganizationContext,
  requirePermission("customers.update"),
  updateCustomerAddressController,
);

customersRouter.delete(
  "/:customerId/addresses/:addressId",
  authenticate,
  resolveOrganizationContext,
  requirePermission("customers.update"),
  deleteCustomerAddressController,
);

// Customer Contacts
customersRouter.get(
  "/:customerId/contacts",
  authenticate,
  resolveOrganizationContext,
  requirePermission("customers.read"),
  listCustomerContactsController,
);

customersRouter.post(
  "/:customerId/contacts",
  authenticate,
  resolveOrganizationContext,
  requirePermission("customers.update"),
  createCustomerContactController,
);

customersRouter.patch(
  "/:customerId/contacts/:contactId",
  authenticate,
  resolveOrganizationContext,
  requirePermission("customers.update"),
  updateCustomerContactController,
);

customersRouter.delete(
  "/:customerId/contacts/:contactId",
  authenticate,
  resolveOrganizationContext,
  requirePermission("customers.update"),
  deleteCustomerContactController,
);

// Customer Activities
customersRouter.get(
  "/:customerId/activities",
  authenticate,
  resolveOrganizationContext,
  requirePermission("customers.read"),
  listCustomerActivitiesController,
);

customersRouter.get(
  "/:customerId/activities/:activityId",
  authenticate,
  resolveOrganizationContext,
  requirePermission("customers.read"),
  getCustomerActivityDetailsController,
);
