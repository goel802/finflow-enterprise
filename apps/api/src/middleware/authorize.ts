import type { Request, RequestHandler } from "express";
import { prisma } from "../infrastructure/database/prisma.js";
import {
  defaultSecurityAuditLogger,
  type SecurityAuditLogger,
} from "../modules/auth/security-audit.service.js";
import {
  ALL_PERMISSION_KEYS,
  type PermissionKey,
} from "../modules/rbac/permissions.catalog.js";

const VALID_PERMISSION_SET = new Set<string>(ALL_PERMISSION_KEYS);

export type PermissionPolicyMode = "any" | "all";

export type PermissionResolver = (
  userId: string,
  organizationId: string,
  membershipId: string,
) => Promise<ReadonlySet<string> | null>;

export interface AuthorizeDependencies {
  resolvePermissions?: PermissionResolver;
  auditLogger?: SecurityAuditLogger;
}

/**
 * Authoritative PostgreSQL-backed permission resolver.
 * Evaluates permissions strictly for the active membership in the current organization.
 * Returns null if the membership or organization is missing or no longer ACTIVE.
 */
export const prismaPermissionResolver: PermissionResolver = async (
  userId: string,
  organizationId: string,
  membershipId: string,
): Promise<ReadonlySet<string> | null> => {
  const membership = await prisma.organizationMembership.findUnique({
    where: {
      userId_organizationId: {
        userId,
        organizationId,
      },
    },
    select: {
      id: true,
      status: true,
      organization: {
        select: { status: true },
      },
      roles: {
        where: { organizationId },
        select: {
          role: {
            select: {
              rolePermissions: {
                select: {
                  permission: {
                    select: { key: true },
                  },
                },
              },
            },
          },
        },
      },
    },
  });

  if (
    !membership ||
    membership.id !== membershipId ||
    membership.status !== "ACTIVE" ||
    membership.organization.status !== "ACTIVE"
  ) {
    return null;
  }

  const granted = new Set<string>();
  for (const membershipRole of membership.roles) {
    for (const rp of membershipRole.role.rolePermissions) {
      granted.add(rp.permission.key);
    }
  }

  return granted;
};

function recordPermissionDenied(
  req: Request,
  auditLogger: SecurityAuditLogger,
  userId: string | null,
  organizationId: string | null,
  requiredPermissions: readonly string[],
) {
  const reqIdHeader = req.get("x-request-id");
  const requestId =
    typeof req.id === "string"
      ? req.id
      : typeof req.id === "number"
        ? String(req.id)
        : reqIdHeader ?? null;
  const userAgent = req.get("user-agent");

  auditLogger.record({
    eventType: "PERMISSION_DENIED",
    userId,
    organizationId,
    action: requiredPermissions.join(","),
    resource: req.originalUrl,
    requestId,
    ipAddress: req.ip ? req.ip.slice(0, 45) : null,
    userAgent: userAgent ? userAgent.slice(0, 512) : null,
    outcome: "warning",
  });
}

function createAuthorizeMiddleware(
  mode: PermissionPolicyMode,
  requiredPermissions: readonly string[],
  deps?: AuthorizeDependencies,
): RequestHandler {
  const resolvePermissions =
    deps?.resolvePermissions ?? prismaPermissionResolver;
  const auditLogger = deps?.auditLogger ?? defaultSecurityAuditLogger;

  return async (req, res, next) => {
    const auth = req.auth;
    if (!auth?.userId) {
      res.status(401).json({
        success: false,
        message: "Authentication required",
      });
      return;
    }

    const org = req.organization;
    if (!org || org.userId !== auth.userId) {
      recordPermissionDenied(
        req,
        auditLogger,
        auth.userId,
        org?.organizationId ?? null,
        requiredPermissions,
      );
      res.status(403).json({
        success: false,
        message: "Organization context is required",
      });
      return;
    }

    // Default-deny: empty requirement or unknown permission keys are always rejected
    if (
      requiredPermissions.length === 0 ||
      requiredPermissions.some((key) => !VALID_PERMISSION_SET.has(key))
    ) {
      recordPermissionDenied(
        req,
        auditLogger,
        auth.userId,
        org.organizationId,
        requiredPermissions,
      );
      res.status(403).json({
        success: false,
        message: "Insufficient permissions for this operation",
      });
      return;
    }

    try {
      const granted = await resolvePermissions(
        auth.userId,
        org.organizationId,
        org.membershipId,
      );

      if (!granted) {
        recordPermissionDenied(
          req,
          auditLogger,
          auth.userId,
          org.organizationId,
          requiredPermissions,
        );
        res.status(403).json({
          success: false,
          message: "Access to the requested organization is denied",
        });
        return;
      }

      const isAllowed =
        mode === "all"
          ? requiredPermissions.every((p) => granted.has(p))
          : requiredPermissions.some((p) => granted.has(p));

      if (!isAllowed) {
        recordPermissionDenied(
          req,
          auditLogger,
          auth.userId,
          org.organizationId,
          requiredPermissions,
        );
        res.status(403).json({
          success: false,
          message: "Insufficient permissions for this operation",
        });
        return;
      }

      req.permissions = granted;
      next();
    } catch {
      // Fail closed on any authorization lookup error; never grant access
      recordPermissionDenied(
        req,
        auditLogger,
        auth.userId,
        org.organizationId,
        requiredPermissions,
      );
      res.status(503).json({
        success: false,
        message: "Authorization service unavailable",
      });
    }
  };
}

/**
 * Requires a single organization-scoped permission.
 * Must be placed after `authenticate` and `resolveOrganizationContext`.
 */
export function requirePermission(
  permission: PermissionKey | string,
  deps?: AuthorizeDependencies,
): RequestHandler {
  return createAuthorizeMiddleware("all", [permission], deps);
}

/**
 * Requires at least one of the specified organization-scoped permissions.
 * Must be placed after `authenticate` and `resolveOrganizationContext`.
 */
export function requireAnyPermission(
  permissions: readonly (PermissionKey | string)[],
  deps?: AuthorizeDependencies,
): RequestHandler {
  return createAuthorizeMiddleware("any", permissions, deps);
}

/**
 * Requires every one of the specified organization-scoped permissions.
 * Must be placed after `authenticate` and `resolveOrganizationContext`.
 */
export function requireAllPermissions(
  permissions: readonly (PermissionKey | string)[],
  deps?: AuthorizeDependencies,
): RequestHandler {
  return createAuthorizeMiddleware("all", permissions, deps);
}
