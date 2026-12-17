"use client";

import { useQuery } from "@tanstack/react-query";
import {
  fetchDashboardSummary,
  fetchNotifications,
} from "../services/dashboard.service";
import type { DashboardPeriod, DateRangePreset } from "@/types/dashboard";

export const dashboardKeys = {
  all: ["dashboard"] as const,
  summary: (period: DashboardPeriod, dateRange: DateRangePreset) =>
    ["dashboard", "summary", period, dateRange] as const,
  notifications: ["dashboard", "notifications"] as const,
};

export function useDashboardSummary(
  period: DashboardPeriod,
  dateRange: DateRangePreset
) {
  return useQuery({
    queryKey: dashboardKeys.summary(period, dateRange),
    queryFn: () => fetchDashboardSummary({ period, dateRange }),
  });
}

export function useNotifications() {
  return useQuery({
    queryKey: dashboardKeys.notifications,
    queryFn: fetchNotifications,
  });
}
