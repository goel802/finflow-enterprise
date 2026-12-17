"use client";

import Link from "next/link";
import {
  Archive,
  ArrowDown,
  ArrowUp,
  ArrowUpDown,
  Eye,
  Pencil,
  Users,
} from "lucide-react";
import { Button } from "@/components/ui/button";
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
import { formatDate } from "@/lib/utils";
import {
  CustomerStatusBadge,
  CustomerTypeBadge,
} from "./customer-badges";
import type {
  Customer,
  CustomerSortField,
  SortDirection,
} from "../types/customer.types";

interface CustomerTableProps {
  customers: Customer[];
  isLoading: boolean;
  sortBy: CustomerSortField;
  sortDirection: SortDirection;
  onSort: (field: CustomerSortField) => void;
  onRequestArchive: (customer: Customer) => void;
  onResetFilters: () => void;
}

interface SortableHeaderProps {
  label: string;
  field: CustomerSortField;
  activeField: CustomerSortField;
  direction: SortDirection;
  onSort: (field: CustomerSortField) => void;
}

function SortableHeader({
  label,
  field,
  activeField,
  direction,
  onSort,
}: SortableHeaderProps) {
  const isActive = activeField === field;

  return (
    <button
      type="button"
      onClick={() => onSort(field)}
      className="inline-flex items-center gap-1 font-semibold text-slate-500 uppercase transition-colors hover:text-slate-900 cursor-pointer"
    >
      <span>{label}</span>
      {isActive ? (
        direction === "asc" ? (
          <ArrowUp className="h-3.5 w-3.5 text-blue-600" aria-hidden="true" />
        ) : (
          <ArrowDown className="h-3.5 w-3.5 text-blue-600" aria-hidden="true" />
        )
      ) : (
        <ArrowUpDown className="h-3.5 w-3.5 text-slate-400" aria-hidden="true" />
      )}
    </button>
  );
}

export function CustomerTable({
  customers,
  isLoading,
  sortBy,
  sortDirection,
  onSort,
  onRequestArchive,
  onResetFilters,
}: CustomerTableProps) {
  if (isLoading) {
    return (
      <div className="space-y-3 p-6">
        {Array.from({ length: 8 }).map((_, index) => (
          <Skeleton key={index} className="h-12 w-full rounded-md" />
        ))}
      </div>
    );
  }

  if (customers.length === 0) {
    return (
      <div className="p-6">
        <EmptyState
          icon={Users}
          title="No matching customers found"
          description="Try adjusting your search query, status filter, or customer type."
          action={
            <Button variant="outline" size="sm" onClick={onResetFilters}>
              Reset filters
            </Button>
          }
        />
      </div>
    );
  }

  return (
    <Table>
      <TableHeader>
        <TableRow>
          <TableHead>
            <SortableHeader
              label="Customer ID"
              field="id"
              activeField={sortBy}
              direction={sortDirection}
              onSort={onSort}
            />
          </TableHead>
          <TableHead>
            <SortableHeader
              label="Customer Name"
              field="name"
              activeField={sortBy}
              direction={sortDirection}
              onSort={onSort}
            />
          </TableHead>
          <TableHead>
            <SortableHeader
              label="Company"
              field="companyName"
              activeField={sortBy}
              direction={sortDirection}
              onSort={onSort}
            />
          </TableHead>
          <TableHead className="hidden lg:table-cell">Email</TableHead>
          <TableHead className="hidden xl:table-cell">Phone</TableHead>
          <TableHead>
            <SortableHeader
              label="Customer Type"
              field="customerType"
              activeField={sortBy}
              direction={sortDirection}
              onSort={onSort}
            />
          </TableHead>
          <TableHead>
            <SortableHeader
              label="Status"
              field="status"
              activeField={sortBy}
              direction={sortDirection}
              onSort={onSort}
            />
          </TableHead>
          <TableHead className="hidden md:table-cell">
            <SortableHeader
              label="Created Date"
              field="createdAt"
              activeField={sortBy}
              direction={sortDirection}
              onSort={onSort}
            />
          </TableHead>
          <TableHead className="text-right">Actions</TableHead>
        </TableRow>
      </TableHeader>
      <TableBody>
        {customers.map((customer) => {
          const fullName = `${customer.firstName} ${customer.lastName}`;
          const isArchived = customer.status === "archived";

          return (
            <TableRow key={customer.id}>
              <TableCell className="font-mono text-xs font-semibold text-slate-600">
                <Link
                  href={`/customers/${customer.id}`}
                  className="hover:text-blue-600 hover:underline"
                >
                  {customer.id}
                </Link>
              </TableCell>
              <TableCell>
                <Link
                  href={`/customers/${customer.id}`}
                  className="font-medium text-slate-900 hover:text-blue-600"
                >
                  {fullName}
                </Link>
                <p className="text-xs text-slate-500 lg:hidden">
                  {customer.email}
                </p>
              </TableCell>
              <TableCell className="font-medium text-slate-700">
                {customer.companyName}
              </TableCell>
              <TableCell className="hidden text-slate-600 lg:table-cell">
                {customer.email}
              </TableCell>
              <TableCell className="hidden text-slate-500 tabular-nums xl:table-cell">
                {customer.phone}
              </TableCell>
              <TableCell>
                <CustomerTypeBadge type={customer.customerType} />
              </TableCell>
              <TableCell>
                <CustomerStatusBadge status={customer.status} />
              </TableCell>
              <TableCell className="hidden text-slate-500 md:table-cell">
                {formatDate(customer.createdAt)}
              </TableCell>
              <TableCell className="text-right">
                <div className="inline-flex items-center justify-end gap-1">
                  <Link
                    href={`/customers/${customer.id}`}
                    aria-label={`View ${fullName}`}
                    title="View details"
                    className="inline-flex h-8 w-8 items-center justify-center rounded-md text-slate-500 transition-colors hover:bg-slate-100 hover:text-slate-900"
                  >
                    <Eye className="h-4 w-4" aria-hidden="true" />
                  </Link>
                  <Link
                    href={`/customers/${customer.id}/edit`}
                    aria-label={`Edit ${fullName}`}
                    title="Edit customer"
                    className="inline-flex h-8 w-8 items-center justify-center rounded-md text-slate-500 transition-colors hover:bg-slate-100 hover:text-slate-900"
                  >
                    <Pencil className="h-4 w-4" aria-hidden="true" />
                  </Link>
                  <button
                    type="button"
                    disabled={isArchived}
                    onClick={() => onRequestArchive(customer)}
                    aria-label={`Archive ${fullName}`}
                    title={isArchived ? "Already archived" : "Archive customer"}
                    className="inline-flex h-8 w-8 items-center justify-center rounded-md text-slate-500 transition-colors hover:bg-amber-50 hover:text-amber-700 disabled:cursor-not-allowed disabled:opacity-40 cursor-pointer"
                  >
                    <Archive className="h-4 w-4" aria-hidden="true" />
                  </button>
                </div>
              </TableCell>
            </TableRow>
          );
        })}
      </TableBody>
    </Table>
  );
}
