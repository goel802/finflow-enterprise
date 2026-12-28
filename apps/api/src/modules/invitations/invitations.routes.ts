import { Router, type Router as RouterType } from "express";
import { requirePermission } from "../../middleware/authorize.js";
import {
  invitationAcceptRateLimiter,
  invitationResendRateLimiter,
} from "../auth/auth.rate-limit.js";
import {
  acceptInvitationController,
  createInvitationController,
  listInvitationsController,
  resendInvitationController,
  revokeInvitationController,
} from "./invitations.controller.js";

/**
 * Organization-scoped invitation routes.
 * Mounted under `/organizations/:id/invitations` after
 * `authenticate`, `resolveOrganizationContext`, and `requireMatchingOrganizationParam`.
 */
export const orgInvitationsRouter: RouterType = Router({ mergeParams: true });

orgInvitationsRouter.post(
  "/",
  requirePermission("users.invite"),
  createInvitationController,
);

orgInvitationsRouter.get(
  "/",
  requirePermission("users.read"),
  listInvitationsController,
);

orgInvitationsRouter.post(
  "/:invitationId/resend",
  invitationResendRateLimiter,
  requirePermission("users.invite"),
  resendInvitationController,
);

orgInvitationsRouter.delete(
  "/:invitationId",
  requirePermission("users.invite"),
  revokeInvitationController,
);

/**
 * Public / optional-auth invitation acceptance router.
 * Mounted at `${env.API_PREFIX}/invitations`.
 */
export const invitationsRouter: RouterType = Router();

invitationsRouter.post(
  "/accept",
  invitationAcceptRateLimiter,
  acceptInvitationController,
);
