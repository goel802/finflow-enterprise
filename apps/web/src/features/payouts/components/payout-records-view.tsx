"use client";

import { useState } from "react";
import Link from "next/link";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import {
  AlertCircle,
  ArrowDown,
  ArrowUp,
  ArrowUpDown,
  ChevronLeft,
  ChevronRight,
  Download,
  Eye,
  ListChecks,
  RotateCw,
  Search,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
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
import { formatCurrency, formatDate } from "@/lib/utils";
import {
  PAYMENT_METHOD_LABELS,
  PAYOUT_STATUS_LABELS,
} from "../data/payouts.mock";
import { usePayoutRecords, useRetryPayout } from "../hooks/use-payouts";
import { PaymentMethodBadge, PayoutStatusBadge } from "./payout-badges";
import { PayoutSubnav } from "./payout-subnav";
import type {
  PaymentMethod,
  PayoutRecord,
  PayoutRecordSortField,
  PayoutStatus,
  SortDirection,
} from "../types/payout.types";

function exportPayoutsCsv(records: PayoutRecord[]) {
  const headers = [
    "Payout ID",
    "Partner ID",
    "Partner Name",
    "Batch ID",
    "Gross Commission",
    "Deductions",
    "Net Payout",
    "Payment Method",
    "Payment Reference",
    "Payout Date",
    "Status",
  ];
  const rows = records.map((r) => [
    r.id,
    r.partnerId,
    r.partnerName,
    r.batchId,
    String(r.grossCommission),
    String(r.deductions),
    String(r.netPayout),
    PAYMENT_METHOD_LABELS[r.paymentMethod],
    r.paymentReference,
    r.payoutDate.slice(0, 10),
    PAYOUT_STATUS_LABELS[r.status],
  ]);

  const csv = [headers, ...rows]
    .map((row) =>
      row.map((c) => `"${String(c).replace(/"/g, '""')}"`).join(",")
    )
    .join("\n");

  const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = `finflow-payout-records-${new Date().toISOString().slice(0, 10)}.csv`;
  a.click();
  URL.revokeObjectURL(url);
}

export function PayoutRecordsView() {
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();

  const search = searchParams.get("search") ?? "";
  const status = (searchParams.get("status") as PayoutStatus | null) ?? "all";
  const paymentMethod =
    (searchParams.get("method") as PaymentMethod | null) ?? "all";
  const page = Math.max(1, Number(searchParams.get("page") ?? "1") || 1);
  const pageSize = Number(searchParams.get("pageSize") ?? "10") || 10;

  const [sortBy, setSortBy] = useState<PayoutRecordSortField>("payoutDate");
  const [sortDirection, setSortDirection] = useState<SortDirection>("desc");
  const [retryTarget, setRetryTarget] = useState<PayoutRecord | null>(null);
  const [retryError, setRetryError] = useState<string | null>(null);

  function updateParams(updates: Record<string, string | null>) {
    const next = new URLSearchParams(searchParams.toString());
    for (const [k, v] of Object.entries(updates)) {
      if (!v || v === "all") next.delete(k);
      else next.set(k, v);
    }
    const qs = next.toString();
    router.replace(qs ? `${pathname}?${qs}` : pathname, { scroll: false });
  }

  const { data, isLoading, isError, refetch } = usePayoutRecords({
    search,
    status,
    paymentMethod,
    sortBy,
    sortDirection,
    page,
    pageSize,
  });

  const retryMutation = useRetryPayout();

  function handleSort(field: PayoutRecordSortField) {
    if (sortBy === field) {
      setSortDirection((p) => (p === "asc" ? "desc" : "asc"));
    } else {
      setSortBy(field);
      setSortDirection("asc");
    }
    updateParams({ page: "1" });
  }

  function renderSortIcon(field: PayoutRecordSortField) {
    if (sortBy !== field) {
      return <ArrowUpDown className="h-3.5 w-3.5 text-slate-400" aria-hidden="true" />;
    }
    return sortDirection === "asc" ? (
      <ArrowUp className="h-3.5 w-3.5 text-blue-600" aria-hidden="true" />
    ) : (
      <ArrowDown className="h-3.5 w-3.5 text-blue-600" aria-hidden="true" />
    );
  }

  const items = data?.items ?? [];
  const total = data?.total ?? 0;
  const totalPages = data?.totalPages ?? 1;
  const currentPage = data?.page ?? page;

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-slate-900">
            Payout Records
          </h1>
          <p className="mt-1 text-sm text-slate-500">
            Simulated partner disbursement ledger with idempotent retry safeguards.
          </p>
        </div>

        <Button
          variant="outline"
          onClick={() => exportPayoutsCsv(items)}
          disabled={items.length === 0}
        >
          <Download className="h-4 w-4" aria-hidden="true" />
          Export CSV
        </Button>
      </div>

      <PayoutSubnav />

      {retryError ? (
        <div
          role="alert"
          className="flex items-center gap-2.5 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-800"
        >
          <AlertCircle className="h-4 w-4 shrink-0 text-red-600" aria-hidden="true" />
          <p>{retryError}</p>
        </div>
      ) : null}

      {isError ? (
        <Card className="border-red-200 bg-red-50/50">
          <CardContent className="flex items-center justify-between gap-4 p-5">
            <p className="text-sm font-medium text-red-900">
              Unable to load payout records.
            </p>
            <Button variant="outline" size="sm" onClick={() => void refetch()}>
              Retry
            </Button>
          </CardContent>
        </Card>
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
              aria-label="Search payout records"
              placeholder="Search payout ID, partner, batch, reference..."
              value={search}
              onChange={(e) =>
                updateParams({ search: e.target.value || null, page: "1" })
              }
              className="pl-9"
            />
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <Select
              aria-label="Filter by payout status"
              value={status}
              onChange={(e) =>
                updateParams({ status: e.target.value, page: "1" })
              }
            >
              <option value="all">All Statuses</option>
              {Object.entries(PAYOUT_STATUS_LABELS).map(([val, lbl]) => (
                <option key={val} value={val}>
                  {lbl}
                </option>
              ))}
            </Select>

            <Select
              aria-label="Filter by payment method"
              value={paymentMethod}
              onChange={(e) =>
                updateParams({ method: e.target.value, page: "1" })
              }
            >
              <option value="all">All Methods</option>
              {Object.entries(PAYMENT_METHOD_LABELS).map(([val, lbl]) => (
                <option key={val} value={val}>
                  {lbl}
                </option>
              ))}
            </Select>
          </div>
        </div>

        {isLoading ? (
          <div className="space-y-3 p-6">
            {Array.from({ length: 8 }).map((_, i) => (
              <Skeleton key={i} className="h-12 w-full" />
            ))}
          </div>
        ) : items.length === 0 ? (
          <div className="p-6">
            <EmptyState
              icon={ListChecks}
              title="No matching payout records"
              description="Adjust your search query or filters to view payout disbursements."
              action={
                <Button
                  variant="outline"
                  size="sm"
                  onClick={() => router.replace(pathname, { scroll: false })}
                >
                  Reset filters
                </Button>
              }
            />
          </div>
        ) : (
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>
                  <button
                    type="button"
                    onClick={() => handleSort("id")}
                    className="inline-flex items-center gap-1 uppercase cursor-pointer"
                  >
                    Payout ID {renderSortIcon("id")}
                  </button>
                </TableHead>
                <TableHead>
                  <button
                    type="button"
                    onClick={() => handleSort("partnerName")}
                    className="inline-flex items-center gap-1 uppercase cursor-pointer"
                  >
                    Partner {renderSortIcon("partnerName")}
                  </button>
                </TableHead>
                <TableHead className="hidden xl:table-cell">Batch ID</TableHead>
                <TableHead className="hidden text-right lg:table-cell">
                  Gross
                </TableHead>
                <TableHead className="hidden text-right xl:table-cell">
                  Deductions
                </TableHead>
                <TableHead className="text-right">
                  <button
                    type="button"
                    onClick={() => handleSort("netPayout")}
                    className="inline-flex items-center gap-1 uppercase cursor-pointer"
                  >
                    Net Payout {renderSortIcon("netPayout")}
                  </button>
                </TableHead>
                <TableHead className="hidden md:table-cell">Method</TableHead>
                <TableHead className="hidden 2xl:table-cell">Reference</TableHead>
                <TableHead className="hidden lg:table-cell">
                  <button
                    type="button"
                    onClick={() => handleSort("payoutDate")}
                    className="inline-flex items-center gap-1 uppercase cursor-pointer"
                  >
                    Date {renderSortIcon("payoutDate")}
                  </button>
                </TableHead>
                <TableHead>Status</TableHead>
                <TableHead className="text-right">Actions</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {items.map((rec) => (
                <TableRow key={rec.id}>
                  <TableCell className="font-mono text-xs font-semibold">
                    <Link
                      href={`/payouts/${rec.id}`}
                      className="text-blue-600 hover:underline"
                    >
                      {rec.id}
                    </Link>
                  </TableCell>
                  <TableCell>
                    <p className="font-medium text-slate-900">
                      {rec.partnerName}
                    </p>
                    <p className="font-mono text-[11px] text-slate-400">
                      {rec.partnerId} &middot; {rec.maskedBankAccount}
                    </p>
                  </TableCell>
                  <TableCell className="hidden font-mono text-xs text-slate-600 xl:table-cell">
                    <Link
                      href={`/payouts/batches/${rec.batchId}`}
                      className="hover:text-blue-600 hover:underline"
                    >
                      {rec.batchId}
                    </Link>
                  </TableCell>
                  <TableCell className="hidden text-right tabular-nums lg:table-cell">
                    {formatCurrency(rec.grossCommission)}
                  </TableCell>
                  <TableCell className="hidden text-right text-slate-500 tabular-nums xl:table-cell">
                    {formatCurrency(rec.deductions)}
                  </TableCell>
                  <TableCell className="text-right font-semibold text-slate-900 tabular-nums">
                    {formatCurrency(rec.netPayout)}
                  </TableCell>
                  <TableCell className="hidden md:table-cell">
                    <PaymentMethodBadge method={rec.paymentMethod} />
                  </TableCell>
                  <TableCell className="hidden font-mono text-xs text-slate-500 2xl:table-cell">
                    {rec.paymentReference}
                  </TableCell>
                  <TableCell className="hidden text-slate-500 lg:table-cell">
                    {formatDate(rec.payoutDate)}
                  </TableCell>
                  <TableCell>
                    <PayoutStatusBadge status={rec.status} />
                  </TableCell>
                  <TableCell className="text-right">
                    <div className="inline-flex items-center gap-1">
                      <Link
                        href={`/payouts/${rec.id}`}
                        aria-label={`View payout ${rec.id}`}
                        className="inline-flex h-8 w-8 items-center justify-center rounded-md text-slate-500 hover:bg-slate-100 hover:text-slate-900"
                      >
                        <Eye className="h-4 w-4" aria-hidden="true" />
                      </Link>
                      {rec.status === "failed" ? (
                        <button
                          type="button"
                          onClick={() => {
                            setRetryError(null);
                            setRetryTarget(rec);
                          }}
                          aria-label={`Retry failed payout ${rec.id}`}
                          title="Guarded retry"
                          className="inline-flex h-8 w-8 items-center justify-center rounded-md text-amber-600 hover:bg-amber-50 cursor-pointer"
                        >
                          <RotateCw className="h-4 w-4" aria-hidden="true" />
                        </button>
                      ) : null}
                    </div>
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        )}

        <div className="flex flex-col items-center justify-between gap-3 border-t border-slate-200 px-4 py-3 sm:flex-row">
          <div className="flex items-center gap-3 text-xs text-slate-500">
            <span className="tabular-nums">
              Total: <strong className="text-slate-900">{total}</strong> records
            </span>
            <Select
              aria-label="Records per page"
              value={String(pageSize)}
              onChange={(e) =>
                updateParams({ pageSize: e.target.value, page: "1" })
              }
              className="h-8 text-xs"
            >
              <option value="10">10 / page</option>
              <option value="20">20 / page</option>
              <option value="50">50 / page</option>
            </Select>
          </div>
          <div className="flex items-center gap-1.5">
            <Button
              variant="outline"
              size="sm"
              disabled={currentPage <= 1}
              onClick={() => updateParams({ page: String(currentPage - 1) })}
            >
              <ChevronLeft className="h-4 w-4" aria-hidden="true" />
              Prev
            </Button>
            <span className="px-2 text-xs font-medium text-slate-600 tabular-nums">
              Page {currentPage} of {totalPages}
            </span>
            <Button
              variant="outline"
              size="sm"
              disabled={currentPage >= totalPages}
              onClick={() => updateParams({ page: String(currentPage + 1) })}
            >
              Next
              <ChevronRight className="h-4 w-4" aria-hidden="true" />
            </Button>
          </div>
        </div>
      </Card>

      <ConfirmDialog
        open={Boolean(retryTarget)}
        title="Initiate guarded payout retry?"
        description={
          retryTarget
            ? `This will re-queue ${retryTarget.id} (${formatCurrency(retryTarget.netPayout)}) into simulated Processing using a unique idempotency key. It will not mark the payout Paid until reconciliation succeeds.`
            : ""
        }
        confirmLabel="Confirm Retry"
        variant="primary"
        isLoading={retryMutation.isPending}
        onConfirm={() => {
          if (!retryTarget) return;
          const key = `idem-retry-${retryTarget.id}-${retryTarget.retryCount + 1}`;
          retryMutation.mutate(
            { payoutId: retryTarget.id, idempotencyKey: key },
            {
              onSuccess: () => setRetryTarget(null),
              onError: (err) => {
                setRetryError(err instanceof Error ? err.message : "Retry failed.");
                setRetryTarget(null);
              },
            }
          );
        }}
        onCancel={() => setRetryTarget(null)}
      />
    </div>
  );
}
