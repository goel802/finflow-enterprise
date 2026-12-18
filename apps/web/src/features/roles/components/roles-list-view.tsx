"use client";

import * as React from "react";
import Link from "next/link";
import {
  Copy,
  Info,
  Lock,
  Pencil,
  Plus,
  Search,
  Shield,
  ShieldCheck,
  Trash2,
  Users,
} from "lucide-react";
import {
  useDeleteRole,
  useDuplicateRole,
  useRoles,
} from "../hooks/use-roles";
import type { RoleRecord } from "../types/roles.types";
import { ALL_PERMISSIONS } from "@/features/authorization/data/permissions.catalog";
import { usePermissions } from "@/features/authorization/hooks/use-permissions";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
} from "@/components/ui/card";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import { Input } from "@/components/ui/input";
import { Select } from "@/components/ui/select";
import { Skeleton } from "@/components/ui/skeleton";
import { EmptyState } from "@/components/shared/empty-state";
import { formatDate } from "@/lib/utils";

export function RolesListView() {
  const [search, setSearch] = React.useState("");
  const [typeFilter, setTypeFilter] = React.useState<"all" | "system" | "custom">(
    "all",
  );
  const [deleteTarget, setDeleteTarget] = React.useState<RoleRecord | null>(
    null,
  );
  const [feedback, setFeedback] = React.useState<{
    type: "success" | "error";
    message: string;
  } | null>(null);

  const { hasPermission } = usePermissions();
  const canManageRoles = hasPermission("roles.manage");

  const { data: allRoles = [] } = useRoles();
  const {
    data: filteredRoles = [],
    isLoading,
    isError,
  } = useRoles({ search, type: typeFilter });
  const duplicateRole = useDuplicateRole();
  const deleteRole = useDeleteRole();

  const kpis = React.useMemo(() => {
    const systemCount = allRoles.filter((r) => r.isSystemRole).length;
    const customCount = allRoles.length - systemCount;
    const assignedTotal = allRoles.reduce(
      (sum, r) => sum + r.assignedUserIds.length,
      0,
    );
    return {
      total: allRoles.length,
      systemCount,
      customCount,
      assignedTotal,
    };
  }, [allRoles]);

  const handleDuplicate = (role: RoleRecord) => {
    setFeedback(null);
    duplicateRole.mutate(role.id, {
      onSuccess: (created) => {
        setFeedback({
          type: "success",
          message: `Duplicated "${role.name}" into custom role "${created.name}" (simulated).`,
        });
      },
      onError: (err) => {
        setFeedback({
          type: "error",
          message:
            err instanceof Error ? err.message : "Failed to duplicate role.",
        });
      },
    });
  };

  const handleConfirmDelete = () => {
    if (!deleteTarget) return;
    setFeedback(null);
    deleteRole.mutate(deleteTarget.id, {
      onSuccess: () => {
        setFeedback({
          type: "success",
          message: `Deleted custom role "${deleteTarget.name}" from session memory.`,
        });
        setDeleteTarget(null);
      },
      onError: (err) => {
        setFeedback({
          type: "error",
          message:
            err instanceof Error ? err.message : "Unable to delete role.",
        });
        setDeleteTarget(null);
      },
    });
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-slate-900">
            Roles & Permissions
          </h1>
          <p className="mt-1 text-sm text-slate-500">
            Centralized RBAC role definitions, permission matrices, and user
            assignment counts.
          </p>
        </div>
        {canManageRoles && (
          <Link
            href="/roles/new"
            className="inline-flex h-10 items-center justify-center gap-2 rounded-lg bg-blue-600 px-4 text-sm font-medium text-white shadow-xs transition-colors hover:bg-blue-700"
          >
            <Plus className="h-4 w-4" />
            Create Custom Role
          </Link>
        )}
      </div>

      <div className="flex items-start gap-2.5 rounded-lg border border-blue-200 bg-blue-50/70 px-4 py-3 text-xs text-blue-900">
        <Info className="mt-0.5 h-4 w-4 shrink-0 text-blue-600" />
        <span>
          <strong>Simulated RBAC Governance:</strong> System roles are protected
          from deletion, and roles with assigned users cannot be deleted.
          Frontend permission checks are for UI visibility only; the Express
          backend must enforce every protected API operation independently.
        </span>
      </div>

      {feedback && (
        <div
          role="status"
          className={`rounded-lg border px-4 py-3 text-sm ${
            feedback.type === "success"
              ? "border-emerald-200 bg-emerald-50 text-emerald-900"
              : "border-red-200 bg-red-50 text-red-900"
          }`}
        >
          {feedback.message}
        </div>
      )}

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <Card>
          <CardContent className="flex items-center justify-between p-5">
            <div>
              <p className="text-xs font-medium uppercase tracking-wider text-slate-500">
                Total Roles
              </p>
              <p className="mt-1 text-2xl font-semibold text-slate-900">
                {kpis.total}
              </p>
            </div>
            <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-slate-100 text-slate-700">
              <Shield className="h-5 w-5" />
            </div>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="flex items-center justify-between p-5">
            <div>
              <p className="text-xs font-medium uppercase tracking-wider text-slate-500">
                System Roles
              </p>
              <p className="mt-1 text-2xl font-semibold text-slate-900">
                {kpis.systemCount}
              </p>
            </div>
            <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-blue-50 text-blue-600">
              <Lock className="h-5 w-5" />
            </div>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="flex items-center justify-between p-5">
            <div>
              <p className="text-xs font-medium uppercase tracking-wider text-slate-500">
                Custom Roles
              </p>
              <p className="mt-1 text-2xl font-semibold text-emerald-700">
                {kpis.customCount}
              </p>
            </div>
            <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-emerald-50 text-emerald-600">
              <ShieldCheck className="h-5 w-5" />
            </div>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="flex items-center justify-between p-5">
            <div>
              <p className="text-xs font-medium uppercase tracking-wider text-slate-500">
                Total Assignments
              </p>
              <p className="mt-1 text-2xl font-semibold text-slate-900">
                {kpis.assignedTotal}
              </p>
            </div>
            <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-slate-100 text-slate-700">
              <Users className="h-5 w-5" />
            </div>
          </CardContent>
        </Card>
      </div>

      <Card>
        <CardHeader className="border-b border-slate-100 pb-4">
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <div className="relative w-full sm:max-w-sm">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
              <Input
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search roles by name or description..."
                className="pl-9"
                aria-label="Search roles"
              />
            </div>
            <Select
              value={typeFilter}
              onChange={(e) =>
                setTypeFilter(e.target.value as "all" | "system" | "custom")
              }
              aria-label="Filter by role type"
              className="w-44"
            >
              <option value="all">All Role Types</option>
              <option value="system">System Roles</option>
              <option value="custom">Custom Roles</option>
            </Select>
          </div>
        </CardHeader>
        <CardContent className="pt-6">
          {isLoading ? (
            <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
              {Array.from({ length: 6 }).map((_, idx) => (
                <Skeleton key={idx} className="h-48 w-full" />
              ))}
            </div>
          ) : isError ? (
            <p className="text-center text-sm text-red-600">
              Failed to load roles.
            </p>
          ) : filteredRoles.length === 0 ? (
            <EmptyState
              icon={Shield}
              title="No roles match your filters"
              description="Reset the search or role type filter to view all configured roles."
              action={
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  onClick={() => {
                    setSearch("");
                    setTypeFilter("all");
                  }}
                >
                  Reset Filters
                </Button>
              }
            />
          ) : (
            <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
              {filteredRoles.map((role) => {
                const canDelete =
                  canManageRoles &&
                  !role.isSystemRole &&
                  role.assignedUserIds.length === 0;
                return (
                  <Card
                    key={role.id}
                    className="flex flex-col justify-between border-slate-200"
                  >
                    <CardHeader>
                      <div className="flex items-start justify-between gap-2">
                        <div>
                          <Link
                            href={`/roles/${role.id}`}
                            className="text-base font-semibold text-slate-900 hover:text-blue-600"
                          >
                            {role.name}
                          </Link>
                          <p className="font-mono text-[11px] text-slate-400">
                            {role.id}
                          </p>
                        </div>
                        {role.isSystemRole ? (
                          <Badge variant="navy">
                            <Lock className="mr-1 h-3 w-3" />
                            System
                          </Badge>
                        ) : (
                          <Badge variant="primary">Custom</Badge>
                        )}
                      </div>
                      <CardDescription className="pt-2">
                        {role.description}
                      </CardDescription>
                    </CardHeader>
                    <CardContent className="space-y-4">
                      <div className="grid grid-cols-2 gap-2 rounded-lg border border-slate-100 bg-slate-50 p-3 text-xs">
                        <div>
                          <span className="text-slate-500">Assigned Users</span>
                          <p className="mt-0.5 font-semibold text-slate-900">
                            {role.assignedUserIds.length}
                          </p>
                        </div>
                        <div>
                          <span className="text-slate-500">Permissions</span>
                          <p className="mt-0.5 font-semibold text-slate-900">
                            {role.permissions.length} / {ALL_PERMISSIONS.length}
                          </p>
                        </div>
                      </div>
                      <div className="flex items-center justify-between border-t border-slate-100 pt-3">
                        <span className="text-[11px] text-slate-400">
                          Updated {formatDate(role.updatedAt)}
                        </span>
                        <div className="flex items-center gap-1">
                          {canManageRoles && (
                            <>
                              <Button
                                type="button"
                                size="sm"
                                variant="ghost"
                                onClick={() => handleDuplicate(role)}
                                title="Duplicate role"
                                aria-label={`Duplicate ${role.name}`}
                              >
                                <Copy className="h-3.5 w-3.5" />
                              </Button>
                              <Link
                                href={`/roles/${role.id}/edit`}
                                className="inline-flex h-8 w-8 items-center justify-center rounded-md text-slate-600 hover:bg-slate-100 hover:text-slate-900"
                                title="Edit role"
                                aria-label={`Edit ${role.name}`}
                              >
                                <Pencil className="h-3.5 w-3.5" />
                              </Link>
                              <Button
                                type="button"
                                size="sm"
                                variant="ghost"
                                disabled={!canDelete}
                                onClick={() => setDeleteTarget(role)}
                                title={
                                  role.isSystemRole
                                    ? "System roles cannot be deleted"
                                    : role.assignedUserIds.length > 0
                                      ? "Reassign users before deleting"
                                      : "Delete custom role"
                                }
                                aria-label={`Delete ${role.name}`}
                              >
                                <Trash2
                                  className={`h-3.5 w-3.5 ${
                                    canDelete
                                      ? "text-red-600"
                                      : "text-slate-300"
                                  }`}
                                />
                              </Button>
                            </>
                          )}
                          <Link
                            href={`/roles/${role.id}`}
                            className="ml-1 rounded-md bg-blue-50 px-2.5 py-1.5 text-xs font-medium text-blue-700 hover:bg-blue-100"
                          >
                            View
                          </Link>
                        </div>
                      </div>
                    </CardContent>
                  </Card>
                );
              })}
            </div>
          )}
        </CardContent>
      </Card>

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        title="Delete Custom Role"
        description={`Are you sure you want to delete "${deleteTarget?.name ?? ""}"? This action cannot be undone in the current session.`}
        confirmLabel="Delete Role"
        variant="danger"
        isLoading={deleteRole.isPending}
        onConfirm={handleConfirmDelete}
        onCancel={() => setDeleteTarget(null)}
      />
    </div>
  );
}
