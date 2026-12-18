"use client";

import { useState } from "react";
import Link from "next/link";
import { AlertCircle, ArrowLeft, CheckCircle2 } from "lucide-react";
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
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { formatCurrency, formatDate } from "@/lib/utils";
import {
  useManualMatchReconciliation,
  usePaymentReconciliationDetail,
} from "../hooks/use-payments";
import { PaymentReconciliationBadge } from "./payment-badges";

export function PaymentReconciliationDetailView({
  reconciliationId,
}: {
  reconciliationId: string;
}) {
  const { data, isLoading, isError, error } =
    usePaymentReconciliationDetail(reconciliationId);
  const manualMatchMutation = useManualMatchReconciliation();

  const [selectedStatementId, setSelectedStatementId] = useState<string | null>(
    null
  );
  const [matchError, setMatchError] = useState<string | null>(null);

  if (isLoading) return <Skeleton className="h-96 w-full rounded-xl" />;

  if (isError || !data) {
    return (
      <Card className="border-red-200 bg-red-50/50">
        <CardContent className="p-6 text-sm text-red-800">
          {error instanceof Error ? error.message : "Record not found."}
        </CardContent>
      </Card>
    );
  }

  const { record, statements, history } = data;
  const availableStatements = statements.filter(
    (s) => !s.matchedReconciliationId
  );

  return (
    <div className="space-y-6">
      <div>
        <Link
          href="/payments/reconciliation"
          className="mb-2 inline-flex items-center gap-1.5 text-xs font-medium text-slate-500 hover:text-slate-900"
        >
          <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
          Back to Reconciliation
        </Link>
        <div className="flex flex-wrap items-center gap-2.5">
          <h1 className="text-2xl font-semibold tracking-tight text-slate-900">
            {record.id}
          </h1>
          <PaymentReconciliationBadge status={record.status} />
        </div>
        <p className="mt-1 text-sm text-slate-500">
          Payment{" "}
          <Link
            href={`/payments/${record.paymentId}`}
            className="font-mono text-blue-600 hover:underline"
          >
            {record.paymentId}
          </Link>{" "}
          &middot; Reference {record.paymentReference}
        </p>
      </div>

      {matchError ? (
        <div
          role="alert"
          className="flex items-center gap-2.5 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-800"
        >
          <AlertCircle className="h-4 w-4 shrink-0 text-red-600" aria-hidden="true" />
          <p>{matchError}</p>
        </div>
      ) : null}

      <Card>
        <CardHeader>
          <CardTitle>Comparison Summary</CardTitle>
        </CardHeader>
        <CardContent>
          <dl className="divide-y divide-slate-100 text-sm">
            <div className="flex justify-between py-2">
              <dt className="text-slate-500">Customer</dt>
              <dd className="font-medium text-slate-900">{record.customerName}</dd>
            </div>
            <div className="flex justify-between py-2">
              <dt className="text-slate-500">Expected Internal Amount</dt>
              <dd className="font-semibold tabular-nums">
                {formatCurrency(record.expectedAmount, { currency: record.currency })}
              </dd>
            </div>
            <div className="flex justify-between py-2">
              <dt className="text-slate-500">Matched Statement Amount</dt>
              <dd className="font-semibold tabular-nums">
                {record.statementAmount !== null
                  ? formatCurrency(record.statementAmount, {
                      currency: record.currency,
                    })
                  : "Not matched yet"}
              </dd>
            </div>
            <div className="flex justify-between py-2">
              <dt className="text-slate-500">Notes</dt>
              <dd className="text-slate-700">{record.notes || "—"}</dd>
            </div>
          </dl>
        </CardContent>
      </Card>

      {record.status !== "matched" ? (
        <Card>
          <CardHeader>
            <div>
              <CardTitle>Manual Match Against Simulated Bank Statements</CardTitle>
              <CardDescription>
                Amounts must match exactly. Previously matched statements cannot be reused.
              </CardDescription>
            </div>
          </CardHeader>
          <CardContent className="px-0 pb-2">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Statement ID</TableHead>
                  <TableHead>Reference</TableHead>
                  <TableHead>Value Date</TableHead>
                  <TableHead className="text-right">Amount</TableHead>
                  <TableHead className="text-right">Action</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {availableStatements.map((s) => (
                  <TableRow key={s.id}>
                    <TableCell className="font-mono text-xs">{s.id}</TableCell>
                    <TableCell className="font-mono text-xs">
                      {s.statementReference}
                    </TableCell>
                    <TableCell>{s.valueDate}</TableCell>
                    <TableCell className="text-right font-semibold tabular-nums">
                      {formatCurrency(s.amount, { currency: s.currency })}
                    </TableCell>
                    <TableCell className="text-right">
                      <Button
                        variant="outline"
                        size="sm"
                        onClick={() => {
                          setMatchError(null);
                          setSelectedStatementId(s.id);
                        }}
                      >
                        <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
                        Match
                      </Button>
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </CardContent>
        </Card>
      ) : null}

      <Card>
        <CardHeader>
          <CardTitle>Reconciliation History</CardTitle>
        </CardHeader>
        <CardContent>
          {history.length === 0 ? (
            <p className="text-sm text-slate-500">
              No audit events recorded yet for this item.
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
        open={Boolean(selectedStatementId)}
        title="Confirm manual reconciliation match?"
        description={`Match ${record.id} against simulated bank statement ${selectedStatementId}?`}
        confirmLabel="Confirm Match"
        variant="primary"
        isLoading={manualMatchMutation.isPending}
        onConfirm={() => {
          if (!selectedStatementId) return;
          manualMatchMutation.mutate(
            {
              reconciliationId: record.id,
              statementId: selectedStatementId,
              actorName: "Elena Vance (Finance Manager)",
            },
            {
              onSuccess: () => setSelectedStatementId(null),
              onError: (err) => {
                setMatchError(
                  err instanceof Error ? err.message : "Match failed."
                );
                setSelectedStatementId(null);
              },
            }
          );
        }}
        onCancel={() => setSelectedStatementId(null)}
      />
    </div>
  );
}
