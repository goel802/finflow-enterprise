import { MOCK_AUDIT_LOGS } from "../data/audit-logs.mock";
import type {
  AuditLogEntry,
  AuditLogFilterParams,
} from "../types/audit-logs.types";

export interface AuditLogListResult {
  items: AuditLogEntry[];
  total: number;
  page: number;
  pageSize: number;
  totalPages: number;
}

export interface AuditLogsService {
  listAuditLogs(params?: AuditLogFilterParams): Promise<AuditLogListResult>;
  getAuditLogById(id: string): Promise<AuditLogEntry | null>;
}

class MockAuditLogsService implements AuditLogsService {
  private entries: AuditLogEntry[] = [...MOCK_AUDIT_LOGS];

  async listAuditLogs(
    params?: AuditLogFilterParams,
  ): Promise<AuditLogListResult> {
    const search = params?.search?.trim().toLowerCase() ?? "";
    const category = params?.category ?? "all";
    const actorId = params?.actorId ?? "all";
    const dateFrom = params?.dateFrom ?? "";
    const dateTo = params?.dateTo ?? "";
    const page = Math.max(1, params?.page ?? 1);
    const pageSize = Math.max(1, params?.pageSize ?? 10);

    const filtered = this.entries.filter((entry) => {
      if (category !== "all" && entry.category !== category) return false;
      if (actorId !== "all" && entry.actorId !== actorId) return false;

      const entryDate = entry.timestamp.slice(0, 10);
      if (dateFrom && entryDate < dateFrom) return false;
      if (dateTo && entryDate > dateTo) return false;

      if (search) {
        const hay =
          `${entry.id} ${entry.actorName} ${entry.actorEmail} ${entry.action} ${entry.targetLabel} ${entry.summary}`.toLowerCase();
        if (!hay.includes(search)) return false;
      }
      return true;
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

  async getAuditLogById(id: string): Promise<AuditLogEntry | null> {
    return this.entries.find((e) => e.id === id) ?? null;
  }

  /**
   * Appends a read-only simulated audit entry in session memory.
   * No update or delete operations are exposed on audit logs.
   */
  recordSimulatedEvent(
    event: Omit<AuditLogEntry, "id" | "tenantId" | "timestamp" | "ipAddress">,
  ): AuditLogEntry {
    const nextNum = 1025 + this.entries.length;
    const entry: AuditLogEntry = {
      ...event,
      id: `AUD-${nextNum}`,
      tenantId: "TEN-ACME-001",
      timestamp: new Date().toISOString(),
      ipAddress: "198.51.100.14",
    };
    this.entries = [entry, ...this.entries];
    return entry;
  }
}

export const auditLogsService = new MockAuditLogsService();
export { MockAuditLogsService };
