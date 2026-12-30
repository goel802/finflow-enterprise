import { Router, type Router as RouterType } from "express";
import { authenticate } from "../../middleware/authenticate.js";
import { requirePermission } from "../../middleware/authorize.js";
import { resolveOrganizationContext } from "../../middleware/organization-context.js";
import {
  archivePartnerController,
  createPartnerController,
  getPartnerDetailsController,
  listPartnersController,
  updatePartnerController,
  updatePartnerStatusController,
} from "./partners.controller.js";
import {
  createPartnerAddressController,
  createPartnerContactController,
  deletePartnerAddressController,
  deletePartnerContactController,
  listPartnerAddressesController,
  listPartnerContactsController,
  setDefaultPartnerAddressController,
  setPrimaryPartnerContactController,
  updatePartnerAddressController,
  updatePartnerContactController,
} from "./partner-subresources.controller.js";

export const partnersRouter: RouterType = Router();

partnersRouter.get(
  "/",
  authenticate,
  resolveOrganizationContext,
  requirePermission("partners.read"),
  listPartnersController,
);

partnersRouter.get(
  "/:partnerId",
  authenticate,
  resolveOrganizationContext,
  requirePermission("partners.read"),
  getPartnerDetailsController,
);

partnersRouter.post(
  "/",
  authenticate,
  resolveOrganizationContext,
  requirePermission("partners.create"),
  createPartnerController,
);

partnersRouter.patch(
  "/:partnerId",
  authenticate,
  resolveOrganizationContext,
  requirePermission("partners.update"),
  updatePartnerController,
);

partnersRouter.patch(
  "/:partnerId/status",
  authenticate,
  resolveOrganizationContext,
  requirePermission("partners.update"),
  updatePartnerStatusController,
);

partnersRouter.delete(
  "/:partnerId",
  authenticate,
  resolveOrganizationContext,
  requirePermission("partners.delete"),
  archivePartnerController,
);

// Partner Addresses
partnersRouter.get(
  "/:partnerId/addresses",
  authenticate,
  resolveOrganizationContext,
  requirePermission("partners.read"),
  listPartnerAddressesController,
);

partnersRouter.post(
  "/:partnerId/addresses",
  authenticate,
  resolveOrganizationContext,
  requirePermission("partners.update"),
  createPartnerAddressController,
);

partnersRouter.patch(
  "/:partnerId/addresses/:addressId",
  authenticate,
  resolveOrganizationContext,
  requirePermission("partners.update"),
  updatePartnerAddressController,
);

partnersRouter.patch(
  "/:partnerId/addresses/:addressId/default",
  authenticate,
  resolveOrganizationContext,
  requirePermission("partners.update"),
  setDefaultPartnerAddressController,
);

partnersRouter.delete(
  "/:partnerId/addresses/:addressId",
  authenticate,
  resolveOrganizationContext,
  requirePermission("partners.update"),
  deletePartnerAddressController,
);

// Partner Contacts
partnersRouter.get(
  "/:partnerId/contacts",
  authenticate,
  resolveOrganizationContext,
  requirePermission("partners.read"),
  listPartnerContactsController,
);

partnersRouter.post(
  "/:partnerId/contacts",
  authenticate,
  resolveOrganizationContext,
  requirePermission("partners.update"),
  createPartnerContactController,
);

partnersRouter.patch(
  "/:partnerId/contacts/:contactId",
  authenticate,
  resolveOrganizationContext,
  requirePermission("partners.update"),
  updatePartnerContactController,
);

partnersRouter.patch(
  "/:partnerId/contacts/:contactId/primary",
  authenticate,
  resolveOrganizationContext,
  requirePermission("partners.update"),
  setPrimaryPartnerContactController,
);

partnersRouter.delete(
  "/:partnerId/contacts/:contactId",
  authenticate,
  resolveOrganizationContext,
  requirePermission("partners.update"),
  deletePartnerContactController,
);
