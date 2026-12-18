"use client";

import Link from "next/link";
import { Eye, Plus } from "lucide-react";
import { buttonVariants } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { formatCurrency, formatDate } from "@/lib/utils";
import { usePayoutBatches } from "../hooks/use-payouts";
import { PayoutStatusBadge } from "./payout-badges";
import { PayoutSubnav } from "./payout-subnav";

export function PayoutBatchesView() {
  const { data: batches = [], isLoading } = usePayoutBatches();

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-slate-900">
            Payout Batches
          </h1>
          <p className="mt-1 text-sm text-slate-500">
            Group approved commissions into governed disbursement batches.
          </p>
        </div>

        <Link
          href="/payouts/batches/new"
          className={buttonVariants({ variant: "primary" })}
        >
          <Plus className="h-4 w-4" aria-hidden="true" />
          New Payout Batch
        </Link>
      </div>

      <PayoutSubnav />

      <Card>
        <CardContent className="px-0 pb-2 pt-2">
          {isLoading ? (
            <div className="space-y-3 px-6 py-4">
              {Array.from({ length: 4 }).map((_, i) => (
                <Skeleton key={i} className="h-12 w-full" />
              ))}
            </div>
          ) : (
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Batch ID</TableHead>
                  <TableHead>Period</TableHead>
                  <TableHead>Partners</TableHead>
                  <TableHead>Commissions</TableHead>
                  <TableHead className="text-right">Gross</TableHead>
                  <TableHead className="text-right">Net Payable</TableHead>
                  <TableHead>Submitted</TableHead>
                  <TableHead>Status</TableHead>
                  <TableHead className="text-right">Details</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {batches.map((b) => (
                  <TableRow key={b.id}>
                    <TableCell className="font-mono text-xs font-semibold">
                      <Link
                        href={`/payouts/batches/${b.id}`}
                        className="text-blue-600 hover:underline"
                      >
                        {b.id}
                      </Link>
                    </TableCell>
                    <TableCell className="font-medium text-slate-900">
                      {b.periodLabel}
                    </TableCell>
                    <TableCell className="tabular-nums">{b.partnerCount}</TableCell>
                    <TableCell className="tabular-nums">
                      {b.commissionCount}
                    </TableCell>
                    <TableCell className="text-right tabular-nums">
                      {formatCurrency(b.grossAmount)}
                    </TableCell>
                    <TableCell className="text-right font-semibold tabular-nums">
                      {formatCurrency(b.netAmount)}
                    </TableCell>
                    <TableCell className="text-slate-500">
                      {formatDate(b.submittedAt)}
                    </TableCell>
                    <TableCell>
                      <PayoutStatusBadge status={b.status} />
                    </TableCell>
                    <TableCell className="text-right">
                      <Link
                        href={`/payouts/batches/${b.id}`}
                        aria-label={`View batch ${b.id}`}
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
