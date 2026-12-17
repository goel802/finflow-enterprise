"use client";

import { useState } from "react";
import Link from "next/link";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import {
  AlertCircle,
  ChevronLeft,
  ChevronRight,
  Download,
  Plus,
  Search,
} from "lucide-react";
import { Button, buttonVariants } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Select } from "@/components/ui/select";
import {
  OPERATIONAL_STATUS_LABELS,
  PARTNER_TYPE_LABELS,
  VERIFICATION_STATUS_LABELS,
} from "../data/partners.mock";
import { usePartners } from "../hooks/use-partners";
import { PartnerPerformanceSection } from "./partner-performance-section";
import { PartnerSummaryCards } from "./partner-summary-cards";
import { PartnerTable } from "./partner-table";
import type {
  OperationalStatus,
  Partner,
  PartnerSortField,
  PartnerType,
  SortDirection,
  VerificationStatus,
} from "../types/partner.types";

function escapeCsvCell(value: string): string {
  if (value.includes(",") || value.includes('"') || value.includes("\n")) {
    return `"${value.replace(/"/g, '""')}"`;
  }
  return value;
}

function exportPartnersCsv(partners: Partner[]) {
  const headers = [
    "Partner ID",
    "Partner Name",
    "Company",
    "Email",
    "Phone",
    "Partner Type",
    "Verification Status",
    "Operational Status",
    "Created Date",
  ];

  const rows = partners.map((p) => [
    p.id,
    `${p.firstName} ${p.lastName}`,
    p.companyName,
    p.email,
    p.phone,
    PARTNER_TYPE_LABELS[p.partnerType],
    VERIFICATION_STATUS_LABELS[p.verificationStatus],
    OPERATIONAL_STATUS_LABELS[p.operationalStatus],
    p.createdAt.slice(0, 10),
  ]);

  const csv = [headers, ...rows]
    .map((row) => row.map((cell) => escapeCsvCell(String(cell))).join(","))
    .join("\n");

  const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = `finflow-partners-${new Date().toISOString().slice(0, 10)}.csv`;
  link.click();
  URL.revokeObjectURL(url);
}

export function PartnersListView() {
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();

  const search = searchParams.get("search") ?? "";
  const verificationStatus =
    (searchParams.get("verification") as VerificationStatus | null) ?? "all";
  const operationalStatus =
    (searchParams.get("status") as OperationalStatus | null) ?? "all";
  const partnerType =
    (searchParams.get("type") as PartnerType | null) ?? "all";
  const page = Math.max(1, Number(searchParams.get("page") ?? "1") || 1);
  const pageSize = Number(searchParams.get("pageSize") ?? "10") || 10;

  const [sortBy, setSortBy] = useState<PartnerSortField>("createdAt");
  const [sortDirection, setSortDirection] = useState<SortDirection>("desc");

  function updateQueryParams(updates: Record<string, string | null>) {
    const next = new URLSearchParams(searchParams.toString());
    for (const [key, value] of Object.entries(updates)) {
      if (!value || value === "all") {
        next.delete(key);
      } else {
        next.set(key, value);
      }
    }
    const qs = next.toString();
    router.replace(qs ? `${pathname}?${qs}` : pathname, { scroll: false });
  }

  const { data, isLoading, isError, refetch } = usePartners({
    search,
    verificationStatus,
    operationalStatus,
    partnerType,
    sortBy,
    sortDirection,
    page,
    pageSize,
  });

  function handleSort(field: PartnerSortField) {
    if (sortBy === field) {
      setSortDirection((prev) => (prev === "asc" ? "desc" : "asc"));
    } else {
      setSortBy(field);
      setSortDirection("asc");
    }
    updateQueryParams({ page: "1" });
  }

  function handleResetFilters() {
    router.replace(pathname, { scroll: false });
  }

  const items = data?.items ?? [];
  const total = data?.total ?? 0;
  const totalPages = data?.totalPages ?? 1;
  const currentPage = data?.page ?? page;
  const startRow = total === 0 ? 0 : (currentPage - 1) * pageSize + 1;
  const endRow = Math.min(currentPage * pageSize, total);

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-slate-900">
            Partners
          </h1>
          <p className="mt-1 text-sm text-slate-500">
            Onboard, verify, and manage channel, referral, and strategic partners.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2.5">
          <Button
            variant="outline"
            onClick={() => exportPartnersCsv(items)}
            disabled={items.length === 0}
          >
            <Download className="h-4 w-4" aria-hidden="true" />
            Export CSV
          </Button>
          <Link
            href="/partners/new"
            className={buttonVariants({ variant: "primary" })}
          >
            <Plus className="h-4 w-4" aria-hidden="true" />
            Onboard Partner
          </Link>
        </div>
      </div>

      {/* KPI cards */}
      <PartnerSummaryCards summary={data?.summary} isLoading={isLoading} />

      {/* Error state */}
      {isError ? (
        <Card className="border-red-200 bg-red-50/50">
          <CardContent className="flex flex-col items-start justify-between gap-4 p-5 sm:flex-row sm:items-center">
            <div className="flex items-center gap-3">
              <AlertCircle
                className="h-5 w-5 shrink-0 text-red-600"
                aria-hidden="true"
              />
              <div>
                <p className="text-sm font-semibold text-red-900">
                  Unable to load partners
                </p>
                <p className="text-xs text-red-700">
                  Please retry loading the partner directory.
                </p>
              </div>
            </div>
            <Button
              variant="outline"
              size="sm"
              onClick={() => {
                void refetch();
              }}
            >
              Retry
            </Button>
          </CardContent>
        </Card>
      ) : null}

      {/* Filter bar + Table */}
      <Card>
        <div className="flex flex-col gap-3 border-b border-slate-200 p-4 lg:flex-row lg:items-center lg:justify-between">
          <div className="relative w-full lg:max-w-sm">
            <Search
              aria-hidden="true"
              className="pointer-events-none absolute top-2.5 left-3 h-4 w-4 text-slate-400"
            />
            <Input
              type="search"
              aria-label="Search partners by name, email, or company"
              placeholder="Search name, email, or company..."
              value={search}
              onChange={(event) =>
                updateQueryParams({
                  search: event.target.value || null,
                  page: "1",
                })
              }
              className="pl-9"
            />
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <Select
              aria-label="Filter by verification status"
              value={verificationStatus}
              onChange={(event) =>
                updateQueryParams({
                  verification: event.target.value,
                  page: "1",
                })
              }
            >
              <option value="all">All Verification</option>
              {Object.entries(VERIFICATION_STATUS_LABELS).map(([val, lbl]) => (
                <option key={val} value={val}>
                  {lbl}
                </option>
              ))}
            </Select>

            <Select
              aria-label="Filter by operational status"
              value={operationalStatus}
              onChange={(event) =>
                updateQueryParams({
                  status: event.target.value,
                  page: "1",
                })
              }
            >
              <option value="all">All Operational</option>
              {Object.entries(OPERATIONAL_STATUS_LABELS).map(([val, lbl]) => (
                <option key={val} value={val}>
                  {lbl}
                </option>
              ))}
            </Select>

            <Select
              aria-label="Filter by partner type"
              value={partnerType}
              onChange={(event) =>
                updateQueryParams({
                  type: event.target.value,
                  page: "1",
                })
              }
            >
              <option value="all">All Types</option>
              {Object.entries(PARTNER_TYPE_LABELS).map(([val, lbl]) => (
                <option key={val} value={val}>
                  {lbl}
                </option>
              ))}
            </Select>
          </div>
        </div>

        <PartnerTable
          partners={items}
          isLoading={isLoading}
          sortBy={sortBy}
          sortDirection={sortDirection}
          onSort={handleSort}
          onResetFilters={handleResetFilters}
        />

        {/* Pagination */}
        <div className="flex flex-col items-center justify-between gap-3 border-t border-slate-200 px-4 py-3 sm:flex-row">
          <div className="flex items-center gap-3 text-xs text-slate-500">
            <span className="tabular-nums">
              Showing <strong className="text-slate-900">{startRow}</strong> to{" "}
              <strong className="text-slate-900">{endRow}</strong> of{" "}
              <strong className="text-slate-900">{total}</strong> partners
            </span>
            <div className="flex items-center gap-1.5">
              <span>Rows:</span>
              <Select
                aria-label="Partners per page"
                value={String(pageSize)}
                onChange={(event) =>
                  updateQueryParams({
                    pageSize: event.target.value,
                    page: "1",
                  })
                }
                className="h-8 text-xs"
              >
                <option value="10">10</option>
                <option value="20">20</option>
                <option value="50">50</option>
              </Select>
            </div>
          </div>

          <div className="flex items-center gap-1.5">
            <Button
              variant="outline"
              size="sm"
              disabled={currentPage <= 1}
              onClick={() =>
                updateQueryParams({ page: String(Math.max(1, currentPage - 1)) })
              }
            >
              <ChevronLeft className="h-4 w-4" aria-hidden="true" />
              Previous
            </Button>
            <span className="px-2 text-xs font-medium text-slate-600 tabular-nums">
              Page {currentPage} of {totalPages}
            </span>
            <Button
              variant="outline"
              size="sm"
              disabled={currentPage >= totalPages}
              onClick={() =>
                updateQueryParams({
                  page: String(Math.min(totalPages, currentPage + 1)),
                })
              }
            >
              Next
              <ChevronRight className="h-4 w-4" aria-hidden="true" />
            </Button>
          </div>
        </div>
      </Card>

      {/* Performance Analytics */}
      <PartnerPerformanceSection
        monthlyPerformance={data?.monthlyPerformance}
        topPartners={data?.topPartners}
        isLoading={isLoading}
      />
    </div>
  );
}
