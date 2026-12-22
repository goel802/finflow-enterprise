export type NotificationCategory =
  | "payouts"
  | "commissions"
  | "invoices"
  | "payments"
  | "partners"
  | "users"
  | "security"
  | "system";

export type NotificationPriority = "low" | "normal" | "high" | "critical";

export type NotificationDeliveryStatus =
  | "pending"
  | "processing"
  | "sent"
  | "delivered"
  | "failed"
  | "cancelled";

export type DeliveryChannel = "in_app" | "email";

export interface NotificationRecord {
  id: string;
  tenantId: string;
  recipientUserId: string;
  recipientName: string;
  title: string;
  message: string;
  category: NotificationCategory;
  priority: NotificationPriority;
  isRead: boolean;
  isArchived: boolean;
  createdAt: string;
  targetRoute: string;
  relatedEntityId?: string;
}

export interface NotificationFilterParams {
  recipientUserId?: string;
  includeAllRecipients?: boolean;
  search?: string;
  category?: NotificationCategory | "all";
  priority?: NotificationPriority | "all";
  readStatus?: "all" | "unread" | "read";
  includeArchived?: boolean;
  dateFrom?: string;
  dateTo?: string;
  sortBy?: "createdAt" | "priority";
  sortOrder?: "asc" | "desc";
  page?: number;
  pageSize?: number;
}

export interface NotificationPreferenceRule {
  eventType: string;
  label: string;
  category: NotificationCategory;
  description: string;
  mandatorySecurity: boolean;
  inAppEnabled: boolean;
  emailEnabled: boolean;
}

export interface NotificationPreferencesRecord {
  userId: string;
  tenantId: string;
  globalInAppEnabled: boolean;
  globalEmailEnabled: boolean;
  digestFrequency: "realtime" | "daily" | "weekly";
  rules: NotificationPreferenceRule[];
  updatedAt: string;
}

export interface NotificationTemplateRecord {
  id: string;
  tenantId: string;
  name: string;
  category: NotificationCategory;
  subject: string;
  body: string;
  variables: string[];
  isActive: boolean;
  version: number;
  updatedAt: string;
  updatedBy: string;
}

export interface NotificationActivityRecord {
  id: string;
  notificationId: string;
  tenantId: string;
  recipientUserId: string;
  recipientEmail: string;
  eventType: string;
  channel: DeliveryChannel;
  createdAt: string;
  deliveryStatus: NotificationDeliveryStatus;
  retryCount: number;
  failureReason?: string;
  lastAttemptAt: string;
}

export interface NotificationActivityFilterParams {
  search?: string;
  status?: NotificationDeliveryStatus | "all";
  channel?: DeliveryChannel | "all";
  dateFrom?: string;
  dateTo?: string;
  page?: number;
  pageSize?: number;
}
