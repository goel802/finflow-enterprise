"use client";

import { useState } from "react";
import Link from "next/link";
import {
  AlertCircle,
  ArrowLeft,
  Lock,
  RotateCcw,
  RotateCw,
} from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import { Label } from "@/components/ui/label";
import { Skeleton } from "@/components/ui/skeleton";
import { Textarea } from "@/components/ui/textarea";
import { formatCurrency, formatDate } from "@/lib/utils";
import {
  usePayoutRecordDetail,
  useRetryPayout,
  useReversePayout,
} from "../hooks/use-payouts";
import {
  PaymentMethodBadge,
  PayoutStatusBadge,
  ReconciliationStatusBadge,
} from "./payout-badges";

export function PayoutDetailView({ payoutId }: { payoutId: string }) {
  const { data, isLoading, isError, error } = usePayoutRecordDetail(payoutId);
  const retryMutation = useRetryPayout();
  const reverseMutation = useReversePayout();

  const [retryConfirmOpen, setRetryConfirmOpen] = useState(false);
  const [reverseOpen, setReverseOpen] = useState(false);
  const [reverseReason, setReverseReason] = useState("");
  const [actionError, setActionError] = useState<string | null>(null);

  if (isLoading) return <Skeleton className="h-96 w-full rounded-xl" />;

  if (isError || !data) {
    return (
      <Card className="border-red-200 bg-red-50/50">
        <CardContent className="p-6 text-sm text-red-800">
          {error instanceof Error ? error.message : "Payout record not found."}
        </CardContent>
      </Card>
    );
  }

  const { record, history } = data;

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
        <div>
          <Link
            href="/payouts/records"
            className="mb-2 inline-flex items-center gap-1.5 text-xs font-medium text-slate-500 hover:text-slate-900"
          >
            <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
            Back to Payout Records
          </Link>
          <div className="flex flex-wrap items-center gap-2.5">
            <h1 className="text-2xl font-semibold tracking-tight text-slate-900">
              Payout {record.id}
            </h1>
            <PayoutStatusBadge status={record.status} />
            <ReconciliationStatusBadge status={record.reconciliationStatus} />
          </div>
          <p className="mt-1 text-sm text-slate-500">
            {record.partnerName} ({record.partnerId}) &middot; Batch {record.batchId}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {record.status === "failed" ? (
            <Button
              size="sm"
              onClick={() => {
                setActionError(null);
                setRetryConfirmOpen(true);
              }}
            >
              <RotateCw className="h-4 w-4" aria-hidden="true" />
              Guarded Retry
            </Button>
          ) : null}
          {record.status !== "reversed" ? (
            <Button
              variant="danger"
              size="sm"
              onClick={() => {
                setActionError(null);
                setReverseReason("");
                setReverseOpen(true);
              }}
            >
              <RotateCcw className="h-4 w-4" aria-hidden="true" />
              Record Reversal
            </Button>
          ) : null}
        </div>
      </div>

      <div className="flex items-start gap-2.5 rounded-xl border border-blue-200 bg-blue-50/70 px-4 py-3 text-xs text-blue-900">
        <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-blue-600" aria-hidden="true" />
        <p>
          <strong>Mock Simulation Notice:</strong> No real bank transfer or treasury API call occurs. Bank account numbers remain masked for security.
        </p>
      </div>

      {actionError ? (
        <div
          role="alert"
          className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-800"
        >
          {actionError}
        </div>
      ) : null}

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle>Financial Breakdown</CardTitle>
          </CardHeader>
          <CardContent>
            <dl className="divide-y divide-slate-100 text-sm">
              <div className="flex justify-between py-2">
                <dt className="text-slate-500">Gross Commission</dt>
                <dd className="font-medium tabular-nums">
                  {formatCurrency(record.grossCommission)}
                </dd>
              </div>
              <div className="flex justify-between py-2">
                <dt className="text-slate-500">
                  Illustrative Deductions (Mock 5%)
                </dt>
                <dd className="text-slate-600 tabular-nums">
                  {formatCurrency(record.deductions)}
                </dd>
              </div>
              <div className="flex justify-between py-2">
                <dt className="font-semibold text-slate-900">Net Payout</dt>
                <dd className="text-lg font-semibold text-blue-700 tabular-nums">
                  {formatCurrency(record.netPayout)}
                </dd>
              </div>
              <div className="flex justify-between py-2">
                <dt className="text-slate-500">Allocated Commissions</dt>
                <dd className="font-mono text-xs text-slate-700">
                  {record.commissionIds.join(", ")}
                </dd>
              </div>
            </dl>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <div className="flex items-center gap-2">
              <Lock className="h-4 w-4 text-blue-600" aria-hidden="true" />
              <CardTitle>Settlement &amp; Idempotency</CardTitle>
            </div>
          </CardHeader>
          <CardContent>
            <dl className="divide-y divide-slate-100 text-sm">
              <div className="flex justify-between py-2">
                <dt className="text-slate-500">Masked Account</dt>
                <dd className="font-mono font-medium">
                  {record.maskedBankAccount}
                </dd>
              </div>
              <div className="flex justify-between py-2">
                <dt className="text-slate-500">Payment Method</dt>
                <dd><PaymentMethodBadge method={record.paymentMethod} /></dd>
              </div>
              <div className="flex justify-between py-2">
                <dt className="text-slate-500">Payment Reference</dt>
                <dd className="font-mono text-xs">{record.paymentReference}</dd>
              </div>
              <div className="flex justify-between py-2">
                <dt className="text-slate-500">Idempotency Key</dt>
                <dd className="font-mono text-xs text-slate-600">
                  {record.idempotencyKey}
                </dd>
              </div>
              <div className="flex justify-between py-2">
                <dt className="text-slate-500">Payout Date</dt>
                <dd>{formatDate(record.payoutDate)}</dd>
              </div>
            </dl>
          </CardContent>
        </Card>
      </div>

      <Card>
        <CardHeader>
          <CardTitle>Payout Audit History</CardTitle>
        </CardHeader>
        <CardContent>
          {history.length === 0 ? (
            <p className="text-sm text-slate-500">
              No additional history entries for this record in the current session.
            </p>
          ) : (
            <ul className="divide-y divide-slate-100">
              {history.map((h) => (
                <li key={h.id} className="py-3 first:pt-0 last:pb-0">
                  <div className="flex items-center justify-between gap-2">
                    <Badge variant="outline">{h.event.replace(/_/g, " ")}</Badge>
                    <span className="text-xs text-slate-400">
                      {formatDate(h.timestamp)}
                    </span>
                  </div>
                  <p className="mt-1 text-sm text-slate-700">{h.description}</p>
                  <p className="mt-0.5 text-xs text-slate-400">Actor: {h.actor}</p>
                </li>
              ))}
            </ul>
          )}
        </CardContent>
      </Card>

      <ConfirmDialog
        open={retryConfirmOpen}
        title="Confirm guarded retry?"
        description={`Retry ${record.id} with a fresh idempotency key. It will enter Processing and require reconciliation before Paid status.`}
        confirmLabel="Initiate Retry"
        variant="primary"
        isLoading={retryMutation.isPending}
        onConfirm={() => {
          retryMutation.mutate(
            {
              payoutId: record.id,
              idempotencyKey: `idem-retry-${record.id}-${record.retryCount + 1}`,
            },
            {
              onSuccess: () => setRetryConfirmOpen(false),
              onError: (err) => {
                setActionError(err instanceof Error ? err.message : "Retry failed.");
                setRetryConfirmOpen(false);
              },
            }
          );
        }}
        onCancel={() => setRetryConfirmOpen(false)}
      />

      {reverseOpen ? (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
        >
          <div
            className="fixed inset-0 bg-slate-950/50 backdrop-blur-xs"
            onClick={() => setReverseOpen(false)}
            aria-hidden="true"
          />
          <div className="relative z-10 w-full max-w-md rounded-xl border border-slate-200 bg-white p-6 shadow-xl">
            <h3 className="text-base font-semibold text-slate-900">
              Record Non-Destructive Reversal
            </h3>
            <p className="mt-1 text-sm text-slate-500">
              Creates a separate negative reversal entry linked to {record.id}.
            </p>
            <div className="mt-4 space-y-2">
              <Label htmlFor="rev-reason" required>
                Reversal Reason
              </Label>
              <Textarea
                id="rev-reason"
                value={reverseReason}
                onChange={(e) => setReverseReason(e.target.value)}
                placeholder="Explain reason for reversal..."
              />
            </div>
            <div className="mt-5 flex justify-end gap-2">
              <Button variant="outline" onClick={() => setReverseOpen(false)}>
                Cancel
              </Button>
              <Button
                variant="danger"
                disabled={reverseMutation.isPending}
                onClick={() => {
                  if (!reverseReason.trim()) {
                    setActionError("Reversal reason is required.");
                    return;
                  }
                  reverseMutation.mutate(
                    { payoutId: record.id, reason: reverseReason },
                    {
                      onSuccess: () => setReverseOpen(false),
                      onError: (err) =>
                        setActionError(
                          err instanceof Error ? err.message : "Reversal failed."
                        ),
                    }
                  );
                }}
              >
                Confirm Reversal
              </Button>
            </div>
          </div>
        </div>
      ) : null}
    </div>
  );
}
