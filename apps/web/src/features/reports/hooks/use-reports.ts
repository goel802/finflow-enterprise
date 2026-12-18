"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { reportService } from "../services/report.service";
import type {
  CustomReportFormValues,
  ScheduledReportFormValues,
} from "../schemas/report.schema";
import type {
  CustomReportConfiguration,
  ReportFilterParams,
} from "../types/report.types";

export const reportKeys = {
  all: ["reports"] as const,
  executive: (filters: ReportFilterParams) =>
    [...reportKeys.all, "executive", filters] as const,
  financial: (filters: ReportFilterParams) =>
    [...reportKeys.all, "financial", filters] as const,
  invoices: (filters: ReportFilterParams) =>
    [...reportKeys.all, "invoices", filters] as const,
  commissionsPayouts: () => [...reportKeys.all, "commissions-payouts"] as const,
  partners: () => [...reportKeys.all, "partners"] as const,
  customers: () => [...reportKeys.all, "customers"] as const,
  preview: (config: CustomReportConfiguration) =>
    [...reportKeys.all, "preview", config] as const,
  saved: (search: string) => [...reportKeys.all, "saved", search] as const,
  savedDetail: (id: string) => [...reportKeys.all, "saved-detail", id] as const,
  scheduled: () => [...reportKeys.all, "scheduled"] as const,
};

export function useExecutiveAnalytics(filters: ReportFilterParams) {
  return useQuery({
    queryKey: reportKeys.executive(filters),
    queryFn: () => reportService.getExecutiveAnalytics(filters),
  });
}

export function useFinancialReport(filters: ReportFilterParams) {
  return useQuery({
    queryKey: reportKeys.financial(filters),
    queryFn: () => reportService.getFinancialReport(filters),
  });
}

export function useInvoiceReport(filters: ReportFilterParams) {
  return useQuery({
    queryKey: reportKeys.invoices(filters),
    queryFn: () => reportService.getInvoiceReport(filters),
  });
}

export function useCommissionPayoutReport() {
  return useQuery({
    queryKey: reportKeys.commissionsPayouts(),
    queryFn: () => reportService.getCommissionPayoutReport(),
  });
}

export function usePartnerPerformanceReport() {
  return useQuery({
    queryKey: reportKeys.partners(),
    queryFn: () => reportService.getPartnerPerformanceReport(),
  });
}

export function useCustomerAnalyticsReport() {
  return useQuery({
    queryKey: reportKeys.customers(),
    queryFn: () => reportService.getCustomerAnalyticsReport(),
  });
}

export function useCustomReportPreview(config: CustomReportConfiguration) {
  return useQuery({
    queryKey: reportKeys.preview(config),
    queryFn: () => reportService.runCustomReportPreview(config),
  });
}

export function useSavedReports(search = "") {
  return useQuery({
    queryKey: reportKeys.saved(search),
    queryFn: () => reportService.listSavedReports(search),
  });
}

export function useSavedReportDetail(id: string) {
  return useQuery({
    queryKey: reportKeys.savedDetail(id),
    queryFn: () => reportService.getSavedReportById(id),
    enabled: Boolean(id),
  });
}

export function useSaveReport() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (values: CustomReportFormValues) =>
      reportService.saveReport(values),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: reportKeys.all });
    },
  });
}

export function useDuplicateSavedReport() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => reportService.duplicateSavedReport(id),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: reportKeys.all });
    },
  });
}

export function useDeleteSavedReport() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => reportService.deleteSavedReport(id),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: reportKeys.all });
    },
  });
}

export function useScheduledReports() {
  return useQuery({
    queryKey: reportKeys.scheduled(),
    queryFn: () => reportService.listScheduledReports(),
  });
}

export function useCreateScheduledReport() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (values: ScheduledReportFormValues) =>
      reportService.createScheduledReport(values),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: reportKeys.scheduled() });
    },
  });
}

export function useToggleScheduledReport() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => reportService.toggleScheduledReport(id),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: reportKeys.scheduled() });
    },
  });
}

export function useDeleteScheduledReport() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => reportService.deleteScheduledReport(id),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: reportKeys.scheduled() });
    },
  });
}
