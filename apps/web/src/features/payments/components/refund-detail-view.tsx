"use client";

import { useState } from "react";
import Link from "next/link";
import {
  AlertCircle,
  ArrowLeft,
  CheckCircle2,
  Play,
  Shield,
  XCircle,
} from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import { Label } from "@/components/ui/label";
import { Select } from "@/components/ui/select";
import { Skeleton } from "@/components/ui/skeleton";
import { Textarea } from "@/components/ui/textarea";
import { formatCurrency, formatDate } from "@/lib/utils";
import {
  useApproveRefund,
  useProcessRefund,
  useRefundDetail,
  useRejectRefund,
} from "../hooks/use-payments";
import { RefundStatusBadge } from "./payment-badges";
import type { PaymentReviewerRole } from "../types/payment.types";

export function RefundDetailView({ refundId }: { refundId: string }) {
  const { data, isLoading, isError, error } = useRefundDetail(refundId);
  const approveMutation = useApproveRefund();
  const rejectMutation = useRejectRefund();
  const processMutation = useProcessRefund();

  const [role, setRole] = useState<PaymentReviewerRole>("finance_manager");
  const [actorName, setActorName] = useState("Elena Vance (Finance Manager)");
  const [approveOpen, setApproveOpen] = useState(false);
  const [processOpen, setProcessOpen] = useState(false);
  const [rejectOpen, setRejectOpen] = useState(false);
  const [rejectReason, setRejectReason] = useState("");
  const [actionError, setActionError] = useState<string | null>(null);

  if (isLoading) return <Skeleton className="h-96 w-full rounded-xl" />;

  if (isError || !data) {
    return (
      <Card className="border-red-200 bg-red-50/50">
        <CardContent className="p-6 text-sm text-red-800">
          {error instanceof Error ? error.message : "Refund not found."}
        </CardContent>
      </Card>
    );
  }

  const { refund, history } = data;

  function handleRoleChange(nextRole: PaymentReviewerRole) {
    setRole(nextRole);
    setActorName(
      nextRole === "finance_manager"
        ? "Elena Vance (Finance Manager)"
        : "Marcus Holloway (Payments Operator)"
    );
    setActionError(null);
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-4 lg:flex-row lg:items-start lg:justify-between">
        <div>
          <Link
            href="/payments/refunds"
            className="mb-2 inline-flex items-center gap-1.5 text-xs font-medium text-slate-500 hover:text-slate-900"
          >
            <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
            Back to Refunds
          </Link>
          <div className="flex flex-wrap items-center gap-2.5">
            <h1 className="text-2xl font-semibold tracking-tight text-slate-900">
              {refund.id}
            </h1>
            <RefundStatusBadge status={refund.status} />
          </div>
          <p className="mt-1 text-sm text-slate-500">
            {refund.customerName} &middot; Original Payment{" "}
            <Link
              href={`/payments/${refund.originalPaymentId}`}
              className="font-mono text-blue-600 hover:underline"
            >
              {refund.originalPaymentId}
            </Link>
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="flex items-center gap-1.5">
            <Shield className="h-4 w-4 text-slate-400" aria-hidden="true" />
            <Select
              aria-label="Simulated reviewer role"
              value={role}
              onChange={(e) =>
                handleRoleChange(e.target.value as PaymentReviewerRole)
              }
            >
              <option value="finance_manager">Finance Manager</option>
              <option value="payments_operator">Payments Operator</option>
            </Select>
          </div>

          {refund.status === "pending_approval" ? (
            <>
              <Button size="sm" onClick={() => setApproveOpen(true)}>
                <CheckCircle2 className="h-4 w-4" aria-hidden="true" />
                Approve
              </Button>
              <Button
                variant="danger"
                size="sm"
                onClick={() => {
                  setRejectReason("");
                  setRejectOpen(true);
                }}
              >
                <XCircle className="h-4 w-4" aria-hidden="true" />
                Reject
              </Button>
            </>
          ) : null}

          {refund.status === "approved" ? (
            <Button size="sm" onClick={() => setProcessOpen(true)}>
              <Play className="h-4 w-4" aria-hidden="true" />
              Confirm Simulated Refund
            </Button>
          ) : null}
        </div>
      </div>

      {actionError ? (
        <div
          role="alert"
          className="flex items-center gap-2.5 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-800"
        >
          <AlertCircle className="h-4 w-4 shrink-0 text-red-600" aria-hidden="true" />
          <p>{actionError}</p>
        </div>
      ) : null}

      <Card>
        <CardHeader>
          <CardTitle>Refund Details</CardTitle>
        </CardHeader>
        <CardContent>
          <dl className="divide-y divide-slate-100 text-sm">
            <div className="flex justify-between py-2">
              <dt className="text-slate-500">Refund Amount</dt>
              <dd className="text-lg font-semibold text-slate-900 tabular-nums">
                {formatCurrency(refund.refundAmount, { currency: refund.currency })}
              </dd>
            </div>
            <div className="flex justify-between py-2">
              <dt className="text-slate-500">Refund Reference</dt>
              <dd className="font-mono text-xs">{refund.refundReference}</dd>
            </div>
            <div className="flex justify-between py-2">
              <dt className="text-slate-500">Requested By</dt>
              <dd>{refund.requestedBy}</dd>
            </div>
            <div className="flex justify-between py-2">
              <dt className="text-slate-500">Approved By</dt>
              <dd>{refund.approvedBy || "Pending"}</dd>
            </div>
            <div className="flex justify-between py-2">
              <dt className="text-slate-500">Reason</dt>
              <dd>{refund.refundReason}</dd>
            </div>
          </dl>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>Refund Audit History</CardTitle>
        </CardHeader>
        <CardContent>
          {history.length === 0 ? (
            <p className="text-sm text-slate-500">
              No additional audit events recorded in this session.
            </p>
          ) : (
            <ul className="divide-y divide-slate-100">
              {history.map((h) => (
                <li key={h.id} className="py-2.5 first:pt-0 last:pb-0">
                  <div className="flex items-center justify-between">
                    <Badge variant="outline">{h.event.replace(/_/g, " ")}</Badge>
                    <span className="text-xs text-slate-400">
                      {formatDate(h.timestamp)}
                    </span>
                  </div>
                  <p className="mt-1 text-sm text-slate-700">{h.description}</p>
                </li>
              ))}
            </ul>
          )}
        </CardContent>
      </Card>

      <ConfirmDialog
        open={approveOpen}
        title="Approve refund request?"
        description={`Approve ${refund.id} (${formatCurrency(refund.refundAmount, { currency: refund.currency })}) as ${actorName}?`}
        confirmLabel="Approve Refund"
        variant="primary"
        isLoading={approveMutation.isPending}
        onConfirm={() => {
          approveMutation.mutate(
            { refundId: refund.id, actorName, actorRole: role },
            {
              onSuccess: () => setApproveOpen(false),
              onError: (err) => {
                setActionError(
                  err instanceof Error ? err.message : "Approval failed."
                );
                setApproveOpen(false);
              },
            }
          );
        }}
        onCancel={() => setApproveOpen(false)}
      />

      <ConfirmDialog
        open={processOpen}
        title="Confirm simulated refund processing?"
        description={`Marks ${refund.id} as Successful in session mock state and deducts ${formatCurrency(refund.refundAmount, { currency: refund.currency })} from the original payment's net balance.`}
        confirmLabel="Confirm Simulated Refund"
        variant="primary"
        isLoading={processMutation.isPending}
        onConfirm={() => {
          processMutation.mutate(
            { refundId: refund.id, confirmed: true, actorName },
            {
              onSuccess: () => setProcessOpen(false),
              onError: (err) => {
                setActionError(
                  err instanceof Error ? err.message : "Processing failed."
                );
                setProcessOpen(false);
              },
            }
          );
        }}
        onCancel={() => setProcessOpen(false)}
      />

      {rejectOpen ? (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
        >
          <div
            className="fixed inset-0 bg-slate-950/50 backdrop-blur-xs"
            onClick={() => setRejectOpen(false)}
            aria-hidden="true"
          />
          <div className="relative z-10 w-full max-w-md rounded-xl border border-slate-200 bg-white p-6 shadow-xl">
            <h3 className="text-base font-semibold text-slate-900">
              Reject Refund {refund.id}
            </h3>
            <p className="mt-1 text-sm text-slate-500">
              A rejection reason is required.
            </p>
            <div className="mt-4 space-y-2">
              <Label htmlFor="ref-rej-reason" required>
                Rejection Reason
              </Label>
              <Textarea
                id="ref-rej-reason"
                value={rejectReason}
                onChange={(e) => setRejectReason(e.target.value)}
              />
            </div>
            <div className="mt-5 flex justify-end gap-2">
              <Button variant="outline" onClick={() => setRejectOpen(false)}>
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
                      refundId: refund.id,
                      actorName,
                      actorRole: role,
                      reason: rejectReason,
                    },
                    {
                      onSuccess: () => setRejectOpen(false),
                      onError: (err) => {
                        setActionError(
                          err instanceof Error ? err.message : "Reject failed."
                        );
                        setRejectOpen(false);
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
