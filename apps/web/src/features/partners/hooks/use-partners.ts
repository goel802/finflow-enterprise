"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { partnerService } from "../services/partner.service";
import type {
  CommissionRuleFormValues,
  PartnerEditFormValues,
  PartnerOnboardingFormValues,
} from "../schemas/partner.schema";
import type {
  DocumentReviewStatus,
  OperationalStatus,
  PartnerListParams,
  VerificationStatus,
} from "../types/partner.types";

export const partnerKeys = {
  all: ["partners"] as const,
  lists: () => [...partnerKeys.all, "list"] as const,
  list: (params: PartnerListParams) => [...partnerKeys.lists(), params] as const,
  details: () => [...partnerKeys.all, "detail"] as const,
  detail: (id: string) => [...partnerKeys.details(), id] as const,
};

export function usePartners(params: PartnerListParams) {
  return useQuery({
    queryKey: partnerKeys.list(params),
    queryFn: () => partnerService.listPartners(params),
  });
}

export function usePartnerDetail(id: string) {
  return useQuery({
    queryKey: partnerKeys.detail(id),
    queryFn: () => partnerService.getPartnerById(id),
    enabled: Boolean(id),
  });
}

export function useOnboardPartner() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (values: PartnerOnboardingFormValues) =>
      partnerService.onboardPartner(values),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: partnerKeys.lists() });
    },
  });
}

export function useUpdatePartner(id: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (values: PartnerEditFormValues) =>
      partnerService.updatePartner(id, values),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: partnerKeys.lists() });
      void queryClient.invalidateQueries({ queryKey: partnerKeys.detail(id) });
    },
  });
}

export function useReviewDocument(partnerId: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (input: {
      documentId: string;
      decision: Exclude<DocumentReviewStatus, "not_submitted" | "pending_review">;
      reason?: string;
    }) =>
      partnerService.reviewDocument(
        partnerId,
        input.documentId,
        input.decision,
        input.reason
      ),
    onSuccess: () => {
      void queryClient.invalidateQueries({
        queryKey: partnerKeys.detail(partnerId),
      });
    },
  });
}

export function useUpdateVerificationStatus(partnerId: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (input: { status: VerificationStatus; reason?: string }) =>
      partnerService.updateVerificationStatus(
        partnerId,
        input.status,
        input.reason
      ),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: partnerKeys.lists() });
      void queryClient.invalidateQueries({
        queryKey: partnerKeys.detail(partnerId),
      });
    },
  });
}

export function useUpdateOperationalStatus(partnerId: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (input: { status: OperationalStatus; reason: string }) =>
      partnerService.updateOperationalStatus(
        partnerId,
        input.status,
        input.reason
      ),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: partnerKeys.lists() });
      void queryClient.invalidateQueries({
        queryKey: partnerKeys.detail(partnerId),
      });
    },
  });
}

export function useCreateCommissionRule(partnerId: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (values: CommissionRuleFormValues) =>
      partnerService.createCommissionRule(partnerId, values),
    onSuccess: () => {
      void queryClient.invalidateQueries({
        queryKey: partnerKeys.detail(partnerId),
      });
    },
  });
}

export function useUpdateCommissionRule(partnerId: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (input: { ruleId: string; values: CommissionRuleFormValues }) =>
      partnerService.updateCommissionRule(
        partnerId,
        input.ruleId,
        input.values
      ),
    onSuccess: () => {
      void queryClient.invalidateQueries({
        queryKey: partnerKeys.detail(partnerId),
      });
    },
  });
}

export function useToggleCommissionRule(partnerId: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (input: { ruleId: string; nextStatus: "active" | "inactive" }) =>
      partnerService.toggleCommissionRuleStatus(
        partnerId,
        input.ruleId,
        input.nextStatus
      ),
    onSuccess: () => {
      void queryClient.invalidateQueries({
        queryKey: partnerKeys.detail(partnerId),
      });
    },
  });
}
