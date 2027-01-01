import { Router, type RequestHandler, type Router as RouterType } from "express";
import { authenticate } from "../../middleware/authenticate.js";
import { requirePermission } from "../../middleware/authorize.js";
import { resolveOrganizationContext } from "../../middleware/organization-context.js";
import {
  assignMemberRolesController,
  createOrganizationController,
  getMemberDetailController,
  getMemberRolesController,
  getOrganizationDetailController,
  listMembersController,
  listOrganizationsController,
  removeMemberController,
  updateMemberStatusController,
  updateOrganizationController,
} from "./organizations.controller.js";
import {
  getOrganizationSettingsController,
  updateOrganizationSettingsController,
} from "./organization-settings.service.js";
import { orgInvitationsRouter } from "../invitations/invitations.routes.js";

/**
 * Ensures the `:id` route parameter matches the validated X-Organization-Id context.
 */
const requireMatchingOrganizationParam: RequestHandler = (req, res, next) => {
  const ctx = req.organization;
  if (!ctx || req.params.id !== ctx.organizationId) {
    res.status(403).json({
      success: false,
      message: "Access to the requested organization is denied",
    });
    return;
  }
  next();
};

export const organizationsRouter: RouterType = Router();

// Authenticated onboarding & listing routes (no existing org context required)
organizationsRouter.post("/", authenticate, createOrganizationController);
organizationsRouter.get("/", authenticate, listOrganizationsController);

// Organization-scoped profile & membership management routes
organizationsRouter.get(
  "/:id",
  authenticate,
  resolveOrganizationContext,
  requireMatchingOrganizationParam,
  getOrganizationDetailController,
);

organizationsRouter.patch(
  "/:id",
  authenticate,
  resolveOrganizationContext,
  requireMatchingOrganizationParam,
  requirePermission("settings.update"),
  updateOrganizationController,
);

organizationsRouter.get(
  "/:id/settings",
  authenticate,
  resolveOrganizationContext,
  requireMatchingOrganizationParam,
  requirePermission("settings.read"),
  getOrganizationSettingsController,
);

organizationsRouter.patch(
  "/:id/settings",
  authenticate,
  resolveOrganizationContext,
  requireMatchingOrganizationParam,
  requirePermission("settings.update"),
  updateOrganizationSettingsController,
);

organizationsRouter.get(
  "/:id/members",
  authenticate,
  resolveOrganizationContext,
  requireMatchingOrganizationParam,
  requirePermission("users.read"),
  listMembersController,
);

organizationsRouter.get(
  "/:id/members/:membershipId",
  authenticate,
  resolveOrganizationContext,
  requireMatchingOrganizationParam,
  requirePermission("users.read"),
  getMemberDetailController,
);

organizationsRouter.patch(
  "/:id/members/:membershipId",
  authenticate,
  resolveOrganizationContext,
  requireMatchingOrganizationParam,
  requirePermission("users.update"),
  updateMemberStatusController,
);

organizationsRouter.delete(
  "/:id/members/:membershipId",
  authenticate,
  resolveOrganizationContext,
  requireMatchingOrganizationParam,
  requirePermission("users.update"),
  removeMemberController,
);

organizationsRouter.get(
  "/:id/members/:membershipId/roles",
  authenticate,
  resolveOrganizationContext,
  requireMatchingOrganizationParam,
  requirePermission("users.read"),
  getMemberRolesController,
);

organizationsRouter.put(
  "/:id/members/:membershipId/roles",
  authenticate,
  resolveOrganizationContext,
  requireMatchingOrganizationParam,
  requirePermission("roles.assign"),
  assignMemberRolesController,
);

organizationsRouter.use(
  "/:id/invitations",
  authenticate,
  resolveOrganizationContext,
  requireMatchingOrganizationParam,
  orgInvitationsRouter,
);
