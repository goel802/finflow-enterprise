"use client";

import Link from "next/link";
import {
  ArrowDown,
  ArrowUp,
  ArrowUpDown,
  Eye,
  Handshake,
  Pencil,
  Percent,
  ShieldCheck,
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
  OperationalStatusBadge,
  PartnerTypeBadge,
  VerificationStatusBadge,
} from "./partner-badges";
import type {
  Partner,
  PartnerSortField,
  SortDirection,
} from "../types/partner.types";

interface PartnerTableProps {
  partners: Partner[];
  isLoading: boolean;
  sortBy: PartnerSortField;
  sortDirection: SortDirection;
  onSort: (field: PartnerSortField) => void;
  onResetFilters: () => void;
}

function SortableHeader({
  label,
  field,
  activeField,
  direction,
  onSort,
}: {
  label: string;
  field: PartnerSortField;
  activeField: PartnerSortField;
  direction: SortDirection;
  onSort: (field: PartnerSortField) => void;
}) {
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

export function PartnerTable({
  partners,
  isLoading,
  sortBy,
  sortDirection,
  onSort,
  onResetFilters,
}: PartnerTableProps) {
  if (isLoading) {
    return (
      <div className="space-y-3 p-6">
        {Array.from({ length: 8 }).map((_, index) => (
          <Skeleton key={index} className="h-12 w-full rounded-md" />
        ))}
      </div>
    );
  }

  if (partners.length === 0) {
    return (
      <div className="p-6">
        <EmptyState
          icon={Handshake}
          title="No matching partners found"
          description="Adjust your search query or status filters to view partner records."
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
              label="Partner ID"
              field="id"
              activeField={sortBy}
              direction={sortDirection}
              onSort={onSort}
            />
          </TableHead>
          <TableHead>
            <SortableHeader
              label="Partner Name"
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
          <TableHead className="hidden xl:table-cell">Email</TableHead>
          <TableHead className="hidden 2xl:table-cell">Phone</TableHead>
          <TableHead>
            <SortableHeader
              label="Partner Type"
              field="partnerType"
              activeField={sortBy}
              direction={sortDirection}
              onSort={onSort}
            />
          </TableHead>
          <TableHead>
            <SortableHeader
              label="Verification Status"
              field="verificationStatus"
              activeField={sortBy}
              direction={sortDirection}
              onSort={onSort}
            />
          </TableHead>
          <TableHead>
            <SortableHeader
              label="Operational Status"
              field="operationalStatus"
              activeField={sortBy}
              direction={sortDirection}
              onSort={onSort}
            />
          </TableHead>
          <TableHead className="hidden lg:table-cell">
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
        {partners.map((partner) => {
          const fullName = `${partner.firstName} ${partner.lastName}`;
          return (
            <TableRow key={partner.id}>
              <TableCell className="font-mono text-xs font-semibold text-slate-600">
                <Link
                  href={`/partners/${partner.id}`}
                  className="hover:text-blue-600 hover:underline"
                >
                  {partner.id}
                </Link>
              </TableCell>
              <TableCell>
                <Link
                  href={`/partners/${partner.id}`}
                  className="font-medium text-slate-900 hover:text-blue-600"
                >
                  {fullName}
                </Link>
                <p className="text-xs text-slate-500 xl:hidden">
                  {partner.email}
                </p>
              </TableCell>
              <TableCell className="font-medium text-slate-700">
                {partner.companyName}
              </TableCell>
              <TableCell className="hidden text-slate-600 xl:table-cell">
                {partner.email}
              </TableCell>
              <TableCell className="hidden text-slate-500 tabular-nums 2xl:table-cell">
                {partner.phone}
              </TableCell>
              <TableCell>
                <PartnerTypeBadge type={partner.partnerType} />
              </TableCell>
              <TableCell>
                <VerificationStatusBadge status={partner.verificationStatus} />
              </TableCell>
              <TableCell>
                <OperationalStatusBadge status={partner.operationalStatus} />
              </TableCell>
              <TableCell className="hidden text-slate-500 lg:table-cell">
                {formatDate(partner.createdAt)}
              </TableCell>
              <TableCell className="text-right">
                <div className="inline-flex items-center justify-end gap-1">
                  <Link
                    href={`/partners/${partner.id}`}
                    aria-label={`View ${fullName}`}
                    title="Partner details"
                    className="inline-flex h-8 w-8 items-center justify-center rounded-md text-slate-500 hover:bg-slate-100 hover:text-slate-900"
                  >
                    <Eye className="h-4 w-4" aria-hidden="true" />
                  </Link>
                  <Link
                    href={`/partners/${partner.id}/edit`}
                    aria-label={`Edit ${fullName}`}
                    title="Edit partner"
                    className="inline-flex h-8 w-8 items-center justify-center rounded-md text-slate-500 hover:bg-slate-100 hover:text-slate-900"
                  >
                    <Pencil className="h-4 w-4" aria-hidden="true" />
                  </Link>
                  <Link
                    href={`/partners/${partner.id}/verification`}
                    aria-label={`Verify ${fullName}`}
                    title="KYB verification"
                    className="inline-flex h-8 w-8 items-center justify-center rounded-md text-slate-500 hover:bg-slate-100 hover:text-blue-600"
                  >
                    <ShieldCheck className="h-4 w-4" aria-hidden="true" />
                  </Link>
                  <Link
                    href={`/partners/${partner.id}/commissions`}
                    aria-label={`Commissions for ${fullName}`}
                    title="Commission rules"
                    className="inline-flex h-8 w-8 items-center justify-center rounded-md text-slate-500 hover:bg-slate-100 hover:text-emerald-600"
                  >
                    <Percent className="h-4 w-4" aria-hidden="true" />
                  </Link>
                </div>
              </TableCell>
            </TableRow>
          );
        })}
      </TableBody>
    </Table>
  );
}
