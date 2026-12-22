import { auditLogsService } from "@/features/audit-logs/services/audit-logs.service";
import {
  MOCK_NOTIFICATIONS,
  MOCK_NOTIFICATION_ACTIVITY,
  MOCK_NOTIFICATION_PREFERENCES,
  MOCK_NOTIFICATION_TEMPLATES,
} from "../data/notifications.mock";
import type { NotificationTemplateValues } from "../schemas/notifications.schema";
import type {
  NotificationActivityFilterParams,
  NotificationActivityRecord,
  NotificationFilterParams,
  NotificationPreferencesRecord,
  NotificationPriority,
  NotificationRecord,
  NotificationTemplateRecord,
} from "../types/notifications.types";
import { extractTemplateVariables } from "../utils/template-interpolation";

export interface NotificationListResult {
  items: NotificationRecord[];
  total: number;
  unreadCount: number;
  archivedCount: number;
  criticalUnreadCount: number;
  page: number;
  pageSize: number;
  totalPages: number;
}

export interface ActivityListResult {
  items: NotificationActivityRecord[];
  total: number;
  page: number;
  pageSize: number;
  totalPages: number;
}

const PRIORITY_WEIGHT: Record<NotificationPriority, number> = {
  low: 1,
  normal: 2,
  high: 3,
  critical: 4,
};

export interface NotificationsService {
  listNotifications(
    params?: NotificationFilterParams,
  ): Promise<NotificationListResult>;
  getUnreadCount(recipientUserId?: string): Promise<number>;
  markAsRead(id: string): Promise<NotificationRecord>;
  markAllAsRead(recipientUserId?: string): Promise<number>;
  archiveNotification(id: string): Promise<NotificationRecord>;
  deleteNotification(id: string): Promise<void>;
  getPreferences(userId?: string): Promise<NotificationPreferencesRecord>;
  updatePreferences(
    userId: string,
    input: Pick<
      NotificationPreferencesRecord,
      "globalInAppEnabled" | "globalEmailEnabled" | "digestFrequency" | "rules"
    >,
  ): Promise<NotificationPreferencesRecord>;
  resetPreferences(userId?: string): Promise<NotificationPreferencesRecord>;
  listTemplates(search?: string): Promise<NotificationTemplateRecord[]>;
  getTemplateById(id: string): Promise<NotificationTemplateRecord | null>;
  createTemplate(
    input: NotificationTemplateValues,
  ): Promise<NotificationTemplateRecord>;
  updateTemplate(
    id: string,
    input: NotificationTemplateValues,
  ): Promise<NotificationTemplateRecord>;
  listActivity(
    params?: NotificationActivityFilterParams,
  ): Promise<ActivityListResult>;
  retryActivity(id: string): Promise<NotificationActivityRecord>;
}

class MockNotificationsService implements NotificationsService {
  private notifications: NotificationRecord[] = MOCK_NOTIFICATIONS.map((n) => ({
    ...n,
  }));
  private preferences: NotificationPreferencesRecord = structuredClone(
    MOCK_NOTIFICATION_PREFERENCES,
  );
  private templates: NotificationTemplateRecord[] =
    MOCK_NOTIFICATION_TEMPLATES.map((t) => ({
      ...t,
      variables: [...t.variables],
    }));
  private activity: NotificationActivityRecord[] =
    MOCK_NOTIFICATION_ACTIVITY.map((a) => ({ ...a }));

  async listNotifications(
    params?: NotificationFilterParams,
  ): Promise<NotificationListResult> {
    const recipientUserId = params?.recipientUserId ?? "USR-001";
    const includeAll = params?.includeAllRecipients ?? false;
    const includeArchived = params?.includeArchived ?? false;
    const search = params?.search?.trim().toLowerCase() ?? "";
    const category = params?.category ?? "all";
    const priority = params?.priority ?? "all";
    const readStatus = params?.readStatus ?? "all";
    const dateFrom = params?.dateFrom ?? "";
    const dateTo = params?.dateTo ?? "";
    const sortBy = params?.sortBy ?? "createdAt";
    const sortOrder = params?.sortOrder ?? "desc";
    const page = Math.max(1, params?.page ?? 1);
    const pageSize = Math.max(1, params?.pageSize ?? 10);

    const scoped = this.notifications.filter((n) =>
      includeAll ? true : n.recipientUserId === recipientUserId,
    );

    const unreadCount = scoped.filter((n) => !n.isArchived && !n.isRead).length;
    const archivedCount = scoped.filter((n) => n.isArchived).length;
    const criticalUnreadCount = scoped.filter(
      (n) => !n.isArchived && !n.isRead && n.priority === "critical",
    ).length;

    const filtered = scoped.filter((n) => {
      if (!includeArchived && n.isArchived) return false;
      if (category !== "all" && n.category !== category) return false;
      if (priority !== "all" && n.priority !== priority) return false;
      if (readStatus === "unread" && n.isRead) return false;
      if (readStatus === "read" && !n.isRead) return false;

      const dateStr = n.createdAt.slice(0, 10);
      if (dateFrom && dateStr < dateFrom) return false;
      if (dateTo && dateStr > dateTo) return false;

      if (search) {
        const hay =
          `${n.id} ${n.title} ${n.message} ${n.category} ${n.relatedEntityId ?? ""}`.toLowerCase();
        if (!hay.includes(search)) return false;
      }
      return true;
    });

    filtered.sort((a, b) => {
      let cmp = 0;
      if (sortBy === "priority") {
        cmp = PRIORITY_WEIGHT[a.priority] - PRIORITY_WEIGHT[b.priority];
      } else {
        cmp = a.createdAt.localeCompare(b.createdAt);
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
      unreadCount,
      archivedCount,
      criticalUnreadCount,
      page: safePage,
      pageSize,
      totalPages,
    };
  }

  async getUnreadCount(recipientUserId = "USR-001"): Promise<number> {
    return this.notifications.filter(
      (n) =>
        n.recipientUserId === recipientUserId && !n.isArchived && !n.isRead,
    ).length;
  }

  async markAsRead(id: string): Promise<NotificationRecord> {
    const index = this.notifications.findIndex((n) => n.id === id);
    if (index === -1) {
      throw new Error("Notification not found.");
    }
    const updated: NotificationRecord = {
      ...this.notifications[index],
      isRead: true,
    };
    this.notifications[index] = updated;
    return { ...updated };
  }

  async markAllAsRead(recipientUserId = "USR-001"): Promise<number> {
    let count = 0;
    this.notifications = this.notifications.map((n) => {
      if (
        n.recipientUserId === recipientUserId &&
        !n.isArchived &&
        !n.isRead
      ) {
        count += 1;
        return { ...n, isRead: true };
      }
      return n;
    });
    return count;
  }

  async archiveNotification(id: string): Promise<NotificationRecord> {
    const index = this.notifications.findIndex((n) => n.id === id);
    if (index === -1) {
      throw new Error("Notification not found.");
    }
    const updated: NotificationRecord = {
      ...this.notifications[index],
      isArchived: true,
      isRead: true,
    };
    this.notifications[index] = updated;
    return { ...updated };
  }

  async deleteNotification(id: string): Promise<void> {
    const exists = this.notifications.some((n) => n.id === id);
    if (!exists) {
      throw new Error("Notification not found.");
    }
    this.notifications = this.notifications.filter((n) => n.id !== id);
  }

  async getPreferences(): Promise<NotificationPreferencesRecord> {
    return structuredClone(this.preferences);
  }

  async updatePreferences(
    _userId: string,
    input: Pick<
      NotificationPreferencesRecord,
      "globalInAppEnabled" | "globalEmailEnabled" | "digestFrequency" | "rules"
    >,
  ): Promise<NotificationPreferencesRecord> {
    // Enforce mandatory critical security notifications protection
    const sanitizedRules = input.rules.map((rule) =>
      rule.mandatorySecurity
        ? { ...rule, inAppEnabled: true, emailEnabled: true }
        : { ...rule },
    );

    this.preferences = {
      ...this.preferences,
      globalInAppEnabled: input.globalInAppEnabled,
      globalEmailEnabled: input.globalEmailEnabled,
      digestFrequency: input.digestFrequency,
      rules: sanitizedRules,
      updatedAt: new Date().toISOString().slice(0, 10),
    };

    auditLogsService.recordSimulatedEvent({
      actorId: "USR-001",
      actorName: "Elena Vance",
      actorEmail: "elena.vance@finflow.io",
      category: "settings",
      action: "notifications.preferences.updated",
      targetType: "NotificationPreferences",
      targetId: this.preferences.userId,
      targetLabel: "Notification Preferences",
      summary: `Updated simulated notification preferences (In-App: ${input.globalInAppEnabled}, Email: ${input.globalEmailEnabled}).`,
      metadata: {
        digestFrequency: input.digestFrequency,
      },
    });

    return structuredClone(this.preferences);
  }

  async resetPreferences(): Promise<NotificationPreferencesRecord> {
    this.preferences = structuredClone(MOCK_NOTIFICATION_PREFERENCES);
    return structuredClone(this.preferences);
  }

  async listTemplates(search?: string): Promise<NotificationTemplateRecord[]> {
    const q = search?.trim().toLowerCase() ?? "";
    return this.templates
      .filter((t) => {
        if (!q) return true;
        return `${t.id} ${t.name} ${t.category} ${t.subject}`
          .toLowerCase()
          .includes(q);
      })
      .map((t) => ({ ...t, variables: [...t.variables] }));
  }

  async getTemplateById(
    id: string,
  ): Promise<NotificationTemplateRecord | null> {
    const found = this.templates.find((t) => t.id === id);
    return found ? { ...found, variables: [...found.variables] } : null;
  }

  async createTemplate(
    input: NotificationTemplateValues,
  ): Promise<NotificationTemplateRecord> {
    const variables = Array.from(
      new Set([
        ...extractTemplateVariables(input.subject),
        ...extractTemplateVariables(input.body),
      ]),
    );
    const created: NotificationTemplateRecord = {
      id: `TPL-${String(this.templates.length + 1).padStart(3, "0")}`,
      tenantId: "TEN-ACME-001",
      name: input.name.trim(),
      category: input.category,
      subject: input.subject.trim(),
      body: input.body.trim(),
      variables,
      isActive: input.isActive,
      version: 1,
      updatedAt: new Date().toISOString().slice(0, 10),
      updatedBy: "Elena Vance",
    };
    this.templates = [created, ...this.templates];

    auditLogsService.recordSimulatedEvent({
      actorId: "USR-001",
      actorName: "Elena Vance",
      actorEmail: "elena.vance@finflow.io",
      category: "settings",
      action: "notifications.template.created",
      targetType: "NotificationTemplate",
      targetId: created.id,
      targetLabel: created.name,
      summary: `Created notification template "${created.name}" v1 (simulated).`,
      metadata: { category: created.category },
    });

    return { ...created, variables: [...created.variables] };
  }

  async updateTemplate(
    id: string,
    input: NotificationTemplateValues,
  ): Promise<NotificationTemplateRecord> {
    const index = this.templates.findIndex((t) => t.id === id);
    if (index === -1) {
      throw new Error("Notification template not found.");
    }
    const current = this.templates[index];
    const variables = Array.from(
      new Set([
        ...extractTemplateVariables(input.subject),
        ...extractTemplateVariables(input.body),
      ]),
    );
    const updated: NotificationTemplateRecord = {
      ...current,
      name: input.name.trim(),
      category: input.category,
      subject: input.subject.trim(),
      body: input.body.trim(),
      variables,
      isActive: input.isActive,
      version: current.version + 1,
      updatedAt: new Date().toISOString().slice(0, 10),
      updatedBy: "Elena Vance",
    };
    this.templates[index] = updated;

    auditLogsService.recordSimulatedEvent({
      actorId: "USR-001",
      actorName: "Elena Vance",
      actorEmail: "elena.vance@finflow.io",
      category: "settings",
      action: "notifications.template.updated",
      targetType: "NotificationTemplate",
      targetId: updated.id,
      targetLabel: updated.name,
      summary: `Updated notification template "${updated.name}" to v${updated.version} (simulated).`,
      metadata: { version: String(updated.version) },
    });

    return { ...updated, variables: [...updated.variables] };
  }

  async listActivity(
    params?: NotificationActivityFilterParams,
  ): Promise<ActivityListResult> {
    const search = params?.search?.trim().toLowerCase() ?? "";
    const status = params?.status ?? "all";
    const channel = params?.channel ?? "all";
    const dateFrom = params?.dateFrom ?? "";
    const dateTo = params?.dateTo ?? "";
    const page = Math.max(1, params?.page ?? 1);
    const pageSize = Math.max(1, params?.pageSize ?? 10);

    const filtered = this.activity.filter((a) => {
      if (status !== "all" && a.deliveryStatus !== status) return false;
      if (channel !== "all" && a.channel !== channel) return false;
      const dateStr = a.createdAt.slice(0, 10);
      if (dateFrom && dateStr < dateFrom) return false;
      if (dateTo && dateStr > dateTo) return false;
      if (search) {
        const hay =
          `${a.id} ${a.notificationId} ${a.recipientEmail} ${a.eventType} ${a.failureReason ?? ""}`.toLowerCase();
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

  async retryActivity(id: string): Promise<NotificationActivityRecord> {
    const index = this.activity.findIndex((a) => a.id === id);
    if (index === -1) {
      throw new Error("Activity record not found.");
    }
    const existing = this.activity[index];
    if (existing.deliveryStatus !== "failed") {
      throw new Error("Only failed delivery attempts can be retried.");
    }

    const updated: NotificationActivityRecord = {
      ...existing,
      deliveryStatus: "sent",
      retryCount: existing.retryCount + 1,
      failureReason: undefined,
      lastAttemptAt: new Date().toISOString(),
    };
    this.activity[index] = updated;

    auditLogsService.recordSimulatedEvent({
      actorId: "USR-001",
      actorName: "Elena Vance",
      actorEmail: "elena.vance@finflow.io",
      category: "settings",
      action: "notifications.delivery.retried",
      targetType: "NotificationActivity",
      targetId: updated.id,
      targetLabel: updated.notificationId,
      summary: `Simulated delivery retry #${updated.retryCount} for ${updated.notificationId} (${updated.channel}).`,
      metadata: { retryCount: String(updated.retryCount) },
    });

    return { ...updated };
  }
}

export const notificationsService = new MockNotificationsService();
export { MockNotificationsService };
