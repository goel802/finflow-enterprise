"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { payoutService, type CreateBatchInput } from "../services/payout.service";
import type {
  FinanceRole,
  PayoutDateRange,
  PayoutHistoryEventType,
  PayoutRecordsParams,
  ReconciliationStatus,
} from "../types/payout.types";

export const payoutKeys = {
  all: ["payouts"] as const,
  dashboard: (dateRange: PayoutDateRange) =>
    [...payoutKeys.all, "dashboard", dateRange] as const,
  records: (params: PayoutRecordsParams) =>
    [...payoutKeys.all, "records", params] as const,
  recordDetail: (id: string) => [...payoutKeys.all, "record", id] as const,
  candidates: () => [...payoutKeys.all, "candidates"] as const,
  batches: () => [...payoutKeys.all, "batches"] as const,
  batchDetail: (id: string) => [...payoutKeys.all, "batch", id] as const,
  reconciliation: (status: ReconciliationStatus | "all") =>
    [...payoutKeys.all, "reconciliation", status] as const,
  history: (event: PayoutHistoryEventType | "all") =>
    [...payoutKeys.all, "history", event] as const,
};

export function usePayoutDashboard(dateRange: PayoutDateRange) {
  return useQuery({
    queryKey: payoutKeys.dashboard(dateRange),
    queryFn: () => payoutService.getDashboard(dateRange),
  });
}

export function usePayoutRecords(params: PayoutRecordsParams) {
  return useQuery({
    queryKey: payoutKeys.records(params),
    queryFn: () => payoutService.listRecords(params),
  });
}

export function usePayoutRecordDetail(id: string) {
  return useQuery({
    queryKey: payoutKeys.recordDetail(id),
    queryFn: () => payoutService.getRecordById(id),
    enabled: Boolean(id),
  });
}

export function useRetryPayout() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (input: { payoutId: string; idempotencyKey: string }) =>
      payoutService.retryFailedPayout(input.payoutId, input.idempotencyKey),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: payoutKeys.all });
    },
  });
}

export function useReversePayout() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (input: { payoutId: string; reason: string }) =>
      payoutService.reversePayout(input.payoutId, input.reason),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: payoutKeys.all });
    },
  });
}

export function useEligibleCommissionCandidates() {
  return useQuery({
    queryKey: payoutKeys.candidates(),
    queryFn: () => payoutService.listEligibleCandidates(),
  });
}

export function usePayoutBatches() {
  return useQuery({
    queryKey: payoutKeys.batches(),
    queryFn: () => payoutService.listBatches(),
  });
}

export function usePayoutBatchDetail(id: string) {
  return useQuery({
    queryKey: payoutKeys.batchDetail(id),
    queryFn: () => payoutService.getBatchById(id),
    enabled: Boolean(id),
  });
}

export function useCreatePayoutBatch() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (input: CreateBatchInput) => payoutService.createBatch(input),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: payoutKeys.all });
    },
  });
}

export function useApproveBatch() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (input: {
      batchId: string;
      actorName: string;
      actorRole: FinanceRole;
    }) =>
      payoutService.approveBatch(
        input.batchId,
        input.actorName,
        input.actorRole
      ),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: payoutKeys.all });
    },
  });
}

export function useRejectBatch() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (input: {
      batchId: string;
      actorName: string;
      actorRole: FinanceRole;
      reason: string;
    }) =>
      payoutService.rejectBatch(
        input.batchId,
        input.actorName,
        input.actorRole,
        input.reason
      ),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: payoutKeys.all });
    },
  });
}

export function useProcessBatch() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (input: { batchId: string; idempotencyKey: string }) =>
      payoutService.processApprovedBatch(input.batchId, input.idempotencyKey),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: payoutKeys.all });
    },
  });
}

export function useReconciliationList(
  status: ReconciliationStatus | "all" = "all"
) {
  return useQuery({
    queryKey: payoutKeys.reconciliation(status),
    queryFn: () => payoutService.listReconciliation(status),
  });
}

export function useReconcileItem() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (input: {
      reconciliationId: string;
      actualAmount: number;
      actorName: string;
    }) =>
      payoutService.reconcileItem(
        input.reconciliationId,
        input.actualAmount,
        input.actorName
      ),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: payoutKeys.all });
    },
  });
}

export function usePayoutHistory(event: PayoutHistoryEventType | "all" = "all") {
  return useQuery({
    queryKey: payoutKeys.history(event),
    queryFn: () => payoutService.listHistory(event),
  });
}
