"use client";

import { useState } from "react";
import Link from "next/link";
import {
  AlertCircle,
  CheckCircle2,
  Eye,
  Shield,
  XCircle,
} from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button, buttonVariants } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import { Label } from "@/components/ui/label";
import { Select } from "@/components/ui/select";
import { Skeleton } from "@/components/ui/skeleton";
import { Textarea } from "@/components/ui/textarea";
import { EmptyState } from "@/components/shared/empty-state";
import { formatCurrency, formatDate } from "@/lib/utils";
import {
  useApproveBatch,
  usePayoutBatches,
  useRejectBatch,
} from "../hooks/use-payouts";
import { PayoutStatusBadge } from "./payout-badges";
import { PayoutSubnav } from "./payout-subnav";
import type { FinanceRole, PayoutBatch } from "../types/payout.types";

export function PayoutApprovalsView() {
  const { data: batches = [], isLoading } = usePayoutBatches();
  const approveMutation = useApproveBatch();
  const rejectMutation = useRejectBatch();

  const [role, setRole] = useState<FinanceRole>("finance_manager");
  const [actorName, setActorName] = useState("Elena Vance (Finance Manager)");
  const [approveTarget, setApproveTarget] = useState<PayoutBatch | null>(null);
  const [rejectTarget, setRejectTarget] = useState<PayoutBatch | null>(null);
  const [rejectReason, setRejectReason] = useState("");
  const [actionError, setActionError] = useState<string | null>(null);

  const pendingBatches = batches.filter((b) => b.status === "pending_approval");

  function handleRoleChange(nextRole: FinanceRole) {
    setRole(nextRole);
    setActorName(
      nextRole === "finance_manager"
        ? "Elena Vance (Finance Manager)"
        : "Marcus Holloway (Finance Executive)"
    );
    setActionError(null);
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-slate-900">
            Payout Approvals
          </h1>
          <p className="mt-1 text-sm text-slate-500">
            Review pending payout batches. Only Finance Managers can approve, and submitters cannot self-approve.
          </p>
        </div>

        <div className="flex items-center gap-2">
          <Shield className="h-4 w-4 text-slate-500" aria-hidden="true" />
          <Select
            aria-label="Simulated reviewer role"
            value={role}
            onChange={(e) => handleRoleChange(e.target.value as FinanceRole)}
          >
            <option value="finance_manager">Role: Finance Manager</option>
            <option value="finance_executive">Role: Finance Executive</option>
          </Select>
        </div>
      </div>

      <PayoutSubnav />

      {actionError ? (
        <div
          role="alert"
          className="flex items-center gap-2.5 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-800"
        >
          <AlertCircle className="h-4 w-4 shrink-0 text-red-600" aria-hidden="true" />
          <p>{actionError}</p>
        </div>
      ) : null}

      {isLoading ? (
        <Skeleton className="h-64 w-full rounded-xl" />
      ) : pendingBatches.length === 0 ? (
        <Card>
          <CardContent className="p-6">
            <EmptyState
              icon={CheckCircle2}
              title="No batches pending approval"
              description="All submitted payout batches have been reviewed."
            />
          </CardContent>
        </Card>
      ) : (
        <div className="space-y-4">
          {pendingBatches.map((batch) => {
            const isSelfSubmitted = batch.submittedBy === actorName;
            return (
              <Card key={batch.id}>
                <CardHeader>
                  <div>
                    <div className="flex flex-wrap items-center gap-2">
                      <CardTitle>{batch.id}</CardTitle>
                      <PayoutStatusBadge status={batch.status} />
                      {isSelfSubmitted ? (
                        <Badge variant="warning">Self-submitted (Blocked)</Badge>
                      ) : null}
                    </div>
                    <CardDescription>
                      {batch.periodLabel} &middot; Submitted by {batch.submittedBy} on{" "}
                      {formatDate(batch.submittedAt)}
                    </CardDescription>
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    <Link
                      href={`/payouts/batches/${batch.id}`}
                      className={buttonVariants({ variant: "outline", size: "sm" })}
                    >
                      <Eye className="h-3.5 w-3.5" aria-hidden="true" />
                      View Details
                    </Link>
                    <Button
                      size="sm"
                      onClick={() => {
                        setActionError(null);
                        setApproveTarget(batch);
                      }}
                    >
                      <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
                      Approve
                    </Button>
                    <Button
                      variant="danger"
                      size="sm"
                      onClick={() => {
                        setActionError(null);
                        setRejectReason("");
                        setRejectTarget(batch);
                      }}
                    >
                      <XCircle className="h-3.5 w-3.5" aria-hidden="true" />
                      Reject
                    </Button>
                  </div>
                </CardHeader>

                <CardContent className="grid grid-cols-1 gap-4 border-t border-slate-100 pt-4 sm:grid-cols-4">
                  <div>
                    <p className="text-xs text-slate-500">Partners / Commissions</p>
                    <p className="mt-1 text-sm font-semibold text-slate-900">
                      {batch.partnerCount} partners &middot; {batch.commissionCount} items
                    </p>
                  </div>
                  <div>
                    <p className="text-xs text-slate-500">Gross Amount</p>
                    <p className="mt-1 text-sm font-semibold tabular-nums">
                      {formatCurrency(batch.grossAmount)}
                    </p>
                  </div>
                  <div>
                    <p className="text-xs text-slate-500">Mock Deductions</p>
                    <p className="mt-1 text-sm font-medium text-slate-600 tabular-nums">
                      {formatCurrency(batch.deductions)}
                    </p>
                  </div>
                  <div>
                    <p className="text-xs text-slate-500">Net Payable</p>
                    <p className="mt-1 text-base font-semibold text-blue-700 tabular-nums">
                      {formatCurrency(batch.netAmount)}
                    </p>
                  </div>
                </CardContent>
              </Card>
            );
          })}
        </div>
      )}

      <ConfirmDialog
        open={Boolean(approveTarget)}
        title="Approve payout batch?"
        description={
          approveTarget
            ? `Approve ${approveTarget.id} (${formatCurrency(approveTarget.netAmount)} net) as ${actorName}?`
            : ""
        }
        confirmLabel="Approve Batch"
        variant="primary"
        isLoading={approveMutation.isPending}
        onConfirm={() => {
          if (!approveTarget) return;
          approveMutation.mutate(
            { batchId: approveTarget.id, actorName, actorRole: role },
            {
              onSuccess: () => setApproveTarget(null),
              onError: (err) => {
                setActionError(
                  err instanceof Error ? err.message : "Approval failed."
                );
                setApproveTarget(null);
              },
            }
          );
        }}
        onCancel={() => setApproveTarget(null)}
      />

      {rejectTarget ? (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
        >
          <div
            className="fixed inset-0 bg-slate-950/50 backdrop-blur-xs"
            onClick={() => setRejectTarget(null)}
            aria-hidden="true"
          />
          <div className="relative z-10 w-full max-w-md rounded-xl border border-slate-200 bg-white p-6 shadow-xl">
            <h3 className="text-base font-semibold text-slate-900">
              Reject Payout Batch {rejectTarget.id}
            </h3>
            <p className="mt-1 text-sm text-slate-500">
              Rejection requires an audit reason. Allocated commissions will be released.
            </p>
            <div className="mt-4 space-y-2">
              <Label htmlFor="reject-reason" required>
                Rejection Reason
              </Label>
              <Textarea
                id="reject-reason"
                value={rejectReason}
                onChange={(e) => setRejectReason(e.target.value)}
                placeholder="Enter reason for rejecting this payout batch..."
              />
            </div>
            <div className="mt-5 flex justify-end gap-2">
              <Button variant="outline" onClick={() => setRejectTarget(null)}>
                Cancel
              </Button>
              <Button
                variant="danger"
                disabled={rejectMutation.isPending}
                onClick={() => {
                  if (!rejectReason.trim()) {
                    setActionError("A rejection reason is required.");
                    return;
                  }
                  rejectMutation.mutate(
                    {
                      batchId: rejectTarget.id,
                      actorName,
                      actorRole: role,
                      reason: rejectReason,
                    },
                    {
                      onSuccess: () => setRejectTarget(null),
                      onError: (err) => {
                        setActionError(
                          err instanceof Error ? err.message : "Rejection failed."
                        );
                        setRejectTarget(null);
                      },
                    }
                  );
                }}
              >
                Confirm Reject
              </Button>
            </div>
          </div>
        </div>
      ) : null}
    </div>
  );
}
