import { Router, type Router as RouterType } from "express";
import { authenticate } from "../../middleware/authenticate.js";
import { requirePermission } from "../../middleware/authorize.js";
import { resolveOrganizationContext } from "../../middleware/organization-context.js";
import {
  createPartnerController,
  getPartnerDetailsController,
  listPartnersController,
} from "./partners.controller.js";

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
