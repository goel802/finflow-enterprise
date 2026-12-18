"use client";

import { useQuery } from "@tanstack/react-query";
import { auditLogsService } from "../services/audit-logs.service";
import type { AuditLogFilterParams } from "../types/audit-logs.types";

export const auditLogKeys = {
  all: ["audit-logs"] as const,
  list: (params?: AuditLogFilterParams) =>
    [...auditLogKeys.all, "list", params] as const,
  detail: (id: string) => [...auditLogKeys.all, "detail", id] as const,
};

export function useAuditLogs(params?: AuditLogFilterParams) {
  return useQuery({
    queryKey: auditLogKeys.list(params),
    queryFn: () => auditLogsService.listAuditLogs(params),
  });
}

export function useAuditLogDetail(id: string) {
  return useQuery({
    queryKey: auditLogKeys.detail(id),
    queryFn: () => auditLogsService.getAuditLogById(id),
    enabled: Boolean(id),
  });
}
