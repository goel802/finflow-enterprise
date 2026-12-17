import Link from "next/link";
import { ArrowRight, Receipt } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { buttonVariants } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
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
import type { RecentTransaction, TransactionStatus } from "@/types/dashboard";

const STATUS_BADGE_MAP: Record<
  TransactionStatus,
  { label: string; variant: "success" | "warning" | "primary" | "danger" }
> = {
  completed: { label: "Completed", variant: "success" },
  pending: { label: "Pending", variant: "warning" },
  processing: { label: "Processing", variant: "primary" },
  failed: { label: "Failed", variant: "danger" },
};

interface RecentTransactionsTableProps {
  transactions?: RecentTransaction[];
  isLoading: boolean;
}

export function RecentTransactionsTable({
  transactions,
  isLoading,
}: RecentTransactionsTableProps) {
  return (
    <Card>
      <CardHeader>
        <div>
          <CardTitle>Recent Transactions</CardTitle>
          <CardDescription>
            Latest enterprise invoices and settlement statuses
          </CardDescription>
        </div>
        <Link
          href="/payments"
          className={buttonVariants({ variant: "outline", size: "sm" })}
        >
          View all
          <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
        </Link>
      </CardHeader>

      <CardContent className="px-0 pb-2">
        {isLoading ? (
          <div className="space-y-3 px-6 pb-4">
            {Array.from({ length: 5 }).map((_, index) => (
              <Skeleton key={index} className="h-11 w-full rounded-md" />
            ))}
          </div>
        ) : !transactions || transactions.length === 0 ? (
          <div className="px-6 pb-4">
            <EmptyState
              icon={Receipt}
              title="No recent transactions"
              description="Customer payments and invoice settlements will appear here."
            />
          </div>
        ) : (
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Customer</TableHead>
                <TableHead className="hidden sm:table-cell">Partner</TableHead>
                <TableHead>Status</TableHead>
                <TableHead className="hidden md:table-cell">Date</TableHead>
                <TableHead className="text-right">Amount</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {transactions.map((tx) => {
                const statusInfo = STATUS_BADGE_MAP[tx.status];
                return (
                  <TableRow key={tx.id}>
                    <TableCell>
                      <div className="min-w-0">
                        <p className="truncate font-medium text-slate-900">
                          {tx.customerName}
                        </p>
                        <p className="truncate text-xs text-slate-500">
                          {tx.reference} &middot; {tx.type}
                        </p>
                      </div>
                    </TableCell>
                    <TableCell className="hidden text-slate-600 sm:table-cell">
                      {tx.partnerName}
                    </TableCell>
                    <TableCell>
                      <Badge variant={statusInfo.variant}>
                        {statusInfo.label}
                      </Badge>
                    </TableCell>
                    <TableCell className="hidden text-slate-500 md:table-cell">
                      {formatDate(tx.date)}
                    </TableCell>
                    <TableCell className="text-right font-semibold text-slate-900 tabular-nums">
                      {formatCurrency(tx.amount)}
                    </TableCell>
                  </TableRow>
                );
              })}
            </TableBody>
          </Table>
        )}
      </CardContent>
    </Card>
  );
}
