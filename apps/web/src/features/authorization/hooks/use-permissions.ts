"use client";

import * as React from "react";
import { ALL_PERMISSIONS } from "../data/permissions.catalog";
import type { PermissionKey } from "../types/authorization.types";
import {
  hasAllPermissions,
  hasAnyPermission,
  hasPermission,
} from "../utils/permissions";

/**
 * Returns permission-checking helpers for the current simulated workspace session.
 *
 * IMPORTANT: Frontend RBAC checks are strictly for UI conditional rendering and
 * navigation ergonomics. All protected operations must be independently
 * authorized by the future Express backend.
 */
export function usePermissions(
  overridePermissions?: readonly PermissionKey[],
) {
  const activePermissions = React.useMemo<readonly PermissionKey[]>(
    () => overridePermissions ?? ALL_PERMISSIONS,
    [overridePermissions],
  );

  return React.useMemo(
    () => ({
      permissions: activePermissions,
      hasPermission: (permission: PermissionKey) =>
        hasPermission(activePermissions, permission),
      hasAnyPermission: (permissions: readonly PermissionKey[]) =>
        hasAnyPermission(activePermissions, permissions),
      hasAllPermissions: (permissions: readonly PermissionKey[]) =>
        hasAllPermissions(activePermissions, permissions),
    }),
    [activePermissions],
  );
}
