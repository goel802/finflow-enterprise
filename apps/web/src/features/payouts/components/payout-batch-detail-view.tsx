"use client";

import { useState } from "react";
import Link from "next/link";
import { AlertCircle, ArrowLeft, Play } from "lucide-react";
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
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { formatCurrency, formatDate } from "@/lib/utils";
import { usePayoutBatchDetail, useProcessBatch } from "../hooks/use-payouts";
import { PayoutStatusBadge } from "./payout-badges";

export function PayoutBatchDetailView({ batchId }: { batchId: string }) {
  const { data, isLoading, isError, error } = usePayoutBatchDetail(batchId);
  const processMutation = useProcessBatch();
  const [confirmProcess, setConfirmProcess] = useState(false);
  const [processError, setProcessError] = useState<string | null>(null);

  if (isLoading) return <Skeleton className="h-96 w-full rounded-xl" />;

  if (isError || !data) {
    return (
      <Card className="border-red-200 bg-red-50/50">
        <CardContent className="p-6 text-sm text-red-800">
          {error instanceof Error ? error.message : "Batch not found."}
        </CardContent>
      </Card>
    );
  }

  const { batch, records } = data;
  const canProcess = batch.status === "approved";

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
        <div>
          <Link
            href="/payouts/batches"
            className="mb-2 inline-flex items-center gap-1.5 text-xs font-medium text-slate-500 hover:text-slate-900"
          >
            <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
            Back to Batches
          </Link>
          <div className="flex flex-wrap items-center gap-2.5">
            <h1 className="text-2xl font-semibold tracking-tight text-slate-900">
              {batch.id}
            </h1>
            <PayoutStatusBadge status={batch.status} />
          </div>
          <p className="mt-1 text-sm text-slate-500">
            {batch.periodLabel} &middot; Submitted by {batch.submittedBy} on{" "}
            {formatDate(batch.submittedAt)}
          </p>
        </div>

        <Button
          disabled={!canProcess || processMutation.isPending}
          onClick={() => {
            setProcessError(null);
            setConfirmProcess(true);
          }}
        >
          <Play className="h-4 w-4" aria-hidden="true" />
          Simulate Processing
        </Button>
      </div>

      {processError ? (
        <div
          role="alert"
          className="flex items-center gap-2 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-800"
        >
          <AlertCircle className="h-4 w-4 shrink-0 text-red-600" aria-hidden="true" />
          <p>{processError}</p>
        </div>
      ) : null}

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-4">
        <Card>
          <CardContent className="p-4">
            <p className="text-xs text-slate-500">Gross Amount</p>
            <p className="mt-1 text-xl font-semibold tabular-nums">
              {formatCurrency(batch.grossAmount)}
            </p>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="p-4">
            <p className="text-xs text-slate-500">Mock Deductions</p>
            <p className="mt-1 text-xl font-semibold tabular-nums">
              {formatCurrency(batch.deductions)}
            </p>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="p-4">
            <p className="text-xs text-slate-500">Net Payable</p>
            <p className="mt-1 text-xl font-semibold text-blue-700 tabular-nums">
              {formatCurrency(batch.netAmount)}
            </p>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="p-4">
            <p className="text-xs text-slate-500">Idempotency Key</p>
            <p className="mt-1 truncate font-mono text-xs text-slate-700">
              {batch.idempotencyKey}
            </p>
          </CardContent>
        </Card>
      </div>

      <Card>
        <CardHeader>
          <div>
            <CardTitle>Partner Breakdown</CardTitle>
            <CardDescription>
              Masked payout accounts and allocated commission counts per partner.
            </CardDescription>
          </div>
        </CardHeader>
        <CardContent className="px-0 pb-2">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Partner</TableHead>
                <TableHead>Masked Account</TableHead>
                <TableHead>Commissions</TableHead>
                <TableHead className="text-right">Gross</TableHead>
                <TableHead className="text-right">Deductions</TableHead>
                <TableHead className="text-right">Net Payable</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {batch.partnerBreakdown.map((part) => (
                <TableRow key={part.partnerId}>
                  <TableCell className="font-medium text-slate-900">
                    {part.partnerName}
                  </TableCell>
                  <TableCell className="font-mono text-xs">
                    {part.maskedBankAccount}
                  </TableCell>
                  <TableCell className="font-mono text-xs text-slate-600">
                    {part.commissionIds.join(", ")}
                  </TableCell>
                  <TableCell className="text-right tabular-nums">
                    {formatCurrency(part.grossAmount)}
                  </TableCell>
                  <TableCell className="text-right text-slate-500 tabular-nums">
                    {formatCurrency(part.deductions)}
                  </TableCell>
                  <TableCell className="text-right font-semibold tabular-nums">
                    {formatCurrency(part.netAmount)}
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </CardContent>
      </Card>

      {records.length > 0 ? (
        <Card>
          <CardHeader>
            <CardTitle>Generated Payout Records ({records.length})</CardTitle>
          </CardHeader>
          <CardContent className="px-0 pb-2">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Payout ID</TableHead>
                  <TableHead>Partner</TableHead>
                  <TableHead>Reference</TableHead>
                  <TableHead>Status</TableHead>
                  <TableHead className="text-right">Net</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {records.map((r) => (
                  <TableRow key={r.id}>
                    <TableCell className="font-mono text-xs font-semibold">
                      <Link
                        href={`/payouts/${r.id}`}
                        className="text-blue-600 hover:underline"
                      >
                        {r.id}
                      </Link>
                    </TableCell>
                    <TableCell>{r.partnerName}</TableCell>
                    <TableCell className="font-mono text-xs">
                      {r.paymentReference}
                    </TableCell>
                    <TableCell>
                      <PayoutStatusBadge status={r.status} />
                    </TableCell>
                    <TableCell className="text-right font-semibold tabular-nums">
                      {formatCurrency(r.netPayout)}
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </CardContent>
        </Card>
      ) : null}

      <ConfirmDialog
        open={confirmProcess}
        title="Initiate simulated batch processing?"
        description={`Only approved batches can enter processing. This generates simulated payout records for ${batch.id} with an idempotency key. Records require reconciliation before reaching Paid status.`}
        confirmLabel="Start Simulated Processing"
        variant="primary"
        isLoading={processMutation.isPending}
        onConfirm={() => {
          processMutation.mutate(
            {
              batchId: batch.id,
              idempotencyKey: `idem-proc-${batch.id}-1`,
            },
            {
              onSuccess: () => setConfirmProcess(false),
              onError: (err) => {
                setProcessError(
                  err instanceof Error ? err.message : "Processing failed."
                );
                setConfirmProcess(false);
              },
            }
          );
        }}
        onCancel={() => setConfirmProcess(false)}
      />
    </div>
  );
}
