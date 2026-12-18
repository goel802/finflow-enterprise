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
  Plus,
  RotateCw,
  Search,
} from "lucide-react";
import { Button, buttonVariants } from "@/components/ui/button";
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
import { formatCurrency } from "@/lib/utils";
import {
  PAYMENT_METHOD_LABELS,
  PAYMENT_STATUS_LABELS,
  RECONCILIATION_STATUS_LABELS,
} from "../data/payments.mock";
import {
  usePaymentTransactions,
  useRetryPayment,
} from "../hooks/use-payments";
import {
  AllocationStatusBadge,
  PaymentMethodLabelBadge,
  PaymentReconciliationBadge,
  PaymentStatusBadge,
} from "./payment-badges";
import { PaymentSubnav } from "./payment-subnav";
import type {
  PaymentMethodType,
  PaymentReconciliationStatus,
  PaymentSortField,
  PaymentStatus,
  PaymentTransaction,
  SortDirection,
} from "../types/payment.types";

function exportTransactionsCsv(records: PaymentTransaction[]) {
  const headers = [
    "Transaction ID",
    "Invoice ID",
    "Customer ID",
    "Customer Name",
    "Method",
    "Gross Amount",
    "Refund Amount",
    "Net Amount",
    "Currency",
    "Date",
    "Reference",
    "Payment Status",
    "Allocation Status",
    "Reconciliation Status",
  ];
  const rows = records.map((t) => [
    t.id,
    t.invoiceId,
    t.customerId,
    t.customerName,
    PAYMENT_METHOD_LABELS[t.paymentMethod],
    String(t.grossAmount),
    String(t.refundAmount),
    String(t.netAmount),
    t.currency,
    t.transactionDate,
    t.paymentReference,
    t.paymentStatus,
    t.allocationStatus,
    t.reconciliationStatus,
  ]);
  const csv = [headers, ...rows]
    .map((r) => r.map((v) => `"${String(v).replace(/"/g, '""')}"`).join(","))
    .join("\n");
  const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = `finflow-payments-${new Date().toISOString().slice(0, 10)}.csv`;
  a.click();
  URL.revokeObjectURL(url);
}

export function PaymentTransactionsView() {
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();

  const search = searchParams.get("search") ?? "";
  const paymentMethod =
    (searchParams.get("method") as PaymentMethodType | null) ?? "all";
  const paymentStatus =
    (searchParams.get("status") as PaymentStatus | null) ?? "all";
  const reconciliationStatus =
    (searchParams.get("recon") as PaymentReconciliationStatus | null) ?? "all";
  const page = Math.max(1, Number(searchParams.get("page") ?? "1") || 1);
  const pageSize = Number(searchParams.get("pageSize") ?? "10") || 10;

  const [sortBy, setSortBy] = useState<PaymentSortField>("transactionDate");
  const [sortDirection, setSortDirection] = useState<SortDirection>("desc");
  const [retryTarget, setRetryTarget] = useState<PaymentTransaction | null>(
    null
  );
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

  const { data, isLoading, isError, refetch } = usePaymentTransactions({
    search,
    paymentMethod,
    paymentStatus,
    reconciliationStatus,
    sortBy,
    sortDirection,
    page,
    pageSize,
  });

  const retryMutation = useRetryPayment();

  function handleSort(field: PaymentSortField) {
    if (sortBy === field) {
      setSortDirection((p) => (p === "asc" ? "desc" : "asc"));
    } else {
      setSortBy(field);
      setSortDirection("asc");
    }
    updateParams({ page: "1" });
  }

  function renderSortIcon(field: PaymentSortField) {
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
            Payment Transactions
          </h1>
          <p className="mt-1 text-sm text-slate-500">
            Incoming customer payment ledger with independent allocation and reconciliation statuses.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <Button
            variant="outline"
            onClick={() => exportTransactionsCsv(items)}
            disabled={items.length === 0}
          >
            <Download className="h-4 w-4" aria-hidden="true" />
            Export CSV
          </Button>
          <Link
            href="/payments/record"
            className={buttonVariants({ variant: "primary" })}
          >
            <Plus className="h-4 w-4" aria-hidden="true" />
            Record Payment
          </Link>
        </div>
      </div>

      <PaymentSubnav />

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
              Unable to load payment transactions.
            </p>
            <Button variant="outline" size="sm" onClick={() => void refetch()}>
              Retry
            </Button>
          </CardContent>
        </Card>
      ) : null}

      <Card>
        <div className="flex flex-col gap-3 border-b border-slate-200 p-4 xl:flex-row xl:items-center xl:justify-between">
          <div className="relative w-full xl:max-w-xs">
            <Search
              aria-hidden="true"
              className="pointer-events-none absolute top-2.5 left-3 h-4 w-4 text-slate-400"
            />
            <Input
              type="search"
              aria-label="Search payment transactions"
              placeholder="Search ID, invoice, customer, ref..."
              value={search}
              onChange={(e) =>
                updateParams({ search: e.target.value || null, page: "1" })
              }
              className="pl-9"
            />
          </div>

          <div className="flex flex-wrap items-center gap-2">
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

            <Select
              aria-label="Filter by payment status"
              value={paymentStatus}
              onChange={(e) =>
                updateParams({ status: e.target.value, page: "1" })
              }
            >
              <option value="all">All Statuses</option>
              {Object.entries(PAYMENT_STATUS_LABELS).map(([val, lbl]) => (
                <option key={val} value={val}>
                  {lbl}
                </option>
              ))}
            </Select>

            <Select
              aria-label="Filter by reconciliation status"
              value={reconciliationStatus}
              onChange={(e) =>
                updateParams({ recon: e.target.value, page: "1" })
              }
            >
              <option value="all">All Reconciliation</option>
              {Object.entries(RECONCILIATION_STATUS_LABELS).map(([val, lbl]) => (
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
              title="No matching transactions"
              description="Adjust your search or status filters."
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
                    Tx ID {renderSortIcon("id")}
                  </button>
                </TableHead>
                <TableHead>
                  <button
                    type="button"
                    onClick={() => handleSort("customerName")}
                    className="inline-flex items-center gap-1 uppercase cursor-pointer"
                  >
                    Customer {renderSortIcon("customerName")}
                  </button>
                </TableHead>
                <TableHead className="hidden lg:table-cell">Method</TableHead>
                <TableHead className="text-right">
                  <button
                    type="button"
                    onClick={() => handleSort("grossAmount")}
                    className="inline-flex items-center gap-1 uppercase cursor-pointer"
                  >
                    Gross {renderSortIcon("grossAmount")}
                  </button>
                </TableHead>
                <TableHead className="hidden text-right xl:table-cell">
                  Refund
                </TableHead>
                <TableHead className="text-right">
                  <button
                    type="button"
                    onClick={() => handleSort("netAmount")}
                    className="inline-flex items-center gap-1 uppercase cursor-pointer"
                  >
                    Net {renderSortIcon("netAmount")}
                  </button>
                </TableHead>
                <TableHead className="hidden md:table-cell">
                  <button
                    type="button"
                    onClick={() => handleSort("transactionDate")}
                    className="inline-flex items-center gap-1 uppercase cursor-pointer"
                  >
                    Date {renderSortIcon("transactionDate")}
                  </button>
                </TableHead>
                <TableHead>Payment</TableHead>
                <TableHead className="hidden xl:table-cell">
                  Allocation
                </TableHead>
                <TableHead className="hidden 2xl:table-cell">
                  Reconciliation
                </TableHead>
                <TableHead className="text-right">Actions</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {items.map((tx) => (
                <TableRow key={tx.id}>
                  <TableCell className="font-mono text-xs font-semibold">
                    <Link
                      href={`/payments/${tx.id}`}
                      className="text-blue-600 hover:underline"
                    >
                      {tx.id}
                    </Link>
                    <p className="text-[11px] font-normal text-slate-400">
                      {tx.invoiceId}
                    </p>
                  </TableCell>
                  <TableCell>
                    <p className="font-medium text-slate-900">
                      {tx.customerName}
                    </p>
                    <p className="font-mono text-[11px] text-slate-400">
                      {tx.paymentReference}
                    </p>
                  </TableCell>
                  <TableCell className="hidden lg:table-cell">
                    <PaymentMethodLabelBadge method={tx.paymentMethod} />
                  </TableCell>
                  <TableCell className="text-right tabular-nums">
                    {formatCurrency(tx.grossAmount, { currency: tx.currency })}
                  </TableCell>
                  <TableCell className="hidden text-right text-slate-500 tabular-nums xl:table-cell">
                    {formatCurrency(tx.refundAmount, { currency: tx.currency })}
                  </TableCell>
                  <TableCell className="text-right font-semibold tabular-nums">
                    {formatCurrency(tx.netAmount, { currency: tx.currency })}
                  </TableCell>
                  <TableCell className="hidden text-slate-500 md:table-cell">
                    {tx.transactionDate}
                  </TableCell>
                  <TableCell>
                    <PaymentStatusBadge status={tx.paymentStatus} />
                  </TableCell>
                  <TableCell className="hidden xl:table-cell">
                    <AllocationStatusBadge status={tx.allocationStatus} />
                  </TableCell>
                  <TableCell className="hidden 2xl:table-cell">
                    <PaymentReconciliationBadge status={tx.reconciliationStatus} />
                  </TableCell>
                  <TableCell className="text-right">
                    <div className="inline-flex items-center gap-1">
                      <Link
                        href={`/payments/${tx.id}`}
                        aria-label={`View ${tx.id}`}
                        className="inline-flex h-8 w-8 items-center justify-center rounded-md text-slate-500 hover:bg-slate-100 hover:text-slate-900"
                      >
                        <Eye className="h-4 w-4" aria-hidden="true" />
                      </Link>
                      {tx.paymentStatus === "failed" && tx.refundAmount === 0 ? (
                        <button
                          type="button"
                          onClick={() => {
                            setRetryError(null);
                            setRetryTarget(tx);
                          }}
                          aria-label={`Retry ${tx.id}`}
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
              Total: <strong className="text-slate-900">{total}</strong>{" "}
              transactions
            </span>
            <Select
              aria-label="Transactions per page"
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
        title="Initiate guarded payment retry?"
        description={
          retryTarget
            ? `Retry failed simulated payment ${retryTarget.id} (${formatCurrency(retryTarget.grossAmount, { currency: retryTarget.currency })}) using a unique idempotency key.`
            : ""
        }
        confirmLabel="Confirm Retry"
        variant="primary"
        isLoading={retryMutation.isPending}
        onConfirm={() => {
          if (!retryTarget) return;
          retryMutation.mutate(
            {
              paymentId: retryTarget.id,
              idempotencyKey: `idem-retry-${retryTarget.id}-${retryTarget.retryCount + 1}`,
              actorName: "Elena Vance (Finance Manager)",
            },
            {
              onSuccess: () => setRetryTarget(null),
              onError: (err) => {
                setRetryError(
                  err instanceof Error ? err.message : "Retry failed."
                );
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
