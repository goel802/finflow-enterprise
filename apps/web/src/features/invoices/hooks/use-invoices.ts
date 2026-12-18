"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { invoiceService } from "../services/invoice.service";
import type {
  InvoiceFormValues,
  RecordPaymentFormValues,
} from "../schemas/invoice.schema";
import type {
  FinanceApproverRole,
  InvoiceDateRange,
  InvoiceHistoryAction,
  InvoiceListParams,
} from "../types/invoice.types";

export const invoiceKeys = {
  all: ["invoices"] as const,
  dashboard: (dateRange: InvoiceDateRange) =>
    [...invoiceKeys.all, "dashboard", dateRange] as const,
  list: (params: InvoiceListParams) =>
    [...invoiceKeys.all, "list", params] as const,
  detail: (id: string) => [...invoiceKeys.all, "detail", id] as const,
  templates: () => [...invoiceKeys.all, "templates"] as const,
  recurring: () => [...invoiceKeys.all, "recurring"] as const,
  history: (action: InvoiceHistoryAction | "all") =>
    [...invoiceKeys.all, "history", action] as const,
};

export function useInvoiceDashboard(dateRange: InvoiceDateRange) {
  return useQuery({
    queryKey: invoiceKeys.dashboard(dateRange),
    queryFn: () => invoiceService.getDashboard(dateRange),
  });
}

export function useInvoices(params: InvoiceListParams) {
  return useQuery({
    queryKey: invoiceKeys.list(params),
    queryFn: () => invoiceService.listInvoices(params),
  });
}

export function useInvoiceDetail(id: string) {
  return useQuery({
    queryKey: invoiceKeys.detail(id),
    queryFn: () => invoiceService.getInvoiceById(id),
    enabled: Boolean(id),
  });
}

export function useCreateDraftInvoice() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (values: InvoiceFormValues) =>
      invoiceService.createDraftInvoice(values),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: invoiceKeys.all });
    },
  });
}

export function useUpdateDraftInvoice(id: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (values: InvoiceFormValues) =>
      invoiceService.updateDraftInvoice(id, values),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: invoiceKeys.all });
    },
  });
}

export function useDuplicateInvoice() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => invoiceService.duplicateInvoice(id),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: invoiceKeys.all });
    },
  });
}

export function useSubmitInvoiceForApproval(id: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (actorName: string) =>
      invoiceService.submitForApproval(id, actorName),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: invoiceKeys.all });
    },
  });
}

export function useApproveInvoice() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (input: {
      id: string;
      actorName: string;
      actorRole: FinanceApproverRole;
    }) =>
      invoiceService.approveInvoice(input.id, input.actorName, input.actorRole),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: invoiceKeys.all });
    },
  });
}

export function useRejectInvoice() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (input: {
      id: string;
      actorName: string;
      actorRole: FinanceApproverRole;
      reason: string;
    }) =>
      invoiceService.rejectInvoice(
        input.id,
        input.actorName,
        input.actorRole,
        input.reason
      ),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: invoiceKeys.all });
    },
  });
}

export function useIssueInvoice(id: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (actorName: string) => invoiceService.issueInvoice(id, actorName),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: invoiceKeys.all });
    },
  });
}

export function useCancelInvoice() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (input: { id: string; actorName: string; reason: string }) =>
      invoiceService.cancelInvoice(input.id, input.actorName, input.reason),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: invoiceKeys.all });
    },
  });
}

export function useVoidInvoice(id: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (input: { actorName: string; reason: string }) =>
      invoiceService.voidInvoice(id, input.actorName, input.reason),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: invoiceKeys.all });
    },
  });
}

export function useRecordInvoicePayment(invoiceId: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (input: {
      values: RecordPaymentFormValues;
      actorName: string;
      confirmed: boolean;
    }) =>
      invoiceService.recordPayment(
        invoiceId,
        input.values,
        input.actorName,
        input.confirmed
      ),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: invoiceKeys.all });
    },
  });
}

export function useReverseInvoicePayment(invoiceId: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (input: {
      paymentId: string;
      actorName: string;
      reason: string;
    }) =>
      invoiceService.reversePayment(
        invoiceId,
        input.paymentId,
        input.actorName,
        input.reason
      ),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: invoiceKeys.all });
    },
  });
}

export function useInvoiceTemplates() {
  return useQuery({
    queryKey: invoiceKeys.templates(),
    queryFn: () => invoiceService.listTemplates(),
  });
}

export function useRecurringInvoices() {
  return useQuery({
    queryKey: invoiceKeys.recurring(),
    queryFn: () => invoiceService.listRecurringSchedules(),
  });
}

export function useToggleRecurringInvoice() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => invoiceService.toggleRecurringSchedule(id),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: invoiceKeys.recurring() });
    },
  });
}

export function useSimulateRecurringGeneration() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (scheduleId: string) =>
      invoiceService.simulateRecurringGeneration(scheduleId),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: invoiceKeys.all });
    },
  });
}

export function useInvoiceHistory(action: InvoiceHistoryAction | "all" = "all") {
  return useQuery({
    queryKey: invoiceKeys.history(action),
    queryFn: () => invoiceService.listHistory(action),
  });
}
