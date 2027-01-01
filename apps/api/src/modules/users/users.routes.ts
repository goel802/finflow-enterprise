import { Router, type Router as RouterType } from "express";
import { authenticate } from "../../middleware/authenticate.js";
import { requirePermission } from "../../middleware/authorize.js";
import { resolveOrganizationContext } from "../../middleware/organization-context.js";
import {
  assignUserRolesController,
  createUserController,
  getUserDetailsController,
  listUserRolesController,
  listUsersController,
  revokeUserRoleController,
  updateUserProfileController,
  updateUserStatusController,
} from "./users.controller.js";

export const usersRouter: RouterType = Router();

usersRouter.post(
  "/",
  authenticate,
  resolveOrganizationContext,
  requirePermission("users.invite"),
  createUserController,
);

usersRouter.get(
  "/",
  authenticate,
  resolveOrganizationContext,
  requirePermission("users.read"),
  listUsersController,
);

usersRouter.get(
  "/:userId",
  authenticate,
  resolveOrganizationContext,
  requirePermission("users.read"),
  getUserDetailsController,
);

usersRouter.patch(
  "/:userId",
  authenticate,
  resolveOrganizationContext,
  requirePermission("users.update"),
  updateUserProfileController,
);

usersRouter.patch(
  "/:userId/status",
  authenticate,
  resolveOrganizationContext,
  requirePermission("users.deactivate"),
  updateUserStatusController,
);

usersRouter.get(
  "/:userId/roles",
  authenticate,
  resolveOrganizationContext,
  requirePermission("users.read"),
  listUserRolesController,
);

usersRouter.put(
  "/:userId/roles",
  authenticate,
  resolveOrganizationContext,
  requirePermission("roles.assign"),
  assignUserRolesController,
);

usersRouter.delete(
  "/:userId/roles/:roleId",
  authenticate,
  resolveOrganizationContext,
  requirePermission("roles.assign"),
  revokeUserRoleController,
);
