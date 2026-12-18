"use client";

import { useState } from "react";
import Link from "next/link";
import { Eye, RotateCcw, Search } from "lucide-react";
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
import { formatCurrency } from "@/lib/utils";
import { REFUND_STATUS_LABELS } from "../data/payments.mock";
import { useRefunds } from "../hooks/use-payments";
import { RefundStatusBadge } from "./payment-badges";
import { PaymentSubnav } from "./payment-subnav";
import type { RefundStatus } from "../types/payment.types";

export function RefundsListView() {
  const { data: refunds = [], isLoading } = useRefunds();
  const [search, setSearch] = useState("");
  const [status, setStatus] = useState<RefundStatus | "all">("all");

  const filtered = refunds.filter((r) => {
    if (status !== "all" && r.status !== status) return false;
    if (!search.trim()) return true;
    const q = search.trim().toLowerCase();
    return (
      r.id.toLowerCase().includes(q) ||
      r.originalPaymentId.toLowerCase().includes(q) ||
      r.customerName.toLowerCase().includes(q) ||
      r.refundReference.toLowerCase().includes(q)
    );
  });

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight text-slate-900">
          Refund Management
        </h1>
        <p className="mt-1 text-sm text-slate-500">
          Review full and partial refund requests, approvals, and simulated refund settlements.
        </p>
      </div>

      <PaymentSubnav />

      <Card>
        <div className="flex flex-col gap-3 border-b border-slate-200 p-4 sm:flex-row sm:items-center sm:justify-between">
          <div className="relative w-full sm:max-w-sm">
            <Search
              aria-hidden="true"
              className="pointer-events-none absolute top-2.5 left-3 h-4 w-4 text-slate-400"
            />
            <Input
              type="search"
              aria-label="Search refunds"
              placeholder="Search refund ID, payment ID, customer..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              className="pl-9"
            />
          </div>

          <Select
            aria-label="Filter by refund status"
            value={status}
            onChange={(e) => setStatus(e.target.value as RefundStatus | "all")}
          >
            <option value="all">All Statuses</option>
            {Object.entries(REFUND_STATUS_LABELS).map(([val, lbl]) => (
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
                icon={RotateCcw}
                title="No refunds match filters"
                description="Request a refund from any successful payment transaction."
              />
            </div>
          ) : (
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Refund ID</TableHead>
                  <TableHead>Original Payment</TableHead>
                  <TableHead>Customer</TableHead>
                  <TableHead>Reason</TableHead>
                  <TableHead>Requested</TableHead>
                  <TableHead>Status</TableHead>
                  <TableHead className="text-right">Amount</TableHead>
                  <TableHead className="text-right">Details</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {filtered.map((r) => (
                  <TableRow key={r.id}>
                    <TableCell className="font-mono text-xs font-semibold">
                      <Link
                        href={`/payments/refunds/${r.id}`}
                        className="text-blue-600 hover:underline"
                      >
                        {r.id}
                      </Link>
                    </TableCell>
                    <TableCell className="font-mono text-xs">
                      <Link
                        href={`/payments/${r.originalPaymentId}`}
                        className="text-slate-700 hover:text-blue-600 hover:underline"
                      >
                        {r.originalPaymentId}
                      </Link>
                    </TableCell>
                    <TableCell className="font-medium text-slate-900">
                      {r.customerName}
                    </TableCell>
                    <TableCell className="max-w-xs truncate text-slate-600">
                      {r.refundReason}
                    </TableCell>
                    <TableCell className="text-slate-500">
                      {r.requestedDate}
                    </TableCell>
                    <TableCell>
                      <RefundStatusBadge status={r.status} />
                    </TableCell>
                    <TableCell className="text-right font-semibold tabular-nums">
                      {formatCurrency(r.refundAmount, { currency: r.currency })}
                    </TableCell>
                    <TableCell className="text-right">
                      <Link
                        href={`/payments/refunds/${r.id}`}
                        aria-label={`View refund ${r.id}`}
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
        </CardContent>
      </Card>
    </div>
  );
}
