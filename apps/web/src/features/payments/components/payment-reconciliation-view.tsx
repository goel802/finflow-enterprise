"use client";

import { useState } from "react";
import Link from "next/link";
import { Download, Eye, GitCompareArrows, Play, Search } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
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
import { formatCurrency } from "@/lib/utils";
import { RECONCILIATION_STATUS_LABELS } from "../data/payments.mock";
import {
  usePaymentReconciliation,
  useRunAutoReconciliation,
} from "../hooks/use-payments";
import { PaymentReconciliationBadge } from "./payment-badges";
import { PaymentSubnav } from "./payment-subnav";
import type {
  PaymentReconciliationRecord,
  PaymentReconciliationStatus,
} from "../types/payment.types";

function exportReconciliationCsv(records: PaymentReconciliationRecord[]) {
  const headers = [
    "Reconciliation ID",
    "Payment ID",
    "Reference",
    "Customer",
    "Expected Amount",
    "Statement Amount",
    "Date",
    "Status",
  ];
  const rows = records.map((r) => [
    r.id,
    r.paymentId,
    r.paymentReference,
    r.customerName,
    String(r.expectedAmount),
    r.statementAmount !== null ? String(r.statementAmount) : "",
    r.transactionDate,
    RECONCILIATION_STATUS_LABELS[r.status],
  ]);
  const csv = [headers, ...rows]
    .map((r) => r.map((v) => `"${String(v).replace(/"/g, '""')}"`).join(","))
    .join("\n");
  const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = `finflow-payment-reconciliation-${new Date().toISOString().slice(0, 10)}.csv`;
  a.click();
  URL.revokeObjectURL(url);
}

export function PaymentReconciliationView() {
  const [status, setStatus] = useState<PaymentReconciliationStatus | "all">(
    "all"
  );
  const [search, setSearch] = useState("");
  const [autoMsg, setAutoMsg] = useState<string | null>(null);

  const { data, isLoading } = usePaymentReconciliation(status);
  const autoMatchMutation = useRunAutoReconciliation();

  const records = (data?.records ?? []).filter((r) => {
    if (!search.trim()) return true;
    const q = search.trim().toLowerCase();
    return (
      r.id.toLowerCase().includes(q) ||
      r.paymentReference.toLowerCase().includes(q) ||
      r.paymentId.toLowerCase().includes(q) ||
      r.customerName.toLowerCase().includes(q)
    );
  });

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <div className="flex items-center gap-2.5">
            <h1 className="text-2xl font-semibold tracking-tight text-slate-900">
              Payment Reconciliation
            </h1>
            <Badge variant="outline">Simulated Bank Statements</Badge>
          </div>
          <p className="mt-1 text-sm text-slate-500">
            Auto-match or manually reconcile internal collections against simulated bank statement entries.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <Button
            variant="outline"
            onClick={() => exportReconciliationCsv(records)}
            disabled={records.length === 0}
          >
            <Download className="h-4 w-4" aria-hidden="true" />
            Export CSV
          </Button>
          <Button
            disabled={autoMatchMutation.isPending}
            onClick={() => {
              setAutoMsg(null);
              autoMatchMutation.mutate("Elena Vance (Finance Manager)", {
                onSuccess: (count) =>
                  setAutoMsg(
                    `Auto-reconciliation complete: ${count} record(s) matched by reference and exact amount.`
                  ),
              });
            }}
          >
            <Play className="h-4 w-4" aria-hidden="true" />
            Run Auto-Match
          </Button>
        </div>
      </div>

      <PaymentSubnav />

      {autoMsg ? (
        <div className="rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-900">
          {autoMsg}
        </div>
      ) : null}

      <Card>
        <div className="flex flex-col gap-3 border-b border-slate-200 p-4 sm:flex-row sm:items-center sm:justify-between">
          <div className="relative w-full sm:max-w-sm">
            <Search
              aria-hidden="true"
              className="pointer-events-none absolute top-2.5 left-3 h-4 w-4 text-slate-400"
            />
            <Input
              type="search"
              aria-label="Search reconciliation"
              placeholder="Search reference, payment ID, customer..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              className="pl-9"
            />
          </div>

          <Select
            aria-label="Filter by reconciliation status"
            value={status}
            onChange={(e) =>
              setStatus(e.target.value as PaymentReconciliationStatus | "all")
            }
          >
            <option value="all">All Statuses</option>
            {Object.entries(RECONCILIATION_STATUS_LABELS).map(([val, lbl]) => (
              <option key={val} value={val}>
                {lbl}
              </option>
            ))}
          </Select>
        </div>

        <CardContent className="px-0 pb-2">
          {isLoading ? (
            <div className="space-y-3 p-6">
              {Array.from({ length: 6 }).map((_, i) => (
                <Skeleton key={i} className="h-12 w-full" />
              ))}
            </div>
          ) : records.length === 0 ? (
            <div className="p-6">
              <EmptyState
                icon={GitCompareArrows}
                title="No reconciliation records found"
                description="Adjust your search or status filter."
              />
            </div>
          ) : (
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Recon ID</TableHead>
                  <TableHead>Payment Reference</TableHead>
                  <TableHead>Customer</TableHead>
                  <TableHead className="text-right">Expected</TableHead>
                  <TableHead className="text-right">Statement</TableHead>
                  <TableHead>Status</TableHead>
                  <TableHead className="text-right">Details</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {records.map((r) => (
                  <TableRow key={r.id}>
                    <TableCell className="font-mono text-xs font-semibold">
                      <Link
                        href={`/payments/reconciliation/${r.id}`}
                        className="text-blue-600 hover:underline"
                      >
                        {r.id}
                      </Link>
                    </TableCell>
                    <TableCell className="font-mono text-xs">
                      {r.paymentReference}
                    </TableCell>
                    <TableCell className="font-medium text-slate-900">
                      {r.customerName}
                    </TableCell>
                    <TableCell className="text-right tabular-nums">
                      {formatCurrency(r.expectedAmount, { currency: r.currency })}
                    </TableCell>
                    <TableCell className="text-right tabular-nums">
                      {r.statementAmount !== null
                        ? formatCurrency(r.statementAmount, {
                            currency: r.currency,
                          })
                        : "—"}
                    </TableCell>
                    <TableCell>
                      <PaymentReconciliationBadge status={r.status} />
                    </TableCell>
                    <TableCell className="text-right">
                      <Link
                        href={`/payments/reconciliation/${r.id}`}
                        aria-label={`View reconciliation ${r.id}`}
                        className="inline-flex h-8 w-8 items-center justify-center rounded-md text-slate-500 hover:bg-slate-100 hover:text-slate-900"
                      >
                        <Eye className="h-4 w-4" aria-hidden="true" />
                      </Link>
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
