import type { RequestHandler } from "express";
import { prisma } from "../../infrastructure/database/prisma.js";
import type { PermissionKey } from "./permissions.catalog.js";

/**
 * Temporary Phase 4.3 membership-permission guard.
 * Checks whether the verified active OrganizationMembership holds at least one
 * Role granting the required PermissionKey in PostgreSQL (never hardcodes role names).
 *
 * Will be superseded by generalized RBAC authorization middleware in Phase 4.4.
 */
export function requireMembershipPermission(
  requiredPermission: PermissionKey,
): RequestHandler {
  return async (req, res, next) => {
    const ctx = req.organization;
    if (!ctx) {
      res.status(403).json({
        success: false,
        message: "Organization context is required",
      });
      return;
    }

    try {
      const granted = await prisma.membershipRole.findFirst({
        where: {
          membershipId: ctx.membershipId,
          organizationId: ctx.organizationId,
          role: {
            rolePermissions: {
              some: {
                permission: {
                  key: requiredPermission,
                },
              },
            },
          },
        },
        select: { roleId: true },
      });

      if (!granted) {
        res.status(403).json({
          success: false,
          message: "Insufficient permissions for this operation",
        });
        return;
      }

      next();
    } catch (error) {
      next(error);
    }
  };
}
