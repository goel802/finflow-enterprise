import { Router, type Router as RouterType } from "express";
import { authenticate } from "../../middleware/authenticate.js";
import { requirePermission } from "../../middleware/authorize.js";
import { resolveOrganizationContext } from "../../middleware/organization-context.js";
import {
  createUserController,
  listUsersController,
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
