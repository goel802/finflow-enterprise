"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { rolesService } from "../services/roles.service";
import type { CreateRoleInput, UpdateRoleInput } from "../types/roles.types";

export const roleKeys = {
  all: ["roles"] as const,
  list: (params?: { search?: string; type?: "all" | "system" | "custom" }) =>
    [...roleKeys.all, "list", params] as const,
  detail: (id: string) => [...roleKeys.all, "detail", id] as const,
};

export function useRoles(params?: {
  search?: string;
  type?: "all" | "system" | "custom";
}) {
  return useQuery({
    queryKey: roleKeys.list(params),
    queryFn: () => rolesService.listRoles(params),
  });
}

export function useRoleDetail(id: string) {
  return useQuery({
    queryKey: roleKeys.detail(id),
    queryFn: () => rolesService.getRoleById(id),
    enabled: Boolean(id),
  });
}

export function useCreateRole() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (input: CreateRoleInput) => rolesService.createRole(input),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: roleKeys.all });
    },
  });
}

export function useUpdateRole(id: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (input: UpdateRoleInput) => rolesService.updateRole(id, input),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: roleKeys.all });
    },
  });
}

export function useDuplicateRole() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => rolesService.duplicateRole(id),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: roleKeys.all });
    },
  });
}

export function useDeleteRole() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => rolesService.deleteRole(id),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: roleKeys.all });
    },
  });
}
