"use client";

import { useState } from "react";
import Link from "next/link";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import {
  AlertCircle,
  ArrowLeft,
  RotateCcw,
  RotateCw,
} from "lucide-react";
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
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { Textarea } from "@/components/ui/textarea";
import { formatCurrency, formatDate } from "@/lib/utils";
import {
  usePaymentTransactionDetail,
  useRequestRefund,
  useRetryPayment,
} from "../hooks/use-payments";
import {
  requestRefundSchema,
  type RequestRefundValues,
} from "../schemas/payment.schema";
import {
  AllocationStatusBadge,
  PaymentMethodLabelBadge,
  PaymentReconciliationBadge,
  PaymentStatusBadge,
  RefundStatusBadge,
} from "./payment-badges";

export function PaymentDetailView({ paymentId }: { paymentId: string }) {
  const { data, isLoading, isError, error } =
    usePaymentTransactionDetail(paymentId);
  const retryMutation = useRetryPayment();
  const refundMutation = useRequestRefund(paymentId);

  const [retryOpen, setRetryOpen] = useState(false);
  const [actionError, setActionError] = useState<string | null>(null);
  const [refundSuccess, setRefundSuccess] = useState<string | null>(null);

  const {
    register,
    reset,
    handleSubmit,
    formState: { errors },
  } = useForm<RequestRefundValues>({
    resolver: zodResolver(requestRefundSchema),
    defaultValues: { refundAmount: 0, refundReason: "" },
  });

  if (isLoading) return <Skeleton className="h-96 w-full rounded-xl" />;

  if (isError || !data) {
    return (
      <Card className="border-red-200 bg-red-50/50">
        <CardContent className="p-6 text-sm text-red-800">
          {error instanceof Error ? error.message : "Transaction not found."}
        </CardContent>
      </Card>
    );
  }

  const { transaction: tx, allocations, refunds, history } = data;
  const canRequestRefund =
    tx.paymentStatus === "successful" && tx.netAmount > 0;

  function onRequestRefund(values: RequestRefundValues) {
    setActionError(null);
    setRefundSuccess(null);
    refundMutation.mutate(
      { values, actorName: "Marcus Holloway (Payments Operator)" },
      {
        onSuccess: (created) => {
          setRefundSuccess(
            `Refund request ${created.id} submitted for approval.`
          );
          reset();
        },
        onError: (err) => {
          setActionError(
            err instanceof Error ? err.message : "Refund request failed."
          );
        },
      }
    );
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-4 lg:flex-row lg:items-start lg:justify-between">
        <div>
          <Link
            href="/payments/transactions"
            className="mb-2 inline-flex items-center gap-1.5 text-xs font-medium text-slate-500 hover:text-slate-900"
          >
            <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
            Back to Transactions
          </Link>
          <div className="flex flex-wrap items-center gap-2">
            <h1 className="text-2xl font-semibold tracking-tight text-slate-900">
              {tx.id}
            </h1>
            <PaymentStatusBadge status={tx.paymentStatus} />
            <AllocationStatusBadge status={tx.allocationStatus} />
            <PaymentReconciliationBadge status={tx.reconciliationStatus} />
          </div>
          <p className="mt-1 text-sm text-slate-500">
            {tx.customerName} ({tx.customerId}) &middot; Invoice{" "}
            <Link
              href={`/invoices/${tx.invoiceId}`}
              className="font-mono text-blue-600 hover:underline"
            >
              {tx.invoiceId}
            </Link>
          </p>
        </div>

        {tx.paymentStatus === "failed" && tx.refundAmount === 0 ? (
          <Button size="sm" onClick={() => setRetryOpen(true)}>
            <RotateCw className="h-4 w-4" aria-hidden="true" />
            Guarded Retry
          </Button>
        ) : null}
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

      {refundSuccess ? (
        <div className="rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-900">
          {refundSuccess}
        </div>
      ) : null}

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle>Collection Summary</CardTitle>
          </CardHeader>
          <CardContent>
            <dl className="divide-y divide-slate-100 text-sm">
              <div className="flex justify-between py-2">
                <dt className="text-slate-500">Gross Amount</dt>
                <dd className="font-medium tabular-nums">
                  {formatCurrency(tx.grossAmount, { currency: tx.currency })}
                </dd>
              </div>
              <div className="flex justify-between py-2">
                <dt className="text-slate-500">Refunded Amount</dt>
                <dd className="text-red-600 tabular-nums">
                  -{formatCurrency(tx.refundAmount, { currency: tx.currency })}
                </dd>
              </div>
              <div className="flex justify-between py-2">
                <dt className="font-semibold text-slate-900">Net Amount</dt>
                <dd className="text-lg font-semibold text-blue-700 tabular-nums">
                  {formatCurrency(tx.netAmount, { currency: tx.currency })}
                </dd>
              </div>
              <div className="flex justify-between py-2">
                <dt className="text-slate-500">Payment Method</dt>
                <dd><PaymentMethodLabelBadge method={tx.paymentMethod} /></dd>
              </div>
              <div className="flex justify-between py-2">
                <dt className="text-slate-500">Reference / Idempotency</dt>
                <dd className="font-mono text-xs text-slate-700">
                  {tx.paymentReference} &middot; {tx.idempotencyKey}
                </dd>
              </div>
            </dl>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <div className="flex items-center gap-2">
              <RotateCcw className="h-4 w-4 text-blue-600" aria-hidden="true" />
              <CardTitle>Request Refund</CardTitle>
            </div>
            <CardDescription>
              Refunds cannot exceed remaining unrefunded balance ({formatCurrency(tx.netAmount, { currency: tx.currency })}).
            </CardDescription>
          </CardHeader>
          <CardContent>
            {!canRequestRefund ? (
              <p className="text-sm text-slate-500">
                Only Successful payments with positive net balance are eligible for refunds.
              </p>
            ) : (
              <form
                onSubmit={handleSubmit(onRequestRefund)}
                noValidate
                className="space-y-3"
              >
                <div className="space-y-1">
                  <Label htmlFor="ref-amt" required>
                    Refund Amount ({tx.currency})
                  </Label>
                  <Input
                    id="ref-amt"
                    type="number"
                    step="0.01"
                    {...register("refundAmount", { valueAsNumber: true })}
                  />
                  {errors.refundAmount ? (
                    <p role="alert" className="text-xs text-red-600">
                      {errors.refundAmount.message}
                    </p>
                  ) : null}
                </div>

                <div className="space-y-1">
                  <Label htmlFor="ref-reason" required>
                    Refund Reason
                  </Label>
                  <Textarea
                    id="ref-reason"
                    placeholder="Reason for full or partial refund..."
                    {...register("refundReason")}
                  />
                  {errors.refundReason ? (
                    <p role="alert" className="text-xs text-red-600">
                      {errors.refundReason.message}
                    </p>
                  ) : null}
                </div>

                <Button type="submit" disabled={refundMutation.isPending}>
                  {refundMutation.isPending ? "Submitting..." : "Submit Refund Request"}
                </Button>
              </form>
            )}
          </CardContent>
        </Card>
      </div>

      {/* Allocations */}
      <Card>
        <CardHeader>
          <div>
            <CardTitle>Payment Allocations ({allocations.length})</CardTitle>
            <CardDescription>
              Allocated: {formatCurrency(tx.allocatedAmount, { currency: tx.currency })} &middot; Unallocated: {formatCurrency(tx.unallocatedAmount, { currency: tx.currency })}
            </CardDescription>
          </div>
        </CardHeader>
        <CardContent className="px-0 pb-2">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Allocation ID</TableHead>
                <TableHead>Invoice ID</TableHead>
                <TableHead>Date</TableHead>
                <TableHead>Status</TableHead>
                <TableHead className="text-right">Amount</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {allocations.map((a) => (
                <TableRow key={a.id}>
                  <TableCell className="font-mono text-xs">{a.id}</TableCell>
                  <TableCell className="font-mono text-xs text-blue-600">
                    <Link href={`/invoices/${a.invoiceId}`} className="hover:underline">
                      {a.invoiceId}
                    </Link>
                  </TableCell>
                  <TableCell>{a.allocationDate}</TableCell>
                  <TableCell>
                    <AllocationStatusBadge status={a.status} />
                  </TableCell>
                  <TableCell className="text-right font-semibold tabular-nums">
                    {formatCurrency(a.allocatedAmount, { currency: tx.currency })}
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </CardContent>
      </Card>

      {/* Related Refunds */}
      {refunds.length > 0 ? (
        <Card>
          <CardHeader>
            <CardTitle>Related Refunds ({refunds.length})</CardTitle>
          </CardHeader>
          <CardContent className="px-0 pb-2">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Refund ID</TableHead>
                  <TableHead>Reason</TableHead>
                  <TableHead>Status</TableHead>
                  <TableHead className="text-right">Amount</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {refunds.map((r) => (
                  <TableRow key={r.id}>
                    <TableCell className="font-mono text-xs font-semibold">
                      <Link
                        href={`/payments/refunds/${r.id}`}
                        className="text-blue-600 hover:underline"
                      >
                        {r.id}
                      </Link>
                    </TableCell>
                    <TableCell>{r.refundReason}</TableCell>
                    <TableCell>
                      <RefundStatusBadge status={r.status} />
                    </TableCell>
                    <TableCell className="text-right font-semibold tabular-nums">
                      {formatCurrency(r.refundAmount, { currency: r.currency })}
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </CardContent>
        </Card>
      ) : null}

      {/* Audit History */}
      <Card>
        <CardHeader>
          <CardTitle>Audit History</CardTitle>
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
        open={retryOpen}
        title="Confirm guarded retry?"
        description={`Retry ${tx.id} with a fresh idempotency key.`}
        confirmLabel="Confirm Retry"
        variant="primary"
        isLoading={retryMutation.isPending}
        onConfirm={() => {
          retryMutation.mutate(
            {
              paymentId: tx.id,
              idempotencyKey: `idem-retry-${tx.id}-${tx.retryCount + 1}`,
              actorName: "Elena Vance (Finance Manager)",
            },
            { onSuccess: () => setRetryOpen(false) }
          );
        }}
        onCancel={() => setRetryOpen(false)}
      />
    </div>
  );
}
