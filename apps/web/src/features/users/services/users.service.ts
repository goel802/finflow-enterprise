import { auditLogsService } from "@/features/audit-logs/services/audit-logs.service";
import { hasAdminManagementAccess } from "@/features/authorization/utils/permissions";
import { rolesService } from "@/features/roles/services/roles.service";
import {
  MOCK_INVITATIONS,
  MOCK_USERS,
  MOCK_USER_ACTIVITY,
} from "../data/users.mock";
import type {
  InvitationRecord,
  InviteUserWizardInput,
  UpdateUserInput,
  UserActivityItem,
  UserFilterParams,
  UserRecord,
  UserStatus,
} from "../types/users.types";

export interface UserListResult {
  items: UserRecord[];
  total: number;
  page: number;
  pageSize: number;
  totalPages: number;
}

export interface UsersService {
  listUsers(params?: UserFilterParams): Promise<UserListResult>;
  getUserById(id: string): Promise<UserRecord | null>;
  getUserActivity(userId: string): Promise<UserActivityItem[]>;
  updateUser(id: string, input: UpdateUserInput): Promise<UserRecord>;
  updateUserStatus(
    id: string,
    status: UserStatus,
    reason?: string,
  ): Promise<UserRecord>;
  listInvitations(): Promise<InvitationRecord[]>;
  createInvitation(input: InviteUserWizardInput): Promise<InvitationRecord>;
  resendInvitation(id: string): Promise<InvitationRecord>;
  revokeInvitation(id: string): Promise<InvitationRecord>;
}

class MockUsersService implements UsersService {
  private users: UserRecord[] = MOCK_USERS.map((u) => ({ ...u }));
  private invitations: InvitationRecord[] = MOCK_INVITATIONS.map((inv) => ({
    ...inv,
  }));
  private activity: UserActivityItem[] = MOCK_USER_ACTIVITY.map((a) => ({
    ...a,
  }));

  async listUsers(params?: UserFilterParams): Promise<UserListResult> {
    const search = params?.search?.trim().toLowerCase() ?? "";
    const status = params?.status ?? "all";
    const roleId = params?.roleId ?? "all";
    const department = params?.department ?? "all";
    const sortBy = params?.sortBy ?? "name";
    const sortOrder = params?.sortOrder ?? "asc";
    const page = Math.max(1, params?.page ?? 1);
    const pageSize = Math.max(1, params?.pageSize ?? 10);

    const filtered = this.users.filter((u) => {
      if (status !== "all" && u.status !== status) return false;
      if (roleId !== "all" && u.roleId !== roleId) return false;
      if (department !== "all" && u.department !== department) return false;
      if (search) {
        const hay =
          `${u.id} ${u.firstName} ${u.lastName} ${u.email} ${u.jobTitle} ${u.department} ${u.roleName}`.toLowerCase();
        if (!hay.includes(search)) return false;
      }
      return true;
    });

    filtered.sort((a, b) => {
      let cmp = 0;
      if (sortBy === "name") {
        cmp = `${a.firstName} ${a.lastName}`.localeCompare(
          `${b.firstName} ${b.lastName}`,
        );
      } else if (sortBy === "createdAt") {
        cmp = a.createdAt.localeCompare(b.createdAt);
      } else {
        cmp = a.lastActiveAt.localeCompare(b.lastActiveAt);
      }
      return sortOrder === "asc" ? cmp : -cmp;
    });

    const total = filtered.length;
    const totalPages = Math.max(1, Math.ceil(total / pageSize));
    const safePage = Math.min(page, totalPages);
    const start = (safePage - 1) * pageSize;

    return {
      items: filtered.slice(start, start + pageSize),
      total,
      page: safePage,
      pageSize,
      totalPages,
    };
  }

  async getUserById(id: string): Promise<UserRecord | null> {
    const found = this.users.find((u) => u.id === id);
    return found ? { ...found } : null;
  }

  async getUserActivity(userId: string): Promise<UserActivityItem[]> {
    return this.activity.filter((a) => a.userId === userId);
  }

  private async countActiveAdminUsers(excludeUserId?: string): Promise<number> {
    const roles = await rolesService.listRoles();
    const adminRoleIds = new Set(
      roles
        .filter((r) => hasAdminManagementAccess(r.permissions))
        .map((r) => r.id),
    );
    return this.users.filter(
      (u) =>
        u.id !== excludeUserId &&
        u.status === "active" &&
        adminRoleIds.has(u.roleId),
    ).length;
  }

  async updateUser(id: string, input: UpdateUserInput): Promise<UserRecord> {
    const index = this.users.findIndex((u) => u.id === id);
    if (index === -1) {
      throw new Error("User not found.");
    }

    const existing = this.users[index];
    const targetRole = await rolesService.getRoleById(input.roleId);
    if (!targetRole) {
      throw new Error("Selected role does not exist.");
    }

    // Last-admin protection on role reassignment
    if (existing.roleId !== input.roleId && existing.status === "active") {
      const currentRole = await rolesService.getRoleById(existing.roleId);
      const wasAdmin = currentRole
        ? hasAdminManagementAccess(currentRole.permissions)
        : false;
      const willBeAdmin = hasAdminManagementAccess(targetRole.permissions);
      if (wasAdmin && !willBeAdmin) {
        const remainingAdmins = await this.countActiveAdminUsers(existing.id);
        if (remainingAdmins === 0) {
          throw new Error(
            "Cannot remove administrative role from the last active workspace administrator.",
          );
        }
      }
    }

    const updated: UserRecord = {
      ...existing,
      firstName: input.firstName.trim(),
      lastName: input.lastName.trim(),
      jobTitle: input.jobTitle.trim(),
      department: input.department.trim(),
      location: input.location.trim(),
      roleId: targetRole.id,
      roleName: targetRole.name,
      mfaEnabled: input.mfaEnabled,
    };

    this.users[index] = updated;
    rolesService.syncUserRoleAssignment(
      updated.id,
      existing.roleId,
      targetRole.id,
    );

    this.activity = [
      {
        id: `UACT-${Date.now()}`,
        userId: updated.id,
        timestamp: new Date().toISOString(),
        action: "user.updated",
        description: `Profile updated (${updated.roleName}, ${updated.department}).`,
      },
      ...this.activity,
    ];

    auditLogsService.recordSimulatedEvent({
      actorId: "USR-001",
      actorName: "Elena Vance",
      actorEmail: "elena.vance@finflow.io",
      category: "user",
      action: "user.updated",
      targetType: "User",
      targetId: updated.id,
      targetLabel: `${updated.firstName} ${updated.lastName}`,
      summary: `Updated user "${updated.firstName} ${updated.lastName}" (${updated.roleName}, simulated).`,
      metadata: {
        roleId: updated.roleId,
        department: updated.department,
      },
    });

    return { ...updated };
  }

  async updateUserStatus(
    id: string,
    status: UserStatus,
    reason?: string,
  ): Promise<UserRecord> {
    const index = this.users.findIndex((u) => u.id === id);
    if (index === -1) {
      throw new Error("User not found.");
    }
    const existing = this.users[index];

    if (status === "suspended" && (!reason || reason.trim().length === 0)) {
      throw new Error("A suspension reason is required.");
    }

    // Last-admin protection on suspension/deactivation
    if (existing.status === "active" && status !== "active") {
      const role = await rolesService.getRoleById(existing.roleId);
      if (role && hasAdminManagementAccess(role.permissions)) {
        const remainingAdmins = await this.countActiveAdminUsers(existing.id);
        if (remainingAdmins === 0) {
          throw new Error(
            "Cannot deactivate or suspend the last active administrative user.",
          );
        }
      }
    }

    const updated: UserRecord = { ...existing, status };
    this.users[index] = updated;

    this.activity = [
      {
        id: `UACT-${Date.now()}`,
        userId: updated.id,
        timestamp: new Date().toISOString(),
        action: `user.status.${status}`,
        description: reason?.trim()
          ? `Status changed to ${status}: ${reason.trim()}`
          : `Status changed to ${status}.`,
      },
      ...this.activity,
    ];

    auditLogsService.recordSimulatedEvent({
      actorId: "USR-001",
      actorName: "Elena Vance",
      actorEmail: "elena.vance@finflow.io",
      category: "user",
      action: `user.status.${status}`,
      targetType: "User",
      targetId: updated.id,
      targetLabel: `${updated.firstName} ${updated.lastName}`,
      summary: reason?.trim()
        ? `Set ${updated.firstName} ${updated.lastName} to ${status} (Reason: ${reason.trim()}, simulated).`
        : `Set ${updated.firstName} ${updated.lastName} to ${status} (simulated).`,
      metadata: {
        previousStatus: existing.status,
        newStatus: status,
      },
    });

    return { ...updated };
  }

  async listInvitations(): Promise<InvitationRecord[]> {
    return this.invitations.map((inv) => ({ ...inv }));
  }

  async createInvitation(
    input: InviteUserWizardInput,
  ): Promise<InvitationRecord> {
    const emailLower = input.email.trim().toLowerCase();
    const userExists = this.users.some(
      (u) => u.email.toLowerCase() === emailLower,
    );
    if (userExists) {
      throw new Error(`A workspace user with ${emailLower} already exists.`);
    }
    const pendingInviteExists = this.invitations.some(
      (inv) =>
        inv.email.toLowerCase() === emailLower && inv.status === "pending",
    );
    if (pendingInviteExists) {
      throw new Error(`A pending invitation already exists for ${emailLower}.`);
    }

    const role = await rolesService.getRoleById(input.roleId);
    if (!role) {
      throw new Error("Selected role does not exist.");
    }

    const now = new Date();
    const expires = new Date(now.getTime() + 7 * 86400000);
    const created: InvitationRecord = {
      id: `INV-2026-${String(this.invitations.length + 1).padStart(3, "0")}`,
      tenantId: "TEN-ACME-001",
      firstName: input.firstName.trim(),
      lastName: input.lastName.trim(),
      email: emailLower,
      jobTitle: input.jobTitle.trim(),
      department: input.department.trim(),
      location: input.location.trim(),
      roleId: role.id,
      roleName: role.name,
      invitedBy: "Elena Vance",
      status: "pending",
      sentAt: now.toISOString().slice(0, 10),
      expiresAt: expires.toISOString().slice(0, 10),
    };

    this.invitations = [created, ...this.invitations];

    auditLogsService.recordSimulatedEvent({
      actorId: "USR-001",
      actorName: "Elena Vance",
      actorEmail: "elena.vance@finflow.io",
      category: "user",
      action: "user.invitation.created",
      targetType: "Invitation",
      targetId: created.id,
      targetLabel: created.email,
      summary: `Created simulated invitation for ${created.firstName} ${created.lastName} as ${role.name}. No real email was sent.`,
      metadata: {
        roleId: role.id,
        department: created.department,
      },
    });

    return { ...created };
  }

  async resendInvitation(id: string): Promise<InvitationRecord> {
    const index = this.invitations.findIndex((inv) => inv.id === id);
    if (index === -1) {
      throw new Error("Invitation not found.");
    }
    const existing = this.invitations[index];
    if (existing.status === "accepted" || existing.status === "revoked") {
      throw new Error(
        `Cannot resend an invitation that is ${existing.status}.`,
      );
    }

    const now = new Date();
    const expires = new Date(now.getTime() + 7 * 86400000);
    const updated: InvitationRecord = {
      ...existing,
      status: "pending",
      sentAt: now.toISOString().slice(0, 10),
      expiresAt: expires.toISOString().slice(0, 10),
    };
    this.invitations[index] = updated;

    auditLogsService.recordSimulatedEvent({
      actorId: "USR-001",
      actorName: "Elena Vance",
      actorEmail: "elena.vance@finflow.io",
      category: "user",
      action: "user.invitation.resent",
      targetType: "Invitation",
      targetId: updated.id,
      targetLabel: updated.email,
      summary: `Simulated resend of invitation to ${updated.email}.`,
      metadata: {},
    });

    return { ...updated };
  }

  async revokeInvitation(id: string): Promise<InvitationRecord> {
    const index = this.invitations.findIndex((inv) => inv.id === id);
    if (index === -1) {
      throw new Error("Invitation not found.");
    }
    const existing = this.invitations[index];
    if (existing.status !== "pending") {
      throw new Error("Only pending invitations can be revoked.");
    }

    const updated: InvitationRecord = {
      ...existing,
      status: "revoked",
    };
    this.invitations[index] = updated;

    auditLogsService.recordSimulatedEvent({
      actorId: "USR-001",
      actorName: "Elena Vance",
      actorEmail: "elena.vance@finflow.io",
      category: "user",
      action: "user.invitation.revoked",
      targetType: "Invitation",
      targetId: updated.id,
      targetLabel: updated.email,
      summary: `Revoked pending invitation for ${updated.email} (simulated).`,
      metadata: {},
    });

    return { ...updated };
  }
}

export const usersService = new MockUsersService();
export { MockUsersService };
