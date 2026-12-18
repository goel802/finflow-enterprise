"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { roleKeys } from "@/features/roles/hooks/use-roles";
import { usersService } from "../services/users.service";
import type {
  InviteUserWizardInput,
  UpdateUserInput,
  UserFilterParams,
  UserStatus,
} from "../types/users.types";

export const userKeys = {
  all: ["users"] as const,
  list: (params?: UserFilterParams) => [...userKeys.all, "list", params] as const,
  detail: (id: string) => [...userKeys.all, "detail", id] as const,
  activity: (id: string) => [...userKeys.all, "activity", id] as const,
  invitations: () => [...userKeys.all, "invitations"] as const,
};

export function useUsers(params?: UserFilterParams) {
  return useQuery({
    queryKey: userKeys.list(params),
    queryFn: () => usersService.listUsers(params),
  });
}

export function useUserDetail(id: string) {
  return useQuery({
    queryKey: userKeys.detail(id),
    queryFn: () => usersService.getUserById(id),
    enabled: Boolean(id),
  });
}

export function useUserActivity(id: string) {
  return useQuery({
    queryKey: userKeys.activity(id),
    queryFn: () => usersService.getUserActivity(id),
    enabled: Boolean(id),
  });
}

export function useUpdateUser(id: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (input: UpdateUserInput) => usersService.updateUser(id, input),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: userKeys.all });
      void qc.invalidateQueries({ queryKey: roleKeys.all });
    },
  });
}

export function useUpdateUserStatus() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (input: { id: string; status: UserStatus; reason?: string }) =>
      usersService.updateUserStatus(input.id, input.status, input.reason),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: userKeys.all });
    },
  });
}

export function useInvitations() {
  return useQuery({
    queryKey: userKeys.invitations(),
    queryFn: () => usersService.listInvitations(),
  });
}

export function useCreateInvitation() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (input: InviteUserWizardInput) =>
      usersService.createInvitation(input),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: userKeys.invitations() });
    },
  });
}

export function useResendInvitation() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => usersService.resendInvitation(id),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: userKeys.invitations() });
    },
  });
}

export function useRevokeInvitation() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => usersService.revokeInvitation(id),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: userKeys.invitations() });
    },
  });
}
