"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { invoiceKeys } from "@/features/invoices/hooks/use-invoices";
import { paymentService } from "../services/payment.service";
import type {
  RecordManualPaymentValues,
  RequestRefundValues,
} from "../schemas/payment.schema";
import type {
  PaymentDateRange,
  PaymentHistoryEventType,
  PaymentReconciliationStatus,
  PaymentReviewerRole,
  PaymentTransactionsParams,
} from "../types/payment.types";

export const paymentKeys = {
  all: ["payments"] as const,
  dashboard: (dateRange: PaymentDateRange) =>
    [...paymentKeys.all, "dashboard", dateRange] as const,
  transactions: (params: PaymentTransactionsParams) =>
    [...paymentKeys.all, "transactions", params] as const,
  transactionDetail: (id: string) =>
    [...paymentKeys.all, "transaction", id] as const,
  refunds: () => [...paymentKeys.all, "refunds"] as const,
  refundDetail: (id: string) => [...paymentKeys.all, "refund", id] as const,
  reconciliation: (status: PaymentReconciliationStatus | "all") =>
    [...paymentKeys.all, "reconciliation", status] as const,
  reconciliationDetail: (id: string) =>
    [...paymentKeys.all, "reconciliation-detail", id] as const,
  methods: () => [...paymentKeys.all, "methods"] as const,
  history: (event: PaymentHistoryEventType | "all") =>
    [...paymentKeys.all, "history", event] as const,
};

export function usePaymentDashboard(dateRange: PaymentDateRange) {
  return useQuery({
    queryKey: paymentKeys.dashboard(dateRange),
    queryFn: () => paymentService.getDashboard(dateRange),
  });
}

export function usePaymentTransactions(params: PaymentTransactionsParams) {
  return useQuery({
    queryKey: paymentKeys.transactions(params),
    queryFn: () => paymentService.listTransactions(params),
  });
}

export function usePaymentTransactionDetail(id: string) {
  return useQuery({
    queryKey: paymentKeys.transactionDetail(id),
    queryFn: () => paymentService.getTransactionById(id),
    enabled: Boolean(id),
  });
}

export function useRecordManualPayment() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (input: {
      values: RecordManualPaymentValues;
      actorName: string;
      confirmed: boolean;
    }) =>
      paymentService.recordManualPayment(
        input.values,
        input.actorName,
        input.confirmed
      ),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: paymentKeys.all });
      void queryClient.invalidateQueries({ queryKey: invoiceKeys.all });
    },
  });
}

export function useRetryPayment() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (input: {
      paymentId: string;
      idempotencyKey: string;
      actorName: string;
    }) =>
      paymentService.retryFailedPayment(
        input.paymentId,
        input.idempotencyKey,
        input.actorName
      ),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: paymentKeys.all });
    },
  });
}

export function useRefunds() {
  return useQuery({
    queryKey: paymentKeys.refunds(),
    queryFn: () => paymentService.listRefunds(),
  });
}

export function useRefundDetail(id: string) {
  return useQuery({
    queryKey: paymentKeys.refundDetail(id),
    queryFn: () => paymentService.getRefundById(id),
    enabled: Boolean(id),
  });
}

export function useRequestRefund(paymentId: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (input: { values: RequestRefundValues; actorName: string }) =>
      paymentService.requestRefund(paymentId, input.values, input.actorName),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: paymentKeys.all });
    },
  });
}

export function useApproveRefund() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (input: {
      refundId: string;
      actorName: string;
      actorRole: PaymentReviewerRole;
    }) =>
      paymentService.approveRefund(
        input.refundId,
        input.actorName,
        input.actorRole
      ),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: paymentKeys.all });
    },
  });
}

export function useRejectRefund() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (input: {
      refundId: string;
      actorName: string;
      actorRole: PaymentReviewerRole;
      reason: string;
    }) =>
      paymentService.rejectRefund(
        input.refundId,
        input.actorName,
        input.actorRole,
        input.reason
      ),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: paymentKeys.all });
    },
  });
}

export function useProcessRefund() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (input: {
      refundId: string;
      confirmed: boolean;
      actorName: string;
    }) =>
      paymentService.processApprovedRefund(
        input.refundId,
        input.confirmed,
        input.actorName
      ),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: paymentKeys.all });
    },
  });
}

export function usePaymentReconciliation(
  status: PaymentReconciliationStatus | "all" = "all"
) {
  return useQuery({
    queryKey: paymentKeys.reconciliation(status),
    queryFn: () => paymentService.listReconciliation(status),
  });
}

export function usePaymentReconciliationDetail(id: string) {
  return useQuery({
    queryKey: paymentKeys.reconciliationDetail(id),
    queryFn: () => paymentService.getReconciliationById(id),
    enabled: Boolean(id),
  });
}

export function useRunAutoReconciliation() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (actorName: string) =>
      paymentService.runAutoReconciliation(actorName),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: paymentKeys.all });
    },
  });
}

export function useManualMatchReconciliation() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (input: {
      reconciliationId: string;
      statementId: string;
      actorName: string;
    }) => paymentService.manualMatchReconciliation(input),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: paymentKeys.all });
    },
  });
}

export function usePaymentMethods() {
  return useQuery({
    queryKey: paymentKeys.methods(),
    queryFn: () => paymentService.listPaymentMethods(),
  });
}

export function useTogglePaymentMethod() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => paymentService.togglePaymentMethod(id),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: paymentKeys.methods() });
    },
  });
}

export function usePaymentHistory(
  event: PaymentHistoryEventType | "all" = "all"
) {
  return useQuery({
    queryKey: paymentKeys.history(event),
    queryFn: () => paymentService.listHistory(event),
  });
}
