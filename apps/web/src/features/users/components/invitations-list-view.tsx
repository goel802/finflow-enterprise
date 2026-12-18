"use client";

import * as React from "react";
import Link from "next/link";
import { ArrowLeft, Info, Mail, Plus, RefreshCw, Search, XCircle } from "lucide-react";
import {
  useInvitations,
  useResendInvitation,
  useRevokeInvitation,
} from "../hooks/use-users";
import { INVITATION_STATUS_LABELS } from "../data/users.mock";
import type { InvitationRecord, InvitationStatus } from "../types/users.types";
import { usePermissions } from "@/features/authorization/hooks/use-permissions";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader } from "@/components/ui/card";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import { Input } from "@/components/ui/input";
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

const INVITE_BADGE: Record<
  InvitationStatus,
  "warning" | "success" | "default" | "danger"
> = {
  pending: "warning",
  accepted: "success",
  expired: "default",
  revoked: "danger",
};

export function InvitationsListView() {
  const [search, setSearch] = React.useState("");
  const [statusFilter, setStatusFilter] = React.useState<
    InvitationStatus | "all"
  >("all");
  const [revokeTarget, setRevokeTarget] =
    React.useState<InvitationRecord | null>(null);
  const [feedback, setFeedback] = React.useState<{
    type: "success" | "error";
    message: string;
  } | null>(null);

  const { data: invitations = [], isLoading, isError } = useInvitations();
  const resend = useResendInvitation();
  const revoke = useRevokeInvitation();
  const { hasPermission } = usePermissions();
  const canManage = hasPermission("users.manage");

  const filtered = React.useMemo(() => {
    const q = search.trim().toLowerCase();
    return invitations.filter((inv) => {
      if (statusFilter !== "all" && inv.status !== statusFilter) return false;
      if (q) {
        const hay =
          `${inv.id} ${inv.firstName} ${inv.lastName} ${inv.email} ${inv.roleName}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [invitations, search, statusFilter]);

  const handleResend = (inv: InvitationRecord) => {
    setFeedback(null);
    resend.mutate(inv.id, {
      onSuccess: () => {
        setFeedback({
          type: "success",
          message: `Simulated resend completed for ${inv.email}. No real email was sent.`,
        });
      },
      onError: (err) => {
        setFeedback({
          type: "error",
          message:
            err instanceof Error ? err.message : "Failed to resend invitation.",
        });
      },
    });
  };

  const handleConfirmRevoke = () => {
    if (!revokeTarget) return;
    setFeedback(null);
    revoke.mutate(revokeTarget.id, {
      onSuccess: () => {
        setFeedback({
          type: "success",
          message: `Revoked invitation for ${revokeTarget.email} (simulated).`,
        });
        setRevokeTarget(null);
      },
      onError: (err) => {
        setFeedback({
          type: "error",
          message:
            err instanceof Error ? err.message : "Failed to revoke invitation.",
        });
        setRevokeTarget(null);
      },
    });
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
          <h1 className="mt-2 text-2xl font-semibold tracking-tight text-slate-900">
            Workspace Invitations
          </h1>
          <p className="mt-1 text-sm text-slate-500">
            Track pending, accepted, expired, and revoked invitations
            separately from active user accounts.
          </p>
        </div>
        {canManage && (
          <Link
            href="/users/invite"
            className="inline-flex h-10 items-center justify-center gap-2 rounded-lg bg-blue-600 px-4 text-sm font-medium text-white shadow-xs hover:bg-blue-700"
          >
            <Plus className="h-4 w-4" />
            New Invitation
          </Link>
        )}
      </div>

      <div className="flex items-start gap-2.5 rounded-lg border border-blue-200 bg-blue-50/70 px-4 py-3 text-xs text-blue-900">
        <Info className="mt-0.5 h-4 w-4 shrink-0 text-blue-600" />
        <span>
          <strong>Simulated Invitations:</strong> Resending or revoking
          invitations updates session state only. No real emails are sent.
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

      <Card>
        <CardHeader className="border-b border-slate-100 pb-4">
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <div className="relative w-full sm:max-w-sm">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
              <Input
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search by invitee name, email, or role..."
                className="pl-9"
              />
            </div>
            <Select
              value={statusFilter}
              onChange={(e) =>
                setStatusFilter(e.target.value as InvitationStatus | "all")
              }
              className="w-44"
            >
              <option value="all">All Statuses</option>
              <option value="pending">Pending</option>
              <option value="accepted">Accepted</option>
              <option value="expired">Expired</option>
              <option value="revoked">Revoked</option>
            </Select>
          </div>
        </CardHeader>

        <CardContent className="p-0">
          {isLoading ? (
            <div className="space-y-3 p-6">
              {Array.from({ length: 4 }).map((_, i) => (
                <Skeleton key={i} className="h-12 w-full" />
              ))}
            </div>
          ) : isError ? (
            <div className="p-6 text-center text-sm text-red-600">
              Failed to load invitations.
            </div>
          ) : filtered.length === 0 ? (
            <div className="p-6">
              <EmptyState
                icon={Mail}
                title="No invitations match your filters"
                description="Reset filters or invite a new workspace member."
              />
            </div>
          ) : (
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Invitee</TableHead>
                  <TableHead>Role</TableHead>
                  <TableHead>Department</TableHead>
                  <TableHead>Invited By</TableHead>
                  <TableHead>Sent / Expires</TableHead>
                  <TableHead>Status</TableHead>
                  <TableHead className="text-right">Actions</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {filtered.map((inv) => (
                  <TableRow key={inv.id}>
                    <TableCell>
                      <div className="font-medium text-slate-900">
                        {inv.firstName} {inv.lastName}
                      </div>
                      <div className="text-xs text-slate-500">{inv.email}</div>
                    </TableCell>
                    <TableCell className="text-xs font-medium text-blue-700">
                      {inv.roleName}
                    </TableCell>
                    <TableCell className="text-slate-600">
                      {inv.department}
                    </TableCell>
                    <TableCell className="text-slate-600">
                      {inv.invitedBy}
                    </TableCell>
                    <TableCell className="text-xs text-slate-500">
                      <div>Sent {formatDate(inv.sentAt)}</div>
                      <div>Exp {formatDate(inv.expiresAt)}</div>
                    </TableCell>
                    <TableCell>
                      <Badge variant={INVITE_BADGE[inv.status]}>
                        {INVITATION_STATUS_LABELS[inv.status]}
                      </Badge>
                    </TableCell>
                    <TableCell className="text-right">
                      {canManage && (
                        <div className="inline-flex items-center gap-2">
                          {(inv.status === "pending" ||
                            inv.status === "expired") && (
                            <Button
                              type="button"
                              size="sm"
                              variant="outline"
                              onClick={() => handleResend(inv)}
                            >
                              <RefreshCw className="h-3.5 w-3.5" />
                              Resend
                            </Button>
                          )}
                          {inv.status === "pending" && (
                            <Button
                              type="button"
                              size="sm"
                              variant="danger"
                              onClick={() => setRevokeTarget(inv)}
                            >
                              <XCircle className="h-3.5 w-3.5" />
                              Revoke
                            </Button>
                          )}
                        </div>
                      )}
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          )}
        </CardContent>
      </Card>

      <ConfirmDialog
        open={Boolean(revokeTarget)}
        title="Revoke Pending Invitation"
        description={`Revoking the invitation for ${revokeTarget?.email ?? ""} invalidates the simulated onboarding link.`}
        confirmLabel="Revoke Invitation"
        variant="danger"
        isLoading={revoke.isPending}
        onConfirm={handleConfirmRevoke}
        onCancel={() => setRevokeTarget(null)}
      />
    </div>
  );
}
