"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { auditLogKeys } from "@/features/audit-logs/hooks/use-audit-logs";
import { settingsService } from "../services/settings.service";
import type {
  FinancialPreferencesValues,
  GeneralPreferencesValues,
  NotificationPreferencesValues,
  OrganizationProfileValues,
  SecuritySettingsValues,
} from "../schemas/settings.schema";

export const settingsKeys = {
  all: ["settings"] as const,
};

export function useSettingsBundle() {
  return useQuery({
    queryKey: settingsKeys.all,
    queryFn: () => settingsService.getSettings(),
  });
}

export function useUpdateOrganizationProfile() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (v: OrganizationProfileValues) =>
      settingsService.updateOrganizationProfile(v),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: settingsKeys.all });
      void qc.invalidateQueries({ queryKey: auditLogKeys.all });
    },
  });
}

export function useUpdateGeneralPreferences() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (v: GeneralPreferencesValues) =>
      settingsService.updateGeneralPreferences(v),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: settingsKeys.all });
      void qc.invalidateQueries({ queryKey: auditLogKeys.all });
    },
  });
}

export function useUpdateSecuritySettings() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (v: SecuritySettingsValues) =>
      settingsService.updateSecuritySettings(v),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: settingsKeys.all });
      void qc.invalidateQueries({ queryKey: auditLogKeys.all });
    },
  });
}

export function useUpdateNotificationPreferences() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (v: NotificationPreferencesValues) =>
      settingsService.updateNotificationPreferences(v),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: settingsKeys.all });
      void qc.invalidateQueries({ queryKey: auditLogKeys.all });
    },
  });
}

export function useUpdateFinancialPreferences() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (v: FinancialPreferencesValues) =>
      settingsService.updateFinancialPreferences(v),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: settingsKeys.all });
      void qc.invalidateQueries({ queryKey: auditLogKeys.all });
    },
  });
}
