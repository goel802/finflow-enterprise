"use client";

import { useState } from "react";
import Link from "next/link";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import {
  AlertCircle,
  ArrowDown,
  ArrowUp,
  ArrowUpDown,
  Ban,
  ChevronLeft,
  ChevronRight,
  Copy,
  Download,
  Eye,
  FileText,
  Pencil,
  Plus,
  Search,
} from "lucide-react";
import { Button, buttonVariants } from "@/components/ui/button";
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
import { Textarea } from "@/components/ui/textarea";
import { EmptyState } from "@/components/shared/empty-state";
import { formatCurrency } from "@/lib/utils";
import { INVOICE_STATUS_LABELS } from "../data/invoices.mock";
import {
  useCancelInvoice,
  useDuplicateInvoice,
  useInvoices,
} from "../hooks/use-invoices";
import { InvoiceStatusBadge } from "./invoice-badges";
import { InvoiceSubnav } from "./invoice-subnav";
import type {
  Invoice,
  InvoiceSortField,
  InvoiceStatus,
  SortDirection,
} from "../types/invoice.types";

const CUSTOMER_FILTER_OPTIONS = [
  { id: "CUS-1001", name: "Northstar Logistics Inc." },
  { id: "CUS-1002", name: "Meridian Health Systems" },
  { id: "CUS-1003", name: "Kestrel Cloud Solutions" },
  { id: "CUS-1004", name: "Alder & Finch Capital" },
  { id: "CUS-1006", name: "NordicGrid Energy AS" },
];

function exportInvoicesCsv(invoices: Invoice[]) {
  const headers = [
    "Invoice ID",
    "Number",
    "Customer ID",
    "Customer Name",
    "Invoice Date",
    "Due Date",
    "Subtotal",
    "Discount",
    "Tax",
    "Invoice Total",
    "Paid Amount",
    "Outstanding Amount",
    "Currency",
    "Status",
  ];
  const rows = invoices.map((inv) => [
    inv.id,
    inv.invoiceNumber ?? inv.draftNumber,
    inv.customerId,
    inv.customerName,
    inv.invoiceDate,
    inv.dueDate,
    String(inv.subtotal),
    String(inv.discountTotal),
    String(inv.taxTotal),
    String(inv.invoiceTotal),
    String(inv.paidAmount),
    String(inv.outstandingAmount),
    inv.currency,
    INVOICE_STATUS_LABELS[inv.status],
  ]);

  const csv = [headers, ...rows]
    .map((r) => r.map((v) => `"${String(v).replace(/"/g, '""')}"`).join(","))
    .join("\n");

  const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = `finflow-invoices-${new Date().toISOString().slice(0, 10)}.csv`;
  a.click();
  URL.revokeObjectURL(url);
}

export function InvoicesListView() {
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();

  const search = searchParams.get("search") ?? "";
  const customerId = searchParams.get("customer") ?? "all";
  const status = (searchParams.get("status") as InvoiceStatus | null) ?? "all";
  const dateFrom = searchParams.get("from") ?? "";
  const dateTo = searchParams.get("to") ?? "";
  const page = Math.max(1, Number(searchParams.get("page") ?? "1") || 1);
  const pageSize = Number(searchParams.get("pageSize") ?? "10") || 10;

  const [sortBy, setSortBy] = useState<InvoiceSortField>("invoiceDate");
  const [sortDirection, setSortDirection] = useState<SortDirection>("desc");
  const [cancelTarget, setCancelTarget] = useState<Invoice | null>(null);
  const [cancelReason, setCancelReason] = useState("");
  const [actionError, setActionError] = useState<string | null>(null);

  function updateParams(updates: Record<string, string | null>) {
    const next = new URLSearchParams(searchParams.toString());
    for (const [k, v] of Object.entries(updates)) {
      if (!v || v === "all") next.delete(k);
      else next.set(k, v);
    }
    const qs = next.toString();
    router.replace(qs ? `${pathname}?${qs}` : pathname, { scroll: false });
  }

  const { data, isLoading, isError, refetch } = useInvoices({
    search,
    customerId,
    status,
    dateFrom: dateFrom || undefined,
    dateTo: dateTo || undefined,
    sortBy,
    sortDirection,
    page,
    pageSize,
  });

  const duplicateMutation = useDuplicateInvoice();
  const cancelMutation = useCancelInvoice();

  function handleSort(field: InvoiceSortField) {
    if (sortBy === field) {
      setSortDirection((p) => (p === "asc" ? "desc" : "asc"));
    } else {
      setSortBy(field);
      setSortDirection("asc");
    }
    updateParams({ page: "1" });
  }

  function renderSortIcon(field: InvoiceSortField) {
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
            Invoice Directory
          </h1>
          <p className="mt-1 text-sm text-slate-500">
            Track drafts, issued invoices, partial payments, and overdue balances.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <Button
            variant="outline"
            onClick={() => exportInvoicesCsv(items)}
            disabled={items.length === 0}
          >
            <Download className="h-4 w-4" aria-hidden="true" />
            Export CSV
          </Button>
          <Link
            href="/invoices/new"
            className={buttonVariants({ variant: "primary" })}
          >
            <Plus className="h-4 w-4" aria-hidden="true" />
            Create Invoice
          </Link>
        </div>
      </div>

      <InvoiceSubnav />

      {actionError ? (
        <div
          role="alert"
          className="flex items-center gap-2.5 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-800"
        >
          <AlertCircle className="h-4 w-4 shrink-0 text-red-600" aria-hidden="true" />
          <p>{actionError}</p>
        </div>
      ) : null}

      {isError ? (
        <Card className="border-red-200 bg-red-50/50">
          <CardContent className="flex items-center justify-between gap-4 p-5">
            <p className="text-sm font-medium text-red-900">
              Unable to load invoices.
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
              aria-label="Search invoices"
              placeholder="Search invoice #, ID, customer..."
              value={search}
              onChange={(e) =>
                updateParams({ search: e.target.value || null, page: "1" })
              }
              className="pl-9"
            />
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <Select
              aria-label="Filter by customer"
              value={customerId}
              onChange={(e) =>
                updateParams({ customer: e.target.value, page: "1" })
              }
            >
              <option value="all">All Customers</option>
              {CUSTOMER_FILTER_OPTIONS.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name}
                </option>
              ))}
            </Select>

            <Select
              aria-label="Filter by invoice status"
              value={status}
              onChange={(e) =>
                updateParams({ status: e.target.value, page: "1" })
              }
            >
              <option value="all">All Statuses</option>
              {Object.entries(INVOICE_STATUS_LABELS).map(([val, lbl]) => (
                <option key={val} value={val}>
                  {lbl}
                </option>
              ))}
            </Select>

            <Input
              type="date"
              aria-label="Filter from date"
              value={dateFrom}
              onChange={(e) =>
                updateParams({ from: e.target.value || null, page: "1" })
              }
              className="w-36"
            />
            <Input
              type="date"
              aria-label="Filter to date"
              value={dateTo}
              onChange={(e) =>
                updateParams({ to: e.target.value || null, page: "1" })
              }
              className="w-36"
            />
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
              icon={FileText}
              title="No matching invoices found"
              description="Adjust your search, customer, status, or date filters."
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
                    Invoice {renderSortIcon("id")}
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
                <TableHead className="hidden lg:table-cell">
                  <button
                    type="button"
                    onClick={() => handleSort("invoiceDate")}
                    className="inline-flex items-center gap-1 uppercase cursor-pointer"
                  >
                    Inv. Date {renderSortIcon("invoiceDate")}
                  </button>
                </TableHead>
                <TableHead className="hidden md:table-cell">
                  <button
                    type="button"
                    onClick={() => handleSort("dueDate")}
                    className="inline-flex items-center gap-1 uppercase cursor-pointer"
                  >
                    Due Date {renderSortIcon("dueDate")}
                  </button>
                </TableHead>
                <TableHead className="hidden text-right xl:table-cell">
                  Subtotal
                </TableHead>
                <TableHead className="hidden text-right 2xl:table-cell">
                  Tax
                </TableHead>
                <TableHead className="text-right">
                  <button
                    type="button"
                    onClick={() => handleSort("invoiceTotal")}
                    className="inline-flex items-center gap-1 uppercase cursor-pointer"
                  >
                    Total {renderSortIcon("invoiceTotal")}
                  </button>
                </TableHead>
                <TableHead className="hidden text-right lg:table-cell">
                  Paid
                </TableHead>
                <TableHead className="text-right">
                  <button
                    type="button"
                    onClick={() => handleSort("outstandingAmount")}
                    className="inline-flex items-center gap-1 uppercase cursor-pointer"
                  >
                    Outstanding {renderSortIcon("outstandingAmount")}
                  </button>
                </TableHead>
                <TableHead>Status</TableHead>
                <TableHead className="text-right">Actions</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {items.map((inv) => {
                const canCancel =
                  inv.status === "draft" ||
                  inv.status === "pending_approval" ||
                  inv.status === "approved" ||
                  inv.status === "issued" ||
                  inv.status === "rejected";

                return (
                  <TableRow key={inv.id}>
                    <TableCell className="font-mono text-xs font-semibold">
                      <Link
                        href={`/invoices/${inv.id}`}
                        className="text-blue-600 hover:underline"
                      >
                        {inv.invoiceNumber ?? inv.draftNumber}
                      </Link>
                      <p className="text-[11px] font-normal text-slate-400">
                        {inv.id}
                      </p>
                    </TableCell>
                    <TableCell>
                      <p className="font-medium text-slate-900">
                        {inv.customerName}
                      </p>
                      <p className="font-mono text-[11px] text-slate-400">
                        {inv.customerId}
                      </p>
                    </TableCell>
                    <TableCell className="hidden text-slate-500 lg:table-cell">
                      {inv.invoiceDate}
                    </TableCell>
                    <TableCell className="hidden text-slate-500 md:table-cell">
                      {inv.dueDate}
                    </TableCell>
                    <TableCell className="hidden text-right tabular-nums xl:table-cell">
                      {formatCurrency(inv.subtotal, { currency: inv.currency })}
                    </TableCell>
                    <TableCell className="hidden text-right text-slate-500 tabular-nums 2xl:table-cell">
                      {formatCurrency(inv.taxTotal, { currency: inv.currency })}
                    </TableCell>
                    <TableCell className="text-right font-semibold tabular-nums">
                      {formatCurrency(inv.invoiceTotal, { currency: inv.currency })}
                    </TableCell>
                    <TableCell className="hidden text-right text-emerald-600 tabular-nums lg:table-cell">
                      {formatCurrency(inv.paidAmount, { currency: inv.currency })}
                    </TableCell>
                    <TableCell className="text-right font-medium tabular-nums">
                      {formatCurrency(inv.outstandingAmount, { currency: inv.currency })}
                    </TableCell>
                    <TableCell>
                      <InvoiceStatusBadge status={inv.status} />
                    </TableCell>
                    <TableCell className="text-right">
                      <div className="inline-flex items-center gap-1">
                        <Link
                          href={`/invoices/${inv.id}`}
                          aria-label={`View ${inv.id}`}
                          title="View details"
                          className="inline-flex h-8 w-8 items-center justify-center rounded-md text-slate-500 hover:bg-slate-100 hover:text-slate-900"
                        >
                          <Eye className="h-4 w-4" aria-hidden="true" />
                        </Link>
                        {inv.status === "draft" ? (
                          <Link
                            href={`/invoices/${inv.id}/edit`}
                            aria-label={`Edit draft ${inv.id}`}
                            title="Edit draft"
                            className="inline-flex h-8 w-8 items-center justify-center rounded-md text-slate-500 hover:bg-slate-100 hover:text-slate-900"
                          >
                            <Pencil className="h-4 w-4" aria-hidden="true" />
                          </Link>
                        ) : null}
                        <button
                          type="button"
                          onClick={() =>
                            duplicateMutation.mutate(inv.id, {
                              onSuccess: (dup) => router.push(`/invoices/${dup.id}`),
                            })
                          }
                          aria-label={`Duplicate ${inv.id}`}
                          title="Duplicate as draft"
                          className="inline-flex h-8 w-8 items-center justify-center rounded-md text-slate-500 hover:bg-slate-100 hover:text-slate-900 cursor-pointer"
                        >
                          <Copy className="h-4 w-4" aria-hidden="true" />
                        </button>
                        <button
                          type="button"
                          disabled={!canCancel}
                          onClick={() => {
                            setActionError(null);
                            setCancelReason("");
                            setCancelTarget(inv);
                          }}
                          aria-label={`Cancel ${inv.id}`}
                          title="Cancel invoice"
                          className="inline-flex h-8 w-8 items-center justify-center rounded-md text-slate-500 hover:bg-red-50 hover:text-red-600 disabled:opacity-35 cursor-pointer"
                        >
                          <Ban className="h-4 w-4" aria-hidden="true" />
                        </button>
                      </div>
                    </TableCell>
                  </TableRow>
                );
              })}
            </TableBody>
          </Table>
        )}

        <div className="flex flex-col items-center justify-between gap-3 border-t border-slate-200 px-4 py-3 sm:flex-row">
          <div className="flex items-center gap-3 text-xs text-slate-500">
            <span className="tabular-nums">
              Total: <strong className="text-slate-900">{total}</strong> invoices
            </span>
            <Select
              aria-label="Invoices per page"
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

      {cancelTarget ? (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
        >
          <div
            className="fixed inset-0 bg-slate-950/50 backdrop-blur-xs"
            onClick={() => setCancelTarget(null)}
            aria-hidden="true"
          />
          <div className="relative z-10 w-full max-w-md rounded-xl border border-slate-200 bg-white p-6 shadow-xl">
            <h3 className="text-base font-semibold text-slate-900">
              Cancel Invoice {cancelTarget.invoiceNumber ?? cancelTarget.draftNumber}
            </h3>
            <p className="mt-1 text-sm text-slate-500">
              Provide a mandatory reason for cancelling this invoice.
            </p>
            <div className="mt-4 space-y-2">
              <Label htmlFor="cancel-inv-reason" required>
                Cancellation Reason
              </Label>
              <Textarea
                id="cancel-inv-reason"
                value={cancelReason}
                onChange={(e) => setCancelReason(e.target.value)}
                placeholder="Reason for cancellation..."
              />
            </div>
            <div className="mt-5 flex justify-end gap-2">
              <Button variant="outline" onClick={() => setCancelTarget(null)}>
                Close
              </Button>
              <Button
                variant="danger"
                disabled={cancelMutation.isPending}
                onClick={() => {
                  if (!cancelReason.trim()) {
                    setActionError("A cancellation reason is required.");
                    return;
                  }
                  cancelMutation.mutate(
                    {
                      id: cancelTarget.id,
                      actorName: "Elena Vance (Finance Manager)",
                      reason: cancelReason,
                    },
                    {
                      onSuccess: () => setCancelTarget(null),
                      onError: (err) => {
                        setActionError(
                          err instanceof Error ? err.message : "Cancel failed."
                        );
                        setCancelTarget(null);
                      },
                    }
                  );
                }}
              >
                Confirm Cancel
              </Button>
            </div>
          </div>
        </div>
      ) : null}
    </div>
  );
}
