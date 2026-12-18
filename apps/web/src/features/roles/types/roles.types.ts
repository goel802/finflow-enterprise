import type { PermissionKey } from "@/features/authorization/types/authorization.types";

export interface RoleRecord {
  id: string;
  tenantId: string;
  name: string;
  description: string;
  isSystemRole: boolean;
  assignedUserIds: string[];
  permissions: PermissionKey[];
  createdAt: string;
  updatedAt: string;
}

export interface CreateRoleInput {
  name: string;
  description: string;
  permissions: PermissionKey[];
}

export interface UpdateRoleInput {
  name: string;
  description: string;
  permissions: PermissionKey[];
}
