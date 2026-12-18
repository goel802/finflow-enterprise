export type UserStatus = "active" | "inactive" | "suspended";

export type InvitationStatus = "pending" | "accepted" | "expired" | "revoked";

export interface UserRecord {
  id: string;
  tenantId: string;
  firstName: string;
  lastName: string;
  email: string;
  jobTitle: string;
  department: string;
  location: string;
  roleId: string;
  roleName: string;
  status: UserStatus;
  mfaEnabled: boolean;
  lastActiveAt: string;
  createdAt: string;
}

export interface InvitationRecord {
  id: string;
  tenantId: string;
  firstName: string;
  lastName: string;
  email: string;
  jobTitle: string;
  department: string;
  location: string;
  roleId: string;
  roleName: string;
  invitedBy: string;
  status: InvitationStatus;
  sentAt: string;
  expiresAt: string;
}

export interface UserActivityItem {
  id: string;
  userId: string;
  timestamp: string;
  action: string;
  description: string;
}

export interface UserFilterParams {
  search?: string;
  status?: UserStatus | "all";
  roleId?: string | "all";
  department?: string | "all";
  sortBy?: "name" | "createdAt" | "lastActiveAt";
  sortOrder?: "asc" | "desc";
  page?: number;
  pageSize?: number;
}

export interface InviteUserWizardInput {
  firstName: string;
  lastName: string;
  email: string;
  jobTitle: string;
  department: string;
  location: string;
  roleId: string;
}

export interface UpdateUserInput {
  firstName: string;
  lastName: string;
  jobTitle: string;
  department: string;
  location: string;
  roleId: string;
  mfaEnabled: boolean;
}
