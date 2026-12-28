import { Router, type Router as RouterType } from "express";
import { authenticate } from "../../middleware/authenticate.js";
import { requirePermission } from "../../middleware/authorize.js";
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

export const permissionsRouter: RouterType = Router();
permissionsRouter.use(authenticate, resolveOrganizationContext);
permissionsRouter.get("/", getPermissionsController);

export const rolesRouter: RouterType = Router();
rolesRouter.use(authenticate, resolveOrganizationContext);

rolesRouter.get("/", requirePermission("roles.read"), listRolesController);
rolesRouter.post("/", requirePermission("roles.create"), createRoleController);
rolesRouter.get("/:id", requirePermission("roles.read"), getRoleDetailController);
rolesRouter.patch("/:id", requirePermission("roles.update"), updateRoleController);
rolesRouter.delete("/:id", requirePermission("roles.delete"), deleteRoleController);
rolesRouter.put(
  "/:id/permissions",
  requirePermission("roles.update"),
  updateRolePermissionsController,
);
