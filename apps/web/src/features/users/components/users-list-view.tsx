"use client";

import * as React from "react";
import Link from "next/link";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import {
  Download,
  Info,
  Mail,
  Plus,
  Search,
  ShieldCheck,
  ShieldOff,
  UserCheck,
  Users,
  UserX,
} from "lucide-react";
import {
  useInvitations,
  useUpdateUserStatus,
  useUsers,
} from "../hooks/use-users";
import { USER_STATUS_LABELS } from "../data/users.mock";
import type { UserRecord, UserStatus } from "../types/users.types";
import { usePermissions } from "@/features/authorization/hooks/use-permissions";
import { useRoles } from "@/features/roles/hooks/use-roles";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardHeader,
} from "@/components/ui/card";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select } from "@/components/ui/select";
import { Skeleton } from "@/components/ui/skeleton";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { EmptyState } from "@/components/shared/empty-state";
import { formatDate } from "@/lib/utils";

const STATUS_BADGE: Record<UserStatus, "success" | "default" | "danger"> = {
  active: "success",
  inactive: "default",
  suspended: "danger",
};

function escapeCsv(value: string): string {
  if (/[",\n\r]/.test(value)) {
    return `"${value.replace(/"/g, '""')}"`;
  }
  return value;
}

export function UsersListView() {
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();

  const search = searchParams.get("q") ?? "";
  const statusFilter =
    (searchParams.get("status") as UserStatus | "all") ?? "all";
  const roleFilter = searchParams.get("role") ?? "all";
  const sortBy =
    (searchParams.get("sortBy") as "name" | "createdAt" | "lastActiveAt") ??
    "name";
  const sortOrder = (searchParams.get("order") as "asc" | "desc") ?? "asc";
  const page = Math.max(1, Number(searchParams.get("page") ?? "1") || 1);
  const pageSize = Math.max(
    5,
    Number(searchParams.get("pageSize") ?? "10") || 10,
  );

  const updateParams = (updates: Record<string, string | null>) => {
    const next = new URLSearchParams(searchParams.toString());
    for (const [k, v] of Object.entries(updates)) {
      if (!v || v === "all" || (k === "page" && v === "1")) {
        next.delete(k);
      } else {
        next.set(k, v);
      }
    }
    const qs = next.toString();
    router.replace(qs ? `${pathname}?${qs}` : pathname, { scroll: false });
  };

  const { hasPermission } = usePermissions();
  const canManageUsers = hasPermission("users.manage");

  const { data: allUsersSummary } = useUsers({ page: 1, pageSize: 100 });
  const {
    data: result,
    isLoading,
    isError,
  } = useUsers({
    search,
    status: statusFilter,
    roleId: roleFilter,
    sortBy,
    sortOrder,
    page,
    pageSize,
  });
  const { data: roles = [] } = useRoles();
  const { data: invitations = [] } = useInvitations();
  const updateStatus = useUpdateUserStatus();

  const [statusTarget, setStatusTarget] = React.useState<{
    user: UserRecord;
    nextStatus: UserStatus;
  } | null>(null);
  const [suspendReason, setSuspendReason] = React.useState("");
  const [feedback, setFeedback] = React.useState<{
    type: "success" | "error";
    message: string;
  } | null>(null);

  const kpis = React.useMemo(() => {
    const allItems = allUsersSummary?.items ?? [];
    return {
      total: allUsersSummary?.total ?? 0,
      active: allItems.filter((u) => u.status === "active").length,
      suspended: allItems.filter((u) => u.status === "suspended").length,
      pendingInvites: invitations.filter((i) => i.status === "pending").length,
    };
  }, [allUsersSummary, invitations]);

  const handleConfirmStatus = () => {
    if (!statusTarget) return;
    setFeedback(null);
    updateStatus.mutate(
      {
        id: statusTarget.user.id,
        status: statusTarget.nextStatus,
        reason:
          statusTarget.nextStatus === "suspended" ? suspendReason : undefined,
      },
      {
        onSuccess: (updated) => {
          setFeedback({
            type: "success",
            message: `${updated.firstName} ${updated.lastName} is now ${USER_STATUS_LABELS[updated.status]} (simulated).`,
          });
          setStatusTarget(null);
          setSuspendReason("");
        },
        onError: (err) => {
          setFeedback({
            type: "error",
            message:
              err instanceof Error
                ? err.message
                : "Failed to update user status.",
          });
          setStatusTarget(null);
          setSuspendReason("");
        },
      },
    );
  };

  const handleExportCsv = () => {
    const rowsToExport = result?.items ?? [];
    const headers = [
      "User ID",
      "First Name",
      "Last Name",
      "Email",
      "Job Title",
      "Department",
      "Role",
      "Status",
      "MFA Enabled",
      "Last Active",
    ];
    const rows = rowsToExport.map((u) => [
      u.id,
      u.firstName,
      u.lastName,
      u.email,
      u.jobTitle,
      u.department,
      u.roleName,
      USER_STATUS_LABELS[u.status],
      u.mfaEnabled ? "Yes" : "No",
      u.lastActiveAt,
    ]);
    const csv = [headers, ...rows]
      .map((r) => r.map((cell) => escapeCsv(String(cell))).join(","))
      .join("\n");
    const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = "finflow-users-export.csv";
    a.click();
    URL.revokeObjectURL(url);
  };

  const items = result?.items ?? [];
  const totalPages = result?.totalPages ?? 1;

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-slate-900">
            Users & Access
          </h1>
          <p className="mt-1 text-sm text-slate-500">
            Manage workspace members, role assignments, invitations, and account
            lifecycle states.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Link
            href="/users/invitations"
            className="inline-flex h-10 items-center justify-center gap-2 rounded-lg border border-slate-300 bg-white px-4 text-sm font-medium text-slate-700 hover:bg-slate-50"
          >
            <Mail className="h-4 w-4" />
            Invitations ({kpis.pendingInvites})
          </Link>
          <Button
            type="button"
            variant="outline"
            onClick={handleExportCsv}
            disabled={items.length === 0}
          >
            <Download className="h-4 w-4" />
            Export CSV
          </Button>
          {canManageUsers && (
            <Link
              href="/users/invite"
              className="inline-flex h-10 items-center justify-center gap-2 rounded-lg bg-blue-600 px-4 text-sm font-medium text-white shadow-xs hover:bg-blue-700"
            >
              <Plus className="h-4 w-4" />
              Invite User
            </Link>
          )}
        </div>
      </div>

      <div className="flex items-start gap-2.5 rounded-lg border border-blue-200 bg-blue-50/70 px-4 py-3 text-xs text-blue-900">
        <Info className="mt-0.5 h-4 w-4 shrink-0 text-blue-600" />
        <span>
          <strong>Simulated Directory:</strong> User records, invitations, and
          status transitions are stored in session memory only. No real emails
          are dispatched and the last active administrator is protected from
          suspension or deactivation.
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
                Total Users
              </p>
              <p className="mt-1 text-2xl font-semibold text-slate-900">
                {kpis.total}
              </p>
            </div>
            <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-slate-100 text-slate-700">
              <Users className="h-5 w-5" />
            </div>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="flex items-center justify-between p-5">
            <div>
              <p className="text-xs font-medium uppercase tracking-wider text-slate-500">
                Active Users
              </p>
              <p className="mt-1 text-2xl font-semibold text-emerald-700">
                {kpis.active}
              </p>
            </div>
            <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-emerald-50 text-emerald-600">
              <UserCheck className="h-5 w-5" />
            </div>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="flex items-center justify-between p-5">
            <div>
              <p className="text-xs font-medium uppercase tracking-wider text-slate-500">
                Pending Invitations
              </p>
              <p className="mt-1 text-2xl font-semibold text-amber-700">
                {kpis.pendingInvites}
              </p>
            </div>
            <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-amber-50 text-amber-600">
              <Mail className="h-5 w-5" />
            </div>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="flex items-center justify-between p-5">
            <div>
              <p className="text-xs font-medium uppercase tracking-wider text-slate-500">
                Suspended
              </p>
              <p className="mt-1 text-2xl font-semibold text-red-700">
                {kpis.suspended}
              </p>
            </div>
            <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-red-50 text-red-600">
              <UserX className="h-5 w-5" />
            </div>
          </CardContent>
        </Card>
      </div>

      <Card>
        <CardHeader className="border-b border-slate-100 pb-4">
          <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
            <div className="relative w-full lg:max-w-sm">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
              <Input
                value={search}
                onChange={(e) =>
                  updateParams({ q: e.target.value, page: "1" })
                }
                placeholder="Search by name, email, department, or role..."
                className="pl-9"
                aria-label="Search users"
              />
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <Select
                value={roleFilter}
                onChange={(e) =>
                  updateParams({ role: e.target.value, page: "1" })
                }
                aria-label="Filter by role"
                className="w-44"
              >
                <option value="all">All Roles</option>
                {roles.map((r) => (
                  <option key={r.id} value={r.id}>
                    {r.name}
                  </option>
                ))}
              </Select>
              <Select
                value={statusFilter}
                onChange={(e) =>
                  updateParams({ status: e.target.value, page: "1" })
                }
                aria-label="Filter by status"
                className="w-36"
              >
                <option value="all">All Statuses</option>
                <option value="active">Active</option>
                <option value="inactive">Inactive</option>
                <option value="suspended">Suspended</option>
              </Select>
              <Select
                value={`${sortBy}:${sortOrder}`}
                onChange={(e) => {
                  const [sb, so] = e.target.value.split(":");
                  updateParams({ sortBy: sb, order: so });
                }}
                aria-label="Sort users"
                className="w-44"
              >
                <option value="name:asc">Name (A–Z)</option>
                <option value="name:desc">Name (Z–A)</option>
                <option value="lastActiveAt:desc">Recently Active</option>
                <option value="createdAt:desc">Newest Members</option>
              </Select>
            </div>
          </div>
        </CardHeader>

        <CardContent className="p-0">
          {isLoading ? (
            <div className="space-y-3 p-6">
              {Array.from({ length: 6 }).map((_, idx) => (
                <Skeleton key={idx} className="h-12 w-full" />
              ))}
            </div>
          ) : isError ? (
            <div className="p-6 text-center text-sm text-red-600">
              Failed to load workspace users.
            </div>
          ) : items.length === 0 ? (
            <div className="p-6">
              <EmptyState
                icon={Users}
                title="No users match your filters"
                description="Clear the search query or adjust role and status filters."
                action={
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    onClick={() => router.replace(pathname, { scroll: false })}
                  >
                    Reset Filters
                  </Button>
                }
              />
            </div>
          ) : (
            <>
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>User</TableHead>
                    <TableHead>Role</TableHead>
                    <TableHead>Department</TableHead>
                    <TableHead>MFA</TableHead>
                    <TableHead>Status</TableHead>
                    <TableHead>Last Active</TableHead>
                    <TableHead className="text-right">Actions</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {items.map((user) => (
                    <TableRow key={user.id}>
                      <TableCell>
                        <Link
                          href={`/users/${user.id}`}
                          className="font-medium text-slate-900 hover:text-blue-600"
                        >
                          {user.firstName} {user.lastName}
                        </Link>
                        <div className="text-xs text-slate-500">
                          {user.email}
                        </div>
                      </TableCell>
                      <TableCell>
                        <Link
                          href={`/roles/${user.roleId}`}
                          className="text-xs font-medium text-blue-700 hover:underline"
                        >
                          {user.roleName}
                        </Link>
                      </TableCell>
                      <TableCell className="text-slate-600">
                        <div>{user.department}</div>
                        <div className="text-[11px] text-slate-400">
                          {user.location}
                        </div>
                      </TableCell>
                      <TableCell>
                        {user.mfaEnabled ? (
                          <span className="inline-flex items-center gap-1 text-xs font-medium text-emerald-700">
                            <ShieldCheck className="h-3.5 w-3.5" />
                            On
                          </span>
                        ) : (
                          <span className="inline-flex items-center gap-1 text-xs text-slate-400">
                            <ShieldOff className="h-3.5 w-3.5" />
                            Off
                          </span>
                        )}
                      </TableCell>
                      <TableCell>
                        <Badge variant={STATUS_BADGE[user.status]}>
                          {USER_STATUS_LABELS[user.status]}
                        </Badge>
                      </TableCell>
                      <TableCell className="text-xs text-slate-500">
                        {formatDate(user.lastActiveAt)}
                      </TableCell>
                      <TableCell className="text-right">
                        <div className="inline-flex items-center gap-2">
                          <Link
                            href={`/users/${user.id}`}
                            className="text-xs font-medium text-blue-600 hover:underline"
                          >
                            View
                          </Link>
                          {canManageUsers && (
                            <>
                              <Link
                                href={`/users/${user.id}/edit`}
                                className="text-xs font-medium text-slate-600 hover:underline"
                              >
                                Edit
                              </Link>
                              {user.status === "active" ? (
                                <Button
                                  type="button"
                                  size="sm"
                                  variant="outline"
                                  onClick={() =>
                                    setStatusTarget({
                                      user,
                                      nextStatus: "suspended",
                                    })
                                  }
                                >
                                  Suspend
                                </Button>
                              ) : (
                                <Button
                                  type="button"
                                  size="sm"
                                  variant="outline"
                                  onClick={() =>
                                    setStatusTarget({
                                      user,
                                      nextStatus: "active",
                                    })
                                  }
                                >
                                  Activate
                                </Button>
                              )}
                            </>
                          )}
                        </div>
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>

              <div className="flex flex-col gap-3 border-t border-slate-100 px-6 py-4 sm:flex-row sm:items-center sm:justify-between">
                <div className="flex items-center gap-2 text-xs text-slate-500">
                  <span>
                    Page {result?.page ?? 1} of {totalPages} ({result?.total ?? 0}{" "}
                    users)
                  </span>
                  <Select
                    value={String(pageSize)}
                    onChange={(e) =>
                      updateParams({ pageSize: e.target.value, page: "1" })
                    }
                    aria-label="Rows per page"
                    className="h-8 w-20 text-xs"
                  >
                    <option value="5">5 / pg</option>
                    <option value="10">10 / pg</option>
                    <option value="25">25 / pg</option>
                  </Select>
                </div>
                <div className="flex items-center gap-2">
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    disabled={page <= 1}
                    onClick={() =>
                      updateParams({ page: String(Math.max(1, page - 1)) })
                    }
                  >
                    Previous
                  </Button>
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    disabled={page >= totalPages}
                    onClick={() =>
                      updateParams({
                        page: String(Math.min(totalPages, page + 1)),
                      })
                    }
                  >
                    Next
                  </Button>
                </div>
              </div>
            </>
          )}
        </CardContent>
      </Card>

      {statusTarget && statusTarget.nextStatus === "suspended" && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="suspend-user-title"
        >
          <div
            className="fixed inset-0 bg-slate-950/50 backdrop-blur-xs"
            onClick={() => {
              if (!updateStatus.isPending) {
                setStatusTarget(null);
                setSuspendReason("");
              }
            }}
            aria-hidden="true"
          />
          <div className="relative z-10 w-full max-w-md rounded-xl border border-slate-200 bg-white p-6 shadow-xl">
            <h3
              id="suspend-user-title"
              className="text-base font-semibold text-slate-900"
            >
              Suspend Workspace User
            </h3>
            <p className="mt-1 text-sm text-slate-500">
              Suspending {statusTarget.user.firstName}{" "}
              {statusTarget.user.lastName} revokes simulated workspace access.
            </p>
            <div className="mt-4 space-y-1.5">
              <Label htmlFor="suspend-reason" required>
                Suspension Reason
              </Label>
              <Input
                id="suspend-reason"
                value={suspendReason}
                onChange={(e) => setSuspendReason(e.target.value)}
                placeholder="e.g. Role transition or leave of absence"
              />
            </div>
            <div className="mt-5 flex justify-end gap-2">
              <Button
                type="button"
                variant="outline"
                disabled={updateStatus.isPending}
                onClick={() => {
                  setStatusTarget(null);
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
                onClick={handleConfirmStatus}
              >
                {updateStatus.isPending
                  ? "Suspending..."
                  : "Confirm Suspension"}
              </Button>
            </div>
          </div>
        </div>
      )}

      <ConfirmDialog
        open={Boolean(statusTarget && statusTarget.nextStatus !== "suspended")}
        title="Activate Workspace User"
        description={`Restore active access for ${statusTarget?.user.firstName ?? ""} ${statusTarget?.user.lastName ?? ""}?`}
        confirmLabel="Activate User"
        variant="primary"
        isLoading={updateStatus.isPending}
        onConfirm={handleConfirmStatus}
        onCancel={() => {
          setStatusTarget(null);
          setSuspendReason("");
        }}
      />
    </div>
  );
}
