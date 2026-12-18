import {
  ADMIN_CRITICAL_PERMISSIONS,
  PERMISSION_MODULES,
} from "../data/permissions.catalog";
import type {
  PermissionCollection,
  PermissionKey,
} from "../types/authorization.types";

function toSet(permissions: PermissionCollection): ReadonlySet<PermissionKey> {
  return permissions instanceof Set ? permissions : new Set(permissions);
}

/**
 * Checks whether the provided permission set grants a single permission.
 * Note: Frontend checks are for UI visibility only; the Express backend must
 * independently enforce authorization on every protected API endpoint.
 */
export function hasPermission(
  userPermissions: PermissionCollection,
  permission: PermissionKey,
): boolean {
  return toSet(userPermissions).has(permission);
}

/**
 * Checks whether the provided permission set grants at least one of the required permissions.
 */
export function hasAnyPermission(
  userPermissions: PermissionCollection,
  permissions: readonly PermissionKey[],
): boolean {
  if (permissions.length === 0) return true;
  const set = toSet(userPermissions);
  return permissions.some((p) => set.has(p));
}

/**
 * Checks whether the provided permission set grants every required permission.
 */
export function hasAllPermissions(
  userPermissions: PermissionCollection,
  permissions: readonly PermissionKey[],
): boolean {
  if (permissions.length === 0) return true;
  const set = toSet(userPermissions);
  return permissions.every((p) => set.has(p));
}

export interface PermissionSummaryItem {
  moduleId: string;
  moduleLabel: string;
  grantedCount: number;
  totalCount: number;
}

export function summarizePermissions(
  permissions: readonly PermissionKey[],
): {
  totalGranted: number;
  totalAvailable: number;
  modules: PermissionSummaryItem[];
} {
  const set = new Set(permissions);
  const modules = PERMISSION_MODULES.map((mod) => {
    const grantedCount = mod.permissions.filter((p) => set.has(p.key)).length;
    return {
      moduleId: mod.id,
      moduleLabel: mod.label,
      grantedCount,
      totalCount: mod.permissions.length,
    };
  });

  return {
    totalGranted: modules.reduce((sum, m) => sum + m.grantedCount, 0),
    totalAvailable: modules.reduce((sum, m) => sum + m.totalCount, 0),
    modules,
  };
}

export function hasAdminManagementAccess(
  permissions: readonly PermissionKey[],
): boolean {
  return hasAllPermissions(permissions, ADMIN_CRITICAL_PERMISSIONS);
}
