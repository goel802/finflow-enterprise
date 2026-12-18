"use client";

import * as React from "react";
import Link from "next/link";
import { ArrowLeft, Info, Pencil, ShieldCheck } from "lucide-react";
import {
  useUpdateUserStatus,
  useUserActivity,
  useUserDetail,
} from "../hooks/use-users";
import { USER_STATUS_LABELS } from "../data/users.mock";
import type { UserStatus } from "../types/users.types";
import { usePermissions } from "@/features/authorization/hooks/use-permissions";
import { PermissionMatrix } from "@/features/roles/components/permission-matrix";
import { useRoleDetail } from "@/features/roles/hooks/use-roles";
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
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Skeleton } from "@/components/ui/skeleton";
import { formatDate } from "@/lib/utils";

const STATUS_BADGE: Record<UserStatus, "success" | "default" | "danger"> = {
  active: "success",
  inactive: "default",
  suspended: "danger",
};

export function UserDetailView({ userId }: { userId: string }) {
  const { data: user, isLoading, isError } = useUserDetail(userId);
  const { data: activity = [] } = useUserActivity(userId);
  const { data: role } = useRoleDetail(user?.roleId ?? "");
  const updateStatus = useUpdateUserStatus();
  const { hasPermission } = usePermissions();
  const canManage = hasPermission("users.manage");

  const [pendingStatus, setPendingStatus] = React.useState<UserStatus | null>(
    null,
  );
  const [suspendReason, setSuspendReason] = React.useState("");
  const [feedback, setFeedback] = React.useState<{
    type: "success" | "error";
    message: string;
  } | null>(null);

  if (isLoading) {
    return (
      <div className="space-y-4">
        <Skeleton className="h-8 w-56" />
        <Skeleton className="h-64 w-full" />
      </div>
    );
  }

  if (isError || !user) {
    return (
      <Card>
        <CardContent className="p-8 text-center">
          <p className="text-sm font-medium text-slate-900">User not found.</p>
          <Link
            href="/users"
            className="mt-3 inline-flex items-center gap-1.5 text-sm font-medium text-blue-600 hover:underline"
          >
            <ArrowLeft className="h-4 w-4" />
            Back to Users
          </Link>
        </CardContent>
      </Card>
    );
  }

  const handleStatusConfirm = () => {
    if (!pendingStatus) return;
    setFeedback(null);
    updateStatus.mutate(
      {
        id: user.id,
        status: pendingStatus,
        reason: pendingStatus === "suspended" ? suspendReason : undefined,
      },
      {
        onSuccess: (updated) => {
          setFeedback({
            type: "success",
            message: `User status updated to ${USER_STATUS_LABELS[updated.status]} (simulated).`,
          });
          setPendingStatus(null);
          setSuspendReason("");
        },
        onError: (err) => {
          setFeedback({
            type: "error",
            message:
              err instanceof Error
                ? err.message
                : "Unable to update user status.",
          });
          setPendingStatus(null);
          setSuspendReason("");
        },
      },
    );
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <Link
            href="/users"
            className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-500 hover:text-slate-800"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            Back to Users
          </Link>
          <div className="mt-2 flex flex-wrap items-center gap-3">
            <h1 className="text-2xl font-semibold tracking-tight text-slate-900">
              {user.firstName} {user.lastName}
            </h1>
            <Badge variant={STATUS_BADGE[user.status]}>
              {USER_STATUS_LABELS[user.status]}
            </Badge>
            {user.mfaEnabled && (
              <Badge variant="primary">
                <ShieldCheck className="mr-1 h-3 w-3" />
                MFA Enabled
              </Badge>
            )}
          </div>
          <p className="mt-1 text-sm text-slate-500">
            {user.id} • {user.email} • {user.jobTitle}
          </p>
        </div>

        {canManage && (
          <div className="flex flex-wrap items-center gap-2">
            <Link
              href={`/users/${user.id}/edit`}
              className="inline-flex h-10 items-center justify-center gap-2 rounded-lg border border-slate-300 bg-white px-4 text-sm font-medium text-slate-700 hover:bg-slate-50"
            >
              <Pencil className="h-4 w-4" />
              Edit User
            </Link>
            {user.status !== "active" && (
              <Button
                type="button"
                onClick={() => setPendingStatus("active")}
              >
                Activate
              </Button>
            )}
            {user.status === "active" && (
              <>
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => setPendingStatus("inactive")}
                >
                  Deactivate
                </Button>
                <Button
                  type="button"
                  variant="danger"
                  onClick={() => setPendingStatus("suspended")}
                >
                  Suspend
                </Button>
              </>
            )}
          </div>
        )}
      </div>

      <div className="flex items-start gap-2.5 rounded-lg border border-blue-200 bg-blue-50/70 px-4 py-3 text-xs text-blue-900">
        <Info className="mt-0.5 h-4 w-4 shrink-0 text-blue-600" />
        <span>
          Workspace profile, role assignments, and activity timeline are
          simulated in session memory.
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

      <div className="grid gap-6 lg:grid-cols-3">
        <Card>
          <CardHeader>
            <CardTitle>Organization & Access</CardTitle>
            <CardDescription>Tenant and role assignment details.</CardDescription>
          </CardHeader>
          <CardContent className="space-y-3 text-sm">
            <div>
              <p className="text-xs text-slate-500">Department</p>
              <p className="font-medium text-slate-900">{user.department}</p>
            </div>
            <div>
              <p className="text-xs text-slate-500">Location</p>
              <p className="font-medium text-slate-900">{user.location}</p>
            </div>
            <div>
              <p className="text-xs text-slate-500">Assigned Role</p>
              <Link
                href={`/roles/${user.roleId}`}
                className="font-medium text-blue-600 hover:underline"
              >
                {user.roleName}
              </Link>
            </div>
            <div>
              <p className="text-xs text-slate-500">Created Date</p>
              <p className="font-medium text-slate-900">
                {formatDate(user.createdAt)}
              </p>
            </div>
            <div>
              <p className="text-xs text-slate-500">Last Active</p>
              <p className="font-medium text-slate-900">
                {formatDate(user.lastActiveAt)}
              </p>
            </div>
          </CardContent>
        </Card>

        <Card className="lg:col-span-2">
          <CardHeader>
            <CardTitle>Recent User Activity</CardTitle>
            <CardDescription>
              Simulated session activity and status history.
            </CardDescription>
          </CardHeader>
          <CardContent>
            {activity.length === 0 ? (
              <p className="text-sm text-slate-500">
                No recent simulated activity recorded for this user.
              </p>
            ) : (
              <ul className="divide-y divide-slate-100">
                {activity.map((item) => (
                  <li key={item.id} className="py-3 first:pt-0 last:pb-0">
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-mono text-xs font-medium text-blue-700">
                        {item.action}
                      </span>
                      <span className="text-xs text-slate-400">
                        {formatDate(item.timestamp)}
                      </span>
                    </div>
                    <p className="mt-1 text-sm text-slate-700">
                      {item.description}
                    </p>
                  </li>
                ))}
              </ul>
            )}
          </CardContent>
        </Card>
      </div>

      {role && (
        <Card>
          <CardHeader>
            <CardTitle>Effective Role Permissions ({role.name})</CardTitle>
            <CardDescription>
              Read-only view of permissions inherited from the assigned role.
            </CardDescription>
          </CardHeader>
          <CardContent>
            <PermissionMatrix value={role.permissions} readOnly />
          </CardContent>
        </Card>
      )}

      {pendingStatus === "suspended" && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="detail-suspend-title"
        >
          <div
            className="fixed inset-0 bg-slate-950/50 backdrop-blur-xs"
            onClick={() => {
              if (!updateStatus.isPending) {
                setPendingStatus(null);
                setSuspendReason("");
              }
            }}
            aria-hidden="true"
          />
          <div className="relative z-10 w-full max-w-md rounded-xl border border-slate-200 bg-white p-6 shadow-xl">
            <h3
              id="detail-suspend-title"
              className="text-base font-semibold text-slate-900"
            >
              Suspend Workspace User
            </h3>
            <p className="mt-1 text-sm text-slate-500">
              Provide a reason for suspending {user.firstName} {user.lastName}.
            </p>
            <div className="mt-4 space-y-1.5">
              <Label htmlFor="detail-suspend-reason" required>
                Suspension Reason
              </Label>
              <Input
                id="detail-suspend-reason"
                value={suspendReason}
                onChange={(e) => setSuspendReason(e.target.value)}
                placeholder="e.g. Security review or leave of absence"
              />
            </div>
            <div className="mt-5 flex justify-end gap-2">
              <Button
                type="button"
                variant="outline"
                onClick={() => {
                  setPendingStatus(null);
                  setSuspendReason("");
                }}
              >
                Cancel
              </Button>
              <Button
                type="button"
                variant="danger"
                disabled={
                  updateStatus.isPending || suspendReason.trim().length === 0
                }
                onClick={handleStatusConfirm}
              >
                Confirm Suspension
              </Button>
            </div>
          </div>
        </div>
      )}

      <ConfirmDialog
        open={Boolean(pendingStatus && pendingStatus !== "suspended")}
        title={
          pendingStatus === "active"
            ? "Activate Workspace User"
            : "Deactivate Workspace User"
        }
        description={
          pendingStatus === "active"
            ? `Restore active workspace access for ${user.firstName} ${user.lastName}?`
            : `Deactivate ${user.firstName} ${user.lastName} in this simulated workspace?`
        }
        confirmLabel={
          pendingStatus === "active" ? "Activate User" : "Deactivate User"
        }
        variant={pendingStatus === "active" ? "primary" : "danger"}
        isLoading={updateStatus.isPending}
        onConfirm={handleStatusConfirm}
        onCancel={() => setPendingStatus(null)}
      />
    </div>
  );
}
