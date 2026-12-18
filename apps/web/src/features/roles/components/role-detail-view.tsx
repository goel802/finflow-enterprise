"use client";

import * as React from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ArrowLeft, Copy, Info, Lock, Pencil, Trash2 } from "lucide-react";
import {
  useDeleteRole,
  useDuplicateRole,
  useRoleDetail,
} from "../hooks/use-roles";
import { PermissionMatrix } from "./permission-matrix";
import { usePermissions } from "@/features/authorization/hooks/use-permissions";
import { summarizePermissions } from "@/features/authorization/utils/permissions";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import { Skeleton } from "@/components/ui/skeleton";
import { formatDate } from "@/lib/utils";

interface RoleDetailViewProps {
  roleId: string;
}

export function RoleDetailView({ roleId }: RoleDetailViewProps) {
  const router = useRouter();
  const { data: role, isLoading, isError } = useRoleDetail(roleId);
  const duplicateRole = useDuplicateRole();
  const deleteRole = useDeleteRole();
  const { hasPermission } = usePermissions();
  const canManageRoles = hasPermission("roles.manage");

  const [confirmDelete, setConfirmDelete] = React.useState(false);
  const [feedback, setFeedback] = React.useState<string | null>(null);

  if (isLoading) {
    return (
      <div className="space-y-4">
        <Skeleton className="h-8 w-56" />
        <Skeleton className="h-96 w-full" />
      </div>
    );
  }

  if (isError || !role) {
    return (
      <Card>
        <CardContent className="p-8 text-center">
          <p className="text-sm font-medium text-slate-900">Role not found.</p>
          <Link
            href="/roles"
            className="mt-3 inline-flex items-center gap-1.5 text-sm font-medium text-blue-600 hover:underline"
          >
            <ArrowLeft className="h-4 w-4" />
            Back to Roles
          </Link>
        </CardContent>
      </Card>
    );
  }

  const summary = summarizePermissions(role.permissions);
  const canDelete =
    canManageRoles && !role.isSystemRole && role.assignedUserIds.length === 0;

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <Link
            href="/roles"
            className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-500 hover:text-slate-800"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            Back to Roles
          </Link>
          <div className="mt-2 flex flex-wrap items-center gap-3">
            <h1 className="text-2xl font-semibold tracking-tight text-slate-900">
              {role.name}
            </h1>
            {role.isSystemRole ? (
              <Badge variant="navy">
                <Lock className="mr-1 h-3 w-3" />
                System Role
              </Badge>
            ) : (
              <Badge variant="primary">Custom Role</Badge>
            )}
          </div>
          <p className="mt-1 text-sm text-slate-500">
            {role.id} • Updated {formatDate(role.updatedAt)}
          </p>
        </div>

        {canManageRoles && (
          <div className="flex flex-wrap items-center gap-2">
            <Button
              type="button"
              variant="outline"
              disabled={duplicateRole.isPending}
              onClick={() => {
                duplicateRole.mutate(role.id, {
                  onSuccess: (created) => {
                    router.push(`/roles/${created.id}`);
                  },
                });
              }}
            >
              <Copy className="h-4 w-4" />
              Duplicate
            </Button>
            <Link
              href={`/roles/${role.id}/edit`}
              className="inline-flex h-10 items-center justify-center gap-2 rounded-lg bg-blue-600 px-4 text-sm font-medium text-white shadow-xs hover:bg-blue-700"
            >
              <Pencil className="h-4 w-4" />
              Edit Role
            </Link>
            {canDelete && (
              <Button
                type="button"
                variant="danger"
                onClick={() => setConfirmDelete(true)}
              >
                <Trash2 className="h-4 w-4" />
                Delete
              </Button>
            )}
          </div>
        )}
      </div>

      <div className="flex items-start gap-2.5 rounded-lg border border-blue-200 bg-blue-50/70 px-4 py-3 text-xs text-blue-900">
        <Info className="mt-0.5 h-4 w-4 shrink-0 text-blue-600" />
        <span>
          {role.description} Frontend RBAC definitions are simulated; the
          Express backend must enforce authorization independently.
        </span>
      </div>

      {feedback && (
        <div
          role="alert"
          className="rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-900"
        >
          {feedback}
        </div>
      )}

      <div className="grid gap-4 sm:grid-cols-3">
        <Card>
          <CardContent className="p-5">
            <p className="text-xs font-medium uppercase tracking-wider text-slate-500">
              Granted Permissions
            </p>
            <p className="mt-1 text-2xl font-semibold text-slate-900">
              {summary.totalGranted} / {summary.totalAvailable}
            </p>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="p-5">
            <p className="text-xs font-medium uppercase tracking-wider text-slate-500">
              Assigned Users
            </p>
            <p className="mt-1 text-2xl font-semibold text-slate-900">
              {role.assignedUserIds.length}
            </p>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="p-5">
            <p className="text-xs font-medium uppercase tracking-wider text-slate-500">
              Deletion Protection
            </p>
            <p className="mt-1 text-sm font-medium text-slate-700">
              {role.isSystemRole
                ? "Protected (System Role)"
                : role.assignedUserIds.length > 0
                  ? "Blocked (Users Assigned)"
                  : "Eligible for Deletion"}
            </p>
          </CardContent>
        </Card>
      </div>

      <Card>
        <CardHeader>
          <CardTitle>Effective Permission Matrix</CardTitle>
          <CardDescription>
            Read-only view of granted permissions. Click Edit Role to modify.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <PermissionMatrix value={role.permissions} readOnly />
        </CardContent>
      </Card>

      <ConfirmDialog
        open={confirmDelete}
        title="Delete Custom Role"
        description={`Are you sure you want to delete "${role.name}"?`}
        confirmLabel="Delete Role"
        variant="danger"
        isLoading={deleteRole.isPending}
        onConfirm={() => {
          deleteRole.mutate(role.id, {
            onSuccess: () => router.push("/roles"),
            onError: (err) => {
              setFeedback(
                err instanceof Error ? err.message : "Failed to delete role.",
              );
              setConfirmDelete(false);
            },
          });
        }}
        onCancel={() => setConfirmDelete(false)}
      />
    </div>
  );
}
