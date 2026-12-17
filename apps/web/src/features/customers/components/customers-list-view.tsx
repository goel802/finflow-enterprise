"use client";

import { useState } from "react";
import Link from "next/link";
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
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import { Input } from "@/components/ui/input";
import { Select } from "@/components/ui/select";
import {
  CUSTOMER_STATUS_LABELS,
  CUSTOMER_TYPE_LABELS,
} from "../data/customers.mock";
import { useArchiveCustomer, useCustomers } from "../hooks/use-customers";
import { CustomerSummaryCards } from "./customer-summary-cards";
import { CustomerTable } from "./customer-table";
import type {
  Customer,
  CustomerSortField,
  CustomerStatus,
  CustomerType,
  SortDirection,
} from "../types/customer.types";

function escapeCsvCell(value: string): string {
  if (value.includes(",") || value.includes('"') || value.includes("\n")) {
    return `"${value.replace(/"/g, '""')}"`;
  }
  return value;
}

function exportCustomersCsv(customers: Customer[]) {
  const headers = [
    "Customer ID",
    "First Name",
    "Last Name",
    "Company",
    "Email",
    "Phone",
    "Customer Type",
    "Status",
    "Assigned Rep",
    "Created Date",
  ];

  const rows = customers.map((c) => [
    c.id,
    c.firstName,
    c.lastName,
    c.companyName,
    c.email,
    c.phone,
    CUSTOMER_TYPE_LABELS[c.customerType],
    CUSTOMER_STATUS_LABELS[c.status],
    c.assignedRep,
    c.createdAt.slice(0, 10),
  ]);

  const csvContent = [headers, ...rows]
    .map((row) => row.map((cell) => escapeCsvCell(String(cell))).join(","))
    .join("\n");

  const blob = new Blob([csvContent], { type: "text/csv;charset=utf-8;" });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = `finflow-customers-${new Date().toISOString().slice(0, 10)}.csv`;
  link.click();
  URL.revokeObjectURL(url);
}

export function CustomersListView() {
  const [search, setSearch] = useState("");
  const [status, setStatus] = useState<CustomerStatus | "all">("all");
  const [customerType, setCustomerType] = useState<CustomerType | "all">("all");
  const [sortBy, setSortBy] = useState<CustomerSortField>("createdAt");
  const [sortDirection, setSortDirection] = useState<SortDirection>("desc");
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(10);
  const [archiveTarget, setArchiveTarget] = useState<Customer | null>(null);

  const { data, isLoading, isError, refetch } = useCustomers({
    search,
    status,
    customerType,
    sortBy,
    sortDirection,
    page,
    pageSize,
  });

  const archiveMutation = useArchiveCustomer(archiveTarget?.id ?? "");

  function handleSort(field: CustomerSortField) {
    if (sortBy === field) {
      setSortDirection((prev) => (prev === "asc" ? "desc" : "asc"));
    } else {
      setSortBy(field);
      setSortDirection("asc");
    }
    setPage(1);
  }

  function handleResetFilters() {
    setSearch("");
    setStatus("all");
    setCustomerType("all");
    setPage(1);
  }

  function handleConfirmArchive() {
    if (!archiveTarget) return;
    archiveMutation.mutate(undefined, {
      onSuccess: () => {
        setArchiveTarget(null);
      },
    });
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
            Customers
          </h1>
          <p className="mt-1 text-sm text-slate-500">
            Manage and track customer relationships.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <Button
            variant="outline"
            onClick={() => exportCustomersCsv(items)}
            disabled={items.length === 0}
          >
            <Download className="h-4 w-4" aria-hidden="true" />
            Export
          </Button>
          <Link
            href="/customers/new"
            className={buttonVariants({ variant: "primary" })}
          >
            <Plus className="h-4 w-4" aria-hidden="true" />
            Add Customer
          </Link>
        </div>
      </div>

      {/* Summary cards */}
      <CustomerSummaryCards summary={data?.summary} isLoading={isLoading} />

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
                  Unable to load customer directory
                </p>
                <p className="text-xs text-red-700">
                  Please retry loading the customer records.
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
        <div className="flex flex-col gap-3 border-b border-slate-200 p-4 sm:flex-row sm:items-center sm:justify-between">
          <div className="relative w-full sm:max-w-sm">
            <Search
              aria-hidden="true"
              className="pointer-events-none absolute top-2.5 left-3 h-4 w-4 text-slate-400"
            />
            <Input
              type="search"
              aria-label="Search customers by name, email, or company"
              placeholder="Search name, email, or company..."
              value={search}
              onChange={(event) => {
                setSearch(event.target.value);
                setPage(1);
              }}
              className="pl-9"
            />
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            <Select
              aria-label="Filter by customer status"
              value={status}
              onChange={(event) => {
                setStatus(event.target.value as CustomerStatus | "all");
                setPage(1);
              }}
            >
              <option value="all">All Statuses</option>
              <option value="active">Active</option>
              <option value="pending">Pending</option>
              <option value="inactive">Inactive</option>
              <option value="archived">Archived</option>
            </Select>

            <Select
              aria-label="Filter by customer type"
              value={customerType}
              onChange={(event) => {
                setCustomerType(event.target.value as CustomerType | "all");
                setPage(1);
              }}
            >
              <option value="all">All Types</option>
              <option value="enterprise">Enterprise</option>
              <option value="mid_market">Mid-Market</option>
              <option value="smb">SMB</option>
              <option value="partner_referred">Partner Referred</option>
            </Select>
          </div>
        </div>

        <CustomerTable
          customers={items}
          isLoading={isLoading}
          sortBy={sortBy}
          sortDirection={sortDirection}
          onSort={handleSort}
          onRequestArchive={setArchiveTarget}
          onResetFilters={handleResetFilters}
        />

        {/* Pagination footer */}
        <div className="flex flex-col items-center justify-between gap-3 border-t border-slate-200 px-4 py-3 sm:flex-row">
          <div className="flex items-center gap-3 text-xs text-slate-500">
            <span className="tabular-nums">
              Showing <strong className="text-slate-900">{startRow}</strong> to{" "}
              <strong className="text-slate-900">{endRow}</strong> of{" "}
              <strong className="text-slate-900">{total}</strong> customers
            </span>
            <div className="flex items-center gap-1.5">
              <span>Rows:</span>
              <Select
                aria-label="Rows per page"
                value={String(pageSize)}
                onChange={(event) => {
                  setPageSize(Number(event.target.value));
                  setPage(1);
                }}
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
              onClick={() => setPage((prev) => Math.max(1, prev - 1))}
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
              onClick={() => setPage((prev) => Math.min(totalPages, prev + 1))}
            >
              Next
              <ChevronRight className="h-4 w-4" aria-hidden="true" />
            </Button>
          </div>
        </div>
      </Card>

      <ConfirmDialog
        open={Boolean(archiveTarget)}
        title="Archive customer record?"
        description={
          archiveTarget
            ? `Archiving ${archiveTarget.firstName} ${archiveTarget.lastName} (${archiveTarget.companyName}) marks the account as Archived while preserving all historical audit records.`
            : ""
        }
        confirmLabel="Archive Customer"
        isLoading={archiveMutation.isPending}
        onConfirm={handleConfirmArchive}
        onCancel={() => setArchiveTarget(null)}
      />
    </div>
  );
}
