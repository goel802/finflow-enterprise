import { Router, type Router as RouterType } from "express";
import { authenticate } from "../../middleware/authenticate.js";
import { requirePermission } from "../../middleware/authorize.js";
import { resolveOrganizationContext } from "../../middleware/organization-context.js";
import {
  createPartnerController,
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

partnersRouter.post(
  "/",
  authenticate,
  resolveOrganizationContext,
  requirePermission("partners.create"),
  createPartnerController,
);
