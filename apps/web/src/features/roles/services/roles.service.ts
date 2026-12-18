import { auditLogsService } from "@/features/audit-logs/services/audit-logs.service";
import { hasAdminManagementAccess } from "@/features/authorization/utils/permissions";
import type { PermissionKey } from "@/features/authorization/types/authorization.types";
import { MOCK_ROLES } from "../data/roles.mock";
import type {
  CreateRoleInput,
  RoleRecord,
  UpdateRoleInput,
} from "../types/roles.types";

export interface RolesService {
  listRoles(params?: {
    search?: string;
    type?: "all" | "system" | "custom";
  }): Promise<RoleRecord[]>;
  getRoleById(id: string): Promise<RoleRecord | null>;
  createRole(input: CreateRoleInput): Promise<RoleRecord>;
  updateRole(id: string, input: UpdateRoleInput): Promise<RoleRecord>;
  duplicateRole(id: string): Promise<RoleRecord>;
  deleteRole(id: string): Promise<void>;
}

class MockRolesService implements RolesService {
  private roles: RoleRecord[] = MOCK_ROLES.map((r) => ({
    ...r,
    assignedUserIds: [...r.assignedUserIds],
    permissions: [...r.permissions],
  }));

  async listRoles(params?: {
    search?: string;
    type?: "all" | "system" | "custom";
  }): Promise<RoleRecord[]> {
    const search = params?.search?.trim().toLowerCase() ?? "";
    const type = params?.type ?? "all";

    return this.roles
      .filter((role) => {
        if (type === "system" && !role.isSystemRole) return false;
        if (type === "custom" && role.isSystemRole) return false;
        if (search) {
          const hay =
            `${role.id} ${role.name} ${role.description}`.toLowerCase();
          if (!hay.includes(search)) return false;
        }
        return true;
      })
      .map((r) => ({
        ...r,
        assignedUserIds: [...r.assignedUserIds],
        permissions: [...r.permissions],
      }));
  }

  async getRoleById(id: string): Promise<RoleRecord | null> {
    const found = this.roles.find((r) => r.id === id);
    if (!found) return null;
    return {
      ...found,
      assignedUserIds: [...found.assignedUserIds],
      permissions: [...found.permissions],
    };
  }

  async createRole(input: CreateRoleInput): Promise<RoleRecord> {
    const duplicateName = this.roles.some(
      (r) => r.name.toLowerCase() === input.name.trim().toLowerCase(),
    );
    if (duplicateName) {
      throw new Error(`A role named "${input.name.trim()}" already exists.`);
    }

    const now = new Date().toISOString().slice(0, 10);
    const created: RoleRecord = {
      id: `ROLE-CUSTOM-${Date.now().toString().slice(-4)}`,
      tenantId: "TEN-ACME-001",
      name: input.name.trim(),
      description: input.description.trim(),
      isSystemRole: false,
      assignedUserIds: [],
      permissions: Array.from(new Set(input.permissions)),
      createdAt: now,
      updatedAt: now,
    };

    this.roles = [created, ...this.roles];

    auditLogsService.recordSimulatedEvent({
      actorId: "USR-001",
      actorName: "Elena Vance",
      actorEmail: "elena.vance@finflow.io",
      category: "role",
      action: "role.created",
      targetType: "Role",
      targetId: created.id,
      targetLabel: created.name,
      summary: `Created custom role "${created.name}" with ${created.permissions.length} permissions (simulated).`,
      metadata: {
        permissionCount: String(created.permissions.length),
      },
    });

    return { ...created, permissions: [...created.permissions] };
  }

  async updateRole(id: string, input: UpdateRoleInput): Promise<RoleRecord> {
    const index = this.roles.findIndex((r) => r.id === id);
    if (index === -1) {
      throw new Error("Role not found.");
    }

    const current = this.roles[index];
    const nextPermissions: PermissionKey[] = Array.from(
      new Set(input.permissions),
    );

    // Last-admin protection: cannot remove administrative permissions if no other role with assigned users retains them.
    const currentlyAdmin = hasAdminManagementAccess(current.permissions);
    const nextIsAdmin = hasAdminManagementAccess(nextPermissions);

    if (currentlyAdmin && !nextIsAdmin && current.assignedUserIds.length > 0) {
      const otherAdminRoleExists = this.roles.some(
        (r) =>
          r.id !== current.id &&
          r.assignedUserIds.length > 0 &&
          hasAdminManagementAccess(r.permissions),
      );
      if (!otherAdminRoleExists) {
        throw new Error(
          "Cannot remove users.manage or roles.manage from the last active administrative role.",
        );
      }
    }

    const updated: RoleRecord = {
      ...current,
      name: current.isSystemRole ? current.name : input.name.trim(),
      description: input.description.trim(),
      permissions: nextPermissions,
      updatedAt: new Date().toISOString().slice(0, 10),
    };

    this.roles[index] = updated;

    auditLogsService.recordSimulatedEvent({
      actorId: "USR-001",
      actorName: "Elena Vance",
      actorEmail: "elena.vance@finflow.io",
      category: "permission",
      action: "role.updated",
      targetType: "Role",
      targetId: updated.id,
      targetLabel: updated.name,
      summary: `Updated "${updated.name}" (${updated.permissions.length} permissions, simulated).`,
      metadata: {
        previousCount: String(current.permissions.length),
        newCount: String(updated.permissions.length),
      },
    });

    return {
      ...updated,
      assignedUserIds: [...updated.assignedUserIds],
      permissions: [...updated.permissions],
    };
  }

  async duplicateRole(id: string): Promise<RoleRecord> {
    const source = this.roles.find((r) => r.id === id);
    if (!source) {
      throw new Error("Source role not found.");
    }

    let copyName = `${source.name} (Copy)`;
    let counter = 2;
    while (
      this.roles.some((r) => r.name.toLowerCase() === copyName.toLowerCase())
    ) {
      copyName = `${source.name} (Copy ${counter})`;
      counter += 1;
    }

    const now = new Date().toISOString().slice(0, 10);
    const duplicated: RoleRecord = {
      id: `ROLE-COPY-${Date.now().toString().slice(-4)}`,
      tenantId: source.tenantId,
      name: copyName,
      description: source.description,
      isSystemRole: false,
      assignedUserIds: [],
      permissions: [...source.permissions],
      createdAt: now,
      updatedAt: now,
    };

    this.roles = [duplicated, ...this.roles];

    auditLogsService.recordSimulatedEvent({
      actorId: "USR-001",
      actorName: "Elena Vance",
      actorEmail: "elena.vance@finflow.io",
      category: "role",
      action: "role.duplicated",
      targetType: "Role",
      targetId: duplicated.id,
      targetLabel: duplicated.name,
      summary: `Duplicated role "${source.name}" into custom role "${duplicated.name}" (simulated).`,
      metadata: {
        sourceRoleId: source.id,
      },
    });

    return { ...duplicated, permissions: [...duplicated.permissions] };
  }

  async deleteRole(id: string): Promise<void> {
    const role = this.roles.find((r) => r.id === id);
    if (!role) {
      throw new Error("Role not found.");
    }
    if (role.isSystemRole) {
      throw new Error("Built-in system roles cannot be deleted.");
    }
    if (role.assignedUserIds.length > 0) {
      throw new Error(
        `Cannot delete "${role.name}" while ${role.assignedUserIds.length} user(s) are still assigned to it.`,
      );
    }

    this.roles = this.roles.filter((r) => r.id !== id);

    auditLogsService.recordSimulatedEvent({
      actorId: "USR-001",
      actorName: "Elena Vance",
      actorEmail: "elena.vance@finflow.io",
      category: "role",
      action: "role.deleted",
      targetType: "Role",
      targetId: role.id,
      targetLabel: role.name,
      summary: `Deleted custom role "${role.name}" (simulated).`,
      metadata: {},
    });
  }

  syncUserRoleAssignment(
    userId: string,
    previousRoleId: string | null,
    nextRoleId: string,
  ): void {
    if (previousRoleId) {
      const prev = this.roles.find((r) => r.id === previousRoleId);
      if (prev) {
        prev.assignedUserIds = prev.assignedUserIds.filter(
          (id) => id !== userId,
        );
      }
    }
    const next = this.roles.find((r) => r.id === nextRoleId);
    if (next && !next.assignedUserIds.includes(userId)) {
      next.assignedUserIds = [...next.assignedUserIds, userId];
    }
  }
}

export const rolesService = new MockRolesService();
export { MockRolesService };
