export type AuditActionCategory =
  | "user"
  | "role"
  | "permission"
  | "settings"
  | "security";

export interface AuditLogEntry {
  id: string;
  tenantId: string;
  timestamp: string;
  actorId: string;
  actorName: string;
  actorEmail: string;
  category: AuditActionCategory;
  action: string;
  targetType: string;
  targetId: string;
  targetLabel: string;
  summary: string;
  ipAddress: string;
  metadata: Record<string, string>;
}

export interface AuditLogFilterParams {
  search?: string;
  category?: AuditActionCategory | "all";
  actorId?: string | "all";
  dateFrom?: string;
  dateTo?: string;
  page?: number;
  pageSize?: number;
}
