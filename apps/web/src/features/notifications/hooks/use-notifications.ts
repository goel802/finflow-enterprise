"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { auditLogKeys } from "@/features/audit-logs/hooks/use-audit-logs";
import { notificationsService } from "../services/notifications.service";
import type { NotificationTemplateValues } from "../schemas/notifications.schema";
import type {
  NotificationActivityFilterParams,
  NotificationFilterParams,
  NotificationPreferencesRecord,
} from "../types/notifications.types";

export const notificationKeys = {
  all: ["notifications"] as const,
  list: (params?: NotificationFilterParams) =>
    [...notificationKeys.all, "list", params] as const,
  unreadCount: () => [...notificationKeys.all, "unread-count"] as const,
  preferences: () => [...notificationKeys.all, "preferences"] as const,
  templates: (search?: string) =>
    [...notificationKeys.all, "templates", search] as const,
  templateDetail: (id: string) =>
    [...notificationKeys.all, "template", id] as const,
  activity: (params?: NotificationActivityFilterParams) =>
    [...notificationKeys.all, "activity", params] as const,
};

export function useNotificationsList(params?: NotificationFilterParams) {
  return useQuery({
    queryKey: notificationKeys.list(params),
    queryFn: () => notificationsService.listNotifications(params),
  });
}

export function useUnreadNotificationCount() {
  return useQuery({
    queryKey: notificationKeys.unreadCount(),
    queryFn: () => notificationsService.getUnreadCount("USR-001"),
  });
}

export function useMarkNotificationRead() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => notificationsService.markAsRead(id),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: notificationKeys.all });
    },
  });
}

export function useMarkAllNotificationsRead() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: () => notificationsService.markAllAsRead("USR-001"),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: notificationKeys.all });
    },
  });
}

export function useArchiveNotification() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => notificationsService.archiveNotification(id),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: notificationKeys.all });
    },
  });
}

export function useDeleteNotification() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => notificationsService.deleteNotification(id),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: notificationKeys.all });
    },
  });
}

export function useNotificationPreferences() {
  return useQuery({
    queryKey: notificationKeys.preferences(),
    queryFn: () => notificationsService.getPreferences(),
  });
}

export function useUpdateNotificationPreferences() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (
      input: Pick<
        NotificationPreferencesRecord,
        "globalInAppEnabled" | "globalEmailEnabled" | "digestFrequency" | "rules"
      >,
    ) => notificationsService.updatePreferences("USR-001", input),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: notificationKeys.preferences() });
      void qc.invalidateQueries({ queryKey: auditLogKeys.all });
    },
  });
}

export function useResetNotificationPreferences() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: () => notificationsService.resetPreferences(),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: notificationKeys.preferences() });
    },
  });
}

export function useNotificationTemplates(search?: string) {
  return useQuery({
    queryKey: notificationKeys.templates(search),
    queryFn: () => notificationsService.listTemplates(search),
  });
}

export function useNotificationTemplateDetail(id: string) {
  return useQuery({
    queryKey: notificationKeys.templateDetail(id),
    queryFn: () => notificationsService.getTemplateById(id),
    enabled: Boolean(id),
  });
}

export function useCreateNotificationTemplate() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (input: NotificationTemplateValues) =>
      notificationsService.createTemplate(input),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: notificationKeys.all });
      void qc.invalidateQueries({ queryKey: auditLogKeys.all });
    },
  });
}

export function useUpdateNotificationTemplate(id: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (input: NotificationTemplateValues) =>
      notificationsService.updateTemplate(id, input),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: notificationKeys.all });
      void qc.invalidateQueries({ queryKey: auditLogKeys.all });
    },
  });
}

export function useNotificationActivity(
  params?: NotificationActivityFilterParams,
) {
  return useQuery({
    queryKey: notificationKeys.activity(params),
    queryFn: () => notificationsService.listActivity(params),
  });
}

export function useRetryNotificationActivity() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => notificationsService.retryActivity(id),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: notificationKeys.all });
      void qc.invalidateQueries({ queryKey: auditLogKeys.all });
    },
  });
}
