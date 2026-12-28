import { Router, type Router as RouterType } from "express";
import { authenticate } from "../../middleware/authenticate.js";
import { resolveOrganizationContext } from "../../middleware/organization-context.js";
import {
  createRoleController,
  deleteRoleController,
  getPermissionsController,
  getRoleDetailController,
  listRolesController,
  updateRoleController,
  updateRolePermissionsController,
} from "./rbac.controller.js";
import { requireMembershipPermission } from "./rbac.guard.js";

export const permissionsRouter: RouterType = Router();
permissionsRouter.use(authenticate, resolveOrganizationContext);
permissionsRouter.get("/", getPermissionsController);

export const rolesRouter: RouterType = Router();
rolesRouter.use(authenticate, resolveOrganizationContext);

rolesRouter.get("/", requireMembershipPermission("roles.read"), listRolesController);
rolesRouter.post("/", requireMembershipPermission("roles.create"), createRoleController);
rolesRouter.get("/:id", requireMembershipPermission("roles.read"), getRoleDetailController);
rolesRouter.patch("/:id", requireMembershipPermission("roles.update"), updateRoleController);
rolesRouter.delete("/:id", requireMembershipPermission("roles.delete"), deleteRoleController);
rolesRouter.put(
  "/:id/permissions",
  requireMembershipPermission("roles.update"),
  updateRolePermissionsController,
);
