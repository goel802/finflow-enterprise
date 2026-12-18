"use client";

import { useState } from "react";
import Link from "next/link";
import { AlertTriangle, CheckCircle2, GitCompareArrows, Search } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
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
import { formatCurrency } from "@/lib/utils";
import { RECONCILIATION_STATUS_LABELS } from "../data/payouts.mock";
import {
  useReconcileItem,
  useReconciliationList,
} from "../hooks/use-payouts";
import { ReconciliationStatusBadge } from "./payout-badges";
import { PayoutSubnav } from "./payout-subnav";
import type {
  ReconciliationItem,
  ReconciliationStatus,
} from "../types/payout.types";

export function PayoutReconciliationView() {
  const [statusFilter, setStatusFilter] = useState<
    ReconciliationStatus | "all"
  >("all");
  const [search, setSearch] = useState("");
  const [matchTarget, setMatchTarget] = useState<ReconciliationItem | null>(
    null
  );
  const [actualAmountInput, setActualAmountInput] = useState("");

  const { data: items = [], isLoading } = useReconciliationList(statusFilter);
  const reconcileMutation = useReconcileItem();

  const filtered = items.filter((item) => {
    if (!search.trim()) return true;
    const q = search.trim().toLowerCase();
    return (
      item.paymentReference.toLowerCase().includes(q) ||
      item.payoutId.toLowerCase().includes(q) ||
      item.partnerName.toLowerCase().includes(q)
    );
  });

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight text-slate-900">
          Payout Reconciliation
        </h1>
        <p className="mt-1 text-sm text-slate-500">
          Match simulated bank settlement references against expected payout amounts. Only matched records qualify for Paid status.
        </p>
      </div>

      <PayoutSubnav />

      <Card>
        <div className="flex flex-col gap-3 border-b border-slate-200 p-4 sm:flex-row sm:items-center sm:justify-between">
          <div className="relative w-full sm:max-w-sm">
            <Search
              aria-hidden="true"
              className="pointer-events-none absolute top-2.5 left-3 h-4 w-4 text-slate-400"
            />
            <Input
              type="search"
              aria-label="Search reconciliation records"
              placeholder="Search reference, payout ID, partner..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              className="pl-9"
            />
          </div>

          <Select
            aria-label="Filter by reconciliation status"
            value={statusFilter}
            onChange={(e) =>
              setStatusFilter(e.target.value as ReconciliationStatus | "all")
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
              {Array.from({ length: 4 }).map((_, i) => (
                <Skeleton key={i} className="h-12 w-full" />
              ))}
            </div>
          ) : filtered.length === 0 ? (
            <div className="p-6">
              <EmptyState
                icon={GitCompareArrows}
                title="No reconciliation items found"
                description="Adjust your search or status filter."
              />
            </div>
          ) : (
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Payment Reference</TableHead>
                  <TableHead>Payout ID</TableHead>
                  <TableHead>Partner</TableHead>
                  <TableHead className="text-right">Expected</TableHead>
                  <TableHead className="text-right">Actual</TableHead>
                  <TableHead>Date</TableHead>
                  <TableHead>Status</TableHead>
                  <TableHead className="text-right">Action</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {filtered.map((item) => (
                  <TableRow key={item.id}>
                    <TableCell className="font-mono text-xs font-semibold">
                      {item.paymentReference}
                    </TableCell>
                    <TableCell className="font-mono text-xs">
                      <Link
                        href={`/payouts/${item.payoutId}`}
                        className="text-blue-600 hover:underline"
                      >
                        {item.payoutId}
                      </Link>
                    </TableCell>
                    <TableCell className="font-medium text-slate-900">
                      {item.partnerName}
                      {item.status === "amount_mismatch" ? (
                        <p className="mt-0.5 flex items-center gap-1 text-xs text-amber-700">
                          <AlertTriangle className="h-3 w-3" aria-hidden="true" />
                          {item.notes}
                        </p>
                      ) : null}
                    </TableCell>
                    <TableCell className="text-right tabular-nums">
                      {formatCurrency(item.expectedAmount)}
                    </TableCell>
                    <TableCell className="text-right tabular-nums">
                      {item.actualAmount !== null
                        ? formatCurrency(item.actualAmount)
                        : "—"}
                    </TableCell>
                    <TableCell className="text-slate-500">
                      {item.transactionDate}
                    </TableCell>
                    <TableCell>
                      <ReconciliationStatusBadge status={item.status} />
                    </TableCell>
                    <TableCell className="text-right">
                      {item.status === "matched" ? (
                        <span className="inline-flex items-center gap-1 text-xs font-medium text-emerald-600">
                          <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
                          Matched
                        </span>
                      ) : (
                        <Button
                          variant="outline"
                          size="sm"
                          onClick={() => {
                            setMatchTarget(item);
                            setActualAmountInput(String(item.expectedAmount));
                          }}
                        >
                          Manual Match
                        </Button>
                      )}
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          )}
        </CardContent>
      </Card>

      {matchTarget ? (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
        >
          <div
            className="fixed inset-0 bg-slate-950/50 backdrop-blur-xs"
            onClick={() => setMatchTarget(null)}
            aria-hidden="true"
          />
          <div className="relative z-10 w-full max-w-md rounded-xl border border-slate-200 bg-white p-6 shadow-xl">
            <h3 className="text-base font-semibold text-slate-900">
              Mock Manual Reconciliation
            </h3>
            <p className="mt-1 text-sm text-slate-500">
              {matchTarget.paymentReference} &middot; Expected:{" "}
              <strong>{formatCurrency(matchTarget.expectedAmount)}</strong>
            </p>
            <div className="mt-4 space-y-2">
              <Label htmlFor="actual-amt" required>
                Actual Settled Amount (USD)
              </Label>
              <Input
                id="actual-amt"
                type="number"
                step="0.01"
                value={actualAmountInput}
                onChange={(e) => setActualAmountInput(e.target.value)}
              />
            </div>
            <div className="mt-5 flex justify-end gap-2">
              <Button variant="outline" onClick={() => setMatchTarget(null)}>
                Cancel
              </Button>
              <Button
                disabled={reconcileMutation.isPending}
                onClick={() => {
                  const parsed = Number(actualAmountInput);
                  if (!Number.isFinite(parsed) || parsed < 0) return;
                  reconcileMutation.mutate(
                    {
                      reconciliationId: matchTarget.id,
                      actualAmount: parsed,
                      actorName: "Elena Vance (Finance Manager)",
                    },
                    { onSuccess: () => setMatchTarget(null) }
                  );
                }}
              >
                Confirm Match
              </Button>
            </div>
          </div>
        </div>
      ) : null}
    </div>
  );
}
