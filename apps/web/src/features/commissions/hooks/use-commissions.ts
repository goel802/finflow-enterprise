"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { commissionService } from "../services/commission.service";
import type { CommissionRuleFormValues } from "../schemas/commission.schema";
import type {
  CalculationStatus,
  CommissionCalculationsParams,
  CommissionDateRange,
  CommissionHistoryAction,
  CommissionRulesParams,
} from "../types/commission.types";

export const commissionKeys = {
  all: ["commissions"] as const,
  dashboard: (dateRange: CommissionDateRange) =>
    [...commissionKeys.all, "dashboard", dateRange] as const,
  rules: (params: CommissionRulesParams) =>
    [...commissionKeys.all, "rules", params] as const,
  ruleDetail: (id: string) =>
    [...commissionKeys.all, "rule", id] as const,
  calculations: (params: CommissionCalculationsParams) =>
    [...commissionKeys.all, "calculations", params] as const,
  calculationDetail: (id: string) =>
    [...commissionKeys.all, "calculation", id] as const,
  history: (action: CommissionHistoryAction | "all") =>
    [...commissionKeys.all, "history", action] as const,
};

export function useCommissionDashboard(dateRange: CommissionDateRange) {
  return useQuery({
    queryKey: commissionKeys.dashboard(dateRange),
    queryFn: () => commissionService.getDashboard(dateRange),
  });
}

export function useCommissionRules(params: CommissionRulesParams) {
  return useQuery({
    queryKey: commissionKeys.rules(params),
    queryFn: () => commissionService.listRules(params),
  });
}

export function useCommissionRuleDetail(id: string) {
  return useQuery({
    queryKey: commissionKeys.ruleDetail(id),
    queryFn: () => commissionService.getRuleById(id),
    enabled: Boolean(id),
  });
}

export function useCreateCommissionRule() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (values: CommissionRuleFormValues) =>
      commissionService.createRule(values),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: commissionKeys.all });
    },
  });
}

export function useUpdateCommissionRule(id: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (values: CommissionRuleFormValues) =>
      commissionService.updateRule(id, values),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: commissionKeys.all });
    },
  });
}

export function useDeactivateCommissionRule() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => commissionService.deactivateRule(id),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: commissionKeys.all });
    },
  });
}

export function useCommissionCalculations(
  params: CommissionCalculationsParams
) {
  return useQuery({
    queryKey: commissionKeys.calculations(params),
    queryFn: () => commissionService.listCalculations(params),
  });
}

export function useCommissionCalculationDetail(id: string) {
  return useQuery({
    queryKey: commissionKeys.calculationDetail(id),
    queryFn: () => commissionService.getCalculationById(id),
    enabled: Boolean(id),
  });
}

export function useUpdateCalculationStatus(id: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (input: {
      nextStatus: Extract<CalculationStatus, "approved" | "rejected" | "reversed">;
      reason?: string;
    }) =>
      commissionService.updateCalculationStatus(
        id,
        input.nextStatus,
        input.reason
      ),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: commissionKeys.all });
    },
  });
}

export function useCommissionHistory(
  action: CommissionHistoryAction | "all" = "all"
) {
  return useQuery({
    queryKey: commissionKeys.history(action),
    queryFn: () => commissionService.listHistory(action),
  });
}
