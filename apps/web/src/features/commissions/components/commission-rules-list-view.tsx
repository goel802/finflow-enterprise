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
  Download,
  Eye,
  FileSpreadsheet,
  Pencil,
  Plus,
  Search,
} from "lucide-react";
import { Badge } from "@/components/ui/badge";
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
import { RULE_STATUS_LABELS } from "../data/commissions.mock";
import {
  useCommissionRules,
  useDeactivateCommissionRule,
} from "../hooks/use-commissions";
import { PartnerTierBadge, RuleStatusBadge } from "./commission-badges";
import { CommissionSubnav } from "./commission-subnav";
import type {
  CommissionRule,
  CommissionRuleStatus,
  CommissionType,
  RuleSortField,
  SortDirection,
} from "../types/commission.types";

function exportRulesCsv(rules: CommissionRule[]) {
  const headers = [
    "Rule ID",
    "Version",
    "Rule Name",
    "Partner",
    "Commission Type",
    "Value",
    "Effective From",
    "Status",
  ];
  const rows = rules.map((r) => [
    r.id,
    `v${r.version}`,
    r.name,
    r.partnerName,
    r.commissionType,
    String(r.commissionValue),
    r.effectiveFrom,
    RULE_STATUS_LABELS[r.status],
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
  a.download = `finflow-commission-rules-${new Date().toISOString().slice(0, 10)}.csv`;
  a.click();
  URL.revokeObjectURL(url);
}

export function CommissionRulesListView() {
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();

  const search = searchParams.get("search") ?? "";
  const commissionType =
    (searchParams.get("type") as CommissionType | null) ?? "all";
  const status =
    (searchParams.get("status") as CommissionRuleStatus | null) ?? "all";
  const page = Math.max(1, Number(searchParams.get("page") ?? "1") || 1);
  const pageSize = Number(searchParams.get("pageSize") ?? "10") || 10;

  const [sortBy, setSortBy] = useState<RuleSortField>("effectiveFrom");
  const [sortDirection, setSortDirection] = useState<SortDirection>("desc");
  const [deactivateTarget, setDeactivateTarget] =
    useState<CommissionRule | null>(null);

  function updateParams(updates: Record<string, string | null>) {
    const next = new URLSearchParams(searchParams.toString());
    for (const [k, v] of Object.entries(updates)) {
      if (!v || v === "all") next.delete(k);
      else next.set(k, v);
    }
    const qs = next.toString();
    router.replace(qs ? `${pathname}?${qs}` : pathname, { scroll: false });
  }

  const { data, isLoading, isError, refetch } = useCommissionRules({
    search,
    commissionType,
    status,
    sortBy,
    sortDirection,
    page,
    pageSize,
  });

  const deactivateMutation = useDeactivateCommissionRule();

  function handleSort(field: RuleSortField) {
    if (sortBy === field) {
      setSortDirection((p) => (p === "asc" ? "desc" : "asc"));
    } else {
      setSortBy(field);
      setSortDirection("asc");
    }
    updateParams({ page: "1" });
  }

  const items = data?.items ?? [];
  const total = data?.total ?? 0;
  const totalPages = data?.totalPages ?? 1;
  const currentPage = data?.page ?? page;

  function renderSortIcon(field: RuleSortField) {
    if (sortBy !== field) {
      return <ArrowUpDown className="h-3.5 w-3.5 text-slate-400" aria-hidden="true" />;
    }
    return sortDirection === "asc" ? (
      <ArrowUp className="h-3.5 w-3.5 text-blue-600" aria-hidden="true" />
    ) : (
      <ArrowDown className="h-3.5 w-3.5 text-blue-600" aria-hidden="true" />
    );
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-slate-900">
            Commission Rules
          </h1>
          <p className="mt-1 text-sm text-slate-500">
            Define percentage and fixed commission tiers with versioned historical protection.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2.5">
          <Button
            variant="outline"
            onClick={() => exportRulesCsv(items)}
            disabled={items.length === 0}
          >
            <Download className="h-4 w-4" aria-hidden="true" />
            Export CSV
          </Button>
          <Link
            href="/commissions/rules/new"
            className={buttonVariants({ variant: "primary" })}
          >
            <Plus className="h-4 w-4" aria-hidden="true" />
            Create Rule
          </Link>
        </div>
      </div>

      <CommissionSubnav />

      {isError ? (
        <Card className="border-red-200 bg-red-50/50">
          <CardContent className="flex items-center justify-between gap-4 p-5">
            <div className="flex items-center gap-3">
              <AlertCircle className="h-5 w-5 text-red-600" aria-hidden="true" />
              <p className="text-sm font-medium text-red-900">
                Unable to load commission rules.
              </p>
            </div>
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
              aria-label="Search rules by name or partner"
              placeholder="Search rule name or partner..."
              value={search}
              onChange={(e) =>
                updateParams({ search: e.target.value || null, page: "1" })
              }
              className="pl-9"
            />
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <Select
              aria-label="Filter by commission type"
              value={commissionType}
              onChange={(e) =>
                updateParams({ type: e.target.value, page: "1" })
              }
            >
              <option value="all">All Types</option>
              <option value="percentage">Percentage</option>
              <option value="fixed">Fixed</option>
            </Select>
            <Select
              aria-label="Filter by rule status"
              value={status}
              onChange={(e) =>
                updateParams({ status: e.target.value, page: "1" })
              }
            >
              <option value="all">All Statuses</option>
              {Object.entries(RULE_STATUS_LABELS).map(([val, lbl]) => (
                <option key={val} value={val}>
                  {lbl}
                </option>
              ))}
            </Select>
          </div>
        </div>

        {isLoading ? (
          <div className="space-y-3 p-6">
            {Array.from({ length: 6 }).map((_, i) => (
              <Skeleton key={i} className="h-12 w-full" />
            ))}
          </div>
        ) : items.length === 0 ? (
          <div className="p-6">
            <EmptyState
              icon={FileSpreadsheet}
              title="No matching commission rules"
              description="Adjust your search or filter criteria, or create a new commission rule."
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
                    Rule ID {renderSortIcon("id")}
                  </button>
                </TableHead>
                <TableHead>
                  <button
                    type="button"
                    onClick={() => handleSort("name")}
                    className="inline-flex items-center gap-1 uppercase cursor-pointer"
                  >
                    Rule Name {renderSortIcon("name")}
                  </button>
                </TableHead>
                <TableHead>Partner / Tier</TableHead>
                <TableHead>
                  <button
                    type="button"
                    onClick={() => handleSort("commissionValue")}
                    className="inline-flex items-center gap-1 uppercase cursor-pointer"
                  >
                    Rate / Value {renderSortIcon("commissionValue")}
                  </button>
                </TableHead>
                <TableHead className="hidden md:table-cell">
                  <button
                    type="button"
                    onClick={() => handleSort("effectiveFrom")}
                    className="inline-flex items-center gap-1 uppercase cursor-pointer"
                  >
                    Effective {renderSortIcon("effectiveFrom")}
                  </button>
                </TableHead>
                <TableHead>Status</TableHead>
                <TableHead className="text-right">Actions</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {items.map((rule) => (
                <TableRow key={rule.id}>
                  <TableCell className="font-mono text-xs font-semibold">
                    <Link
                      href={`/commissions/rules/${rule.id}`}
                      className="text-blue-600 hover:underline"
                    >
                      {rule.id}
                    </Link>
                    <span className="ml-1.5 rounded bg-slate-100 px-1.5 py-0.5 text-[10px] text-slate-600">
                      v{rule.version}
                    </span>
                  </TableCell>
                  <TableCell>
                    <Link
                      href={`/commissions/rules/${rule.id}`}
                      className="font-medium text-slate-900 hover:text-blue-600"
                    >
                      {rule.name}
                    </Link>
                    {rule.hasHistoricalUsage ? (
                      <p className="text-[11px] text-slate-400">
                        Applied to calculations (version-protected)
                      </p>
                    ) : null}
                  </TableCell>
                  <TableCell>
                    <p className="text-sm text-slate-700">{rule.partnerName}</p>
                    <div className="mt-0.5">
                      <PartnerTierBadge tier={rule.partnerType} />
                    </div>
                  </TableCell>
                  <TableCell className="font-semibold tabular-nums">
                    {rule.commissionType === "percentage" ? (
                      <Badge variant="primary">{rule.commissionValue}%</Badge>
                    ) : (
                      <Badge variant="default">
                        {formatCurrency(rule.commissionValue)}
                      </Badge>
                    )}
                  </TableCell>
                  <TableCell className="hidden text-slate-500 md:table-cell">
                    {rule.effectiveFrom}
                    {rule.effectiveUntil ? ` → ${rule.effectiveUntil}` : ""}
                  </TableCell>
                  <TableCell>
                    <RuleStatusBadge status={rule.status} />
                  </TableCell>
                  <TableCell className="text-right">
                    <div className="inline-flex items-center gap-1">
                      <Link
                        href={`/commissions/rules/${rule.id}`}
                        aria-label={`View ${rule.name}`}
                        className="inline-flex h-8 w-8 items-center justify-center rounded-md text-slate-500 hover:bg-slate-100 hover:text-slate-900"
                      >
                        <Eye className="h-4 w-4" aria-hidden="true" />
                      </Link>
                      <Link
                        href={`/commissions/rules/${rule.id}/edit`}
                        aria-label={`Edit ${rule.name}`}
                        className="inline-flex h-8 w-8 items-center justify-center rounded-md text-slate-500 hover:bg-slate-100 hover:text-slate-900"
                      >
                        <Pencil className="h-4 w-4" aria-hidden="true" />
                      </Link>
                      <button
                        type="button"
                        disabled={rule.status === "inactive"}
                        onClick={() => setDeactivateTarget(rule)}
                        aria-label={`Deactivate ${rule.name}`}
                        className="inline-flex h-8 w-8 items-center justify-center rounded-md text-slate-500 hover:bg-amber-50 hover:text-amber-700 disabled:opacity-40 cursor-pointer"
                      >
                        <Ban className="h-4 w-4" aria-hidden="true" />
                      </button>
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
              Total: <strong className="text-slate-900">{total}</strong> rules
            </span>
            <Select
              aria-label="Rules per page"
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
        open={Boolean(deactivateTarget)}
        title="Deactivate commission rule?"
        description={
          deactivateTarget
            ? `Deactivating "${deactivateTarget.name}" stops it from being used in new calculations while preserving all historical calculations.`
            : ""
        }
        confirmLabel="Deactivate Rule"
        isLoading={deactivateMutation.isPending}
        onConfirm={() => {
          if (!deactivateTarget) return;
          deactivateMutation.mutate(deactivateTarget.id, {
            onSuccess: () => setDeactivateTarget(null),
          });
        }}
        onCancel={() => setDeactivateTarget(null)}
      />
    </div>
  );
}
