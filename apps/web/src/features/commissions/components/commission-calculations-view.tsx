"use client";

import { useState } from "react";
import Link from "next/link";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import {
  AlertCircle,
  ArrowDown,
  ArrowUp,
  ArrowUpDown,
  Calculator,
  ChevronLeft,
  ChevronRight,
  Download,
  Eye,
  Search,
} from "lucide-react";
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
import { formatCurrency, formatDate } from "@/lib/utils";
import { CALCULATION_STATUS_LABELS } from "../data/commissions.mock";
import { useCommissionCalculations } from "../hooks/use-commissions";
import { CalculationStatusBadge } from "./commission-badges";
import { CommissionSubnav } from "./commission-subnav";
import type {
  CalculationSortField,
  CalculationStatus,
  CommissionCalculation,
  SortDirection,
} from "../types/commission.types";

const PARTNER_FILTER_OPTIONS = [
  { id: "PRT-2001", name: "Vanguard Advisory Group" },
  { id: "PRT-2002", name: "Apex Channel Partners" },
  { id: "PRT-2003", name: "Summit FinTech Collective" },
  { id: "PRT-2005", name: "Catalyst B2B Solutions" },
  { id: "PRT-2015", name: "Beacon Cloud Resellers" },
];

function exportCalculationsCsv(calculations: CommissionCalculation[]) {
  const headers = [
    "Calculation ID",
    "Transaction ID",
    "Partner",
    "Applied Rule",
    "Rule Version",
    "Transaction Amount",
    "Rate / Value",
    "Calculated Commission",
    "Calculation Date",
    "Status",
  ];
  const rows = calculations.map((c) => [
    c.id,
    c.transactionId,
    c.partnerName,
    c.ruleName,
    `v${c.ruleVersion}`,
    String(c.transactionAmount),
    c.commissionType === "percentage"
      ? `${c.commissionRateOrValue}%`
      : String(c.commissionRateOrValue),
    String(c.calculatedCommission),
    c.calculationDate.slice(0, 10),
    CALCULATION_STATUS_LABELS[c.status],
  ]);

  const csv = [headers, ...rows]
    .map((r) => r.map((v) => `"${String(v).replace(/"/g, '""')}"`).join(","))
    .join("\n");

  const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = `finflow-commission-calculations-${new Date().toISOString().slice(0, 10)}.csv`;
  a.click();
  URL.revokeObjectURL(url);
}

export function CommissionCalculationsView() {
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();

  const search = searchParams.get("search") ?? "";
  const partnerId = searchParams.get("partner") ?? "all";
  const status =
    (searchParams.get("status") as CalculationStatus | null) ?? "all";
  const dateFrom = searchParams.get("from") ?? "";
  const dateTo = searchParams.get("to") ?? "";
  const page = Math.max(1, Number(searchParams.get("page") ?? "1") || 1);
  const pageSize = Number(searchParams.get("pageSize") ?? "10") || 10;

  const [sortBy, setSortBy] =
    useState<CalculationSortField>("calculationDate");
  const [sortDirection, setSortDirection] = useState<SortDirection>("desc");

  function updateParams(updates: Record<string, string | null>) {
    const next = new URLSearchParams(searchParams.toString());
    for (const [k, v] of Object.entries(updates)) {
      if (!v || v === "all") next.delete(k);
      else next.set(k, v);
    }
    const qs = next.toString();
    router.replace(qs ? `${pathname}?${qs}` : pathname, { scroll: false });
  }

  const { data, isLoading, isError, refetch } = useCommissionCalculations({
    search,
    partnerId,
    status,
    dateFrom: dateFrom || undefined,
    dateTo: dateTo || undefined,
    sortBy,
    sortDirection,
    page,
    pageSize,
  });

  function handleSort(field: CalculationSortField) {
    if (sortBy === field) {
      setSortDirection((p) => (p === "asc" ? "desc" : "asc"));
    } else {
      setSortBy(field);
      setSortDirection("asc");
    }
    updateParams({ page: "1" });
  }

  function renderSortIcon(field: CalculationSortField) {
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
            Commission Calculations
          </h1>
          <p className="mt-1 text-sm text-slate-500">
            Transaction-level commission ledger with rule version traceability.
          </p>
        </div>

        <Button
          variant="outline"
          onClick={() => exportCalculationsCsv(items)}
          disabled={items.length === 0}
        >
          <Download className="h-4 w-4" aria-hidden="true" />
          Export CSV
        </Button>
      </div>

      <CommissionSubnav />

      {isError ? (
        <Card className="border-red-200 bg-red-50/50">
          <CardContent className="flex items-center justify-between gap-4 p-5">
            <div className="flex items-center gap-3">
              <AlertCircle className="h-5 w-5 text-red-600" aria-hidden="true" />
              <p className="text-sm font-medium text-red-900">
                Unable to load commission calculations.
              </p>
            </div>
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
              aria-label="Search calculations"
              placeholder="Search calc ID, transaction, partner..."
              value={search}
              onChange={(e) =>
                updateParams({ search: e.target.value || null, page: "1" })
              }
              className="pl-9"
            />
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <Select
              aria-label="Filter by partner"
              value={partnerId}
              onChange={(e) =>
                updateParams({ partner: e.target.value, page: "1" })
              }
            >
              <option value="all">All Partners</option>
              {PARTNER_FILTER_OPTIONS.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.name}
                </option>
              ))}
            </Select>

            <Select
              aria-label="Filter by calculation status"
              value={status}
              onChange={(e) =>
                updateParams({ status: e.target.value, page: "1" })
              }
            >
              <option value="all">All Statuses</option>
              {Object.entries(CALCULATION_STATUS_LABELS).map(([val, lbl]) => (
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
              icon={Calculator}
              title="No calculations match filters"
              description="Try clearing the date range, partner, or status filters."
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
                    Calc ID {renderSortIcon("id")}
                  </button>
                </TableHead>
                <TableHead>Transaction ID</TableHead>
                <TableHead>Partner</TableHead>
                <TableHead className="hidden lg:table-cell">Applied Rule</TableHead>
                <TableHead className="text-right">
                  <button
                    type="button"
                    onClick={() => handleSort("transactionAmount")}
                    className="inline-flex items-center gap-1 uppercase cursor-pointer"
                  >
                    Tx Amount {renderSortIcon("transactionAmount")}
                  </button>
                </TableHead>
                <TableHead className="hidden md:table-cell">Rate</TableHead>
                <TableHead className="text-right">
                  <button
                    type="button"
                    onClick={() => handleSort("calculatedCommission")}
                    className="inline-flex items-center gap-1 uppercase cursor-pointer"
                  >
                    Commission {renderSortIcon("calculatedCommission")}
                  </button>
                </TableHead>
                <TableHead className="hidden xl:table-cell">
                  <button
                    type="button"
                    onClick={() => handleSort("calculationDate")}
                    className="inline-flex items-center gap-1 uppercase cursor-pointer"
                  >
                    Date {renderSortIcon("calculationDate")}
                  </button>
                </TableHead>
                <TableHead>Status</TableHead>
                <TableHead className="text-right">Details</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {items.map((calc) => (
                <TableRow key={calc.id}>
                  <TableCell className="font-mono text-xs font-semibold">
                    <Link
                      href={`/commissions/calculations/${calc.id}`}
                      className="text-blue-600 hover:underline"
                    >
                      {calc.id}
                    </Link>
                  </TableCell>
                  <TableCell className="font-mono text-xs text-slate-600">
                    {calc.transactionId}
                  </TableCell>
                  <TableCell className="font-medium text-slate-900">
                    {calc.partnerName}
                  </TableCell>
                  <TableCell className="hidden text-slate-600 lg:table-cell">
                    {calc.ruleName}{" "}
                    <span className="text-xs text-slate-400">
                      (v{calc.ruleVersion})
                    </span>
                  </TableCell>
                  <TableCell className="text-right tabular-nums">
                    {formatCurrency(calc.transactionAmount)}
                  </TableCell>
                  <TableCell className="hidden text-slate-600 tabular-nums md:table-cell">
                    {calc.commissionType === "percentage"
                      ? `${calc.commissionRateOrValue}%`
                      : formatCurrency(calc.commissionRateOrValue)}
                  </TableCell>
                  <TableCell className="text-right font-semibold text-slate-900 tabular-nums">
                    {formatCurrency(calc.calculatedCommission)}
                  </TableCell>
                  <TableCell className="hidden text-slate-500 xl:table-cell">
                    {formatDate(calc.calculationDate)}
                  </TableCell>
                  <TableCell>
                    <CalculationStatusBadge status={calc.status} />
                  </TableCell>
                  <TableCell className="text-right">
                    <Link
                      href={`/commissions/calculations/${calc.id}`}
                      aria-label={`View breakdown for ${calc.id}`}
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

        <div className="flex flex-col items-center justify-between gap-3 border-t border-slate-200 px-4 py-3 sm:flex-row">
          <div className="flex items-center gap-3 text-xs text-slate-500">
            <span className="tabular-nums">
              Total: <strong className="text-slate-900">{total}</strong> calculations
            </span>
            <Select
              aria-label="Calculations per page"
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
    </div>
  );
}
