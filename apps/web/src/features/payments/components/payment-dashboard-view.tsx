"use client";

import { useState } from "react";
import Link from "next/link";
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import {
  AlertCircle,
  AlertTriangle,
  ArrowRight,
  CheckCircle2,
  Clock,
  DollarSign,
  Plus,
  RotateCcw,
  TrendingUp,
} from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button, buttonVariants } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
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
import { formatCurrency, formatNumber } from "@/lib/utils";
import { usePaymentDashboard } from "../hooks/use-payments";
import {
  PaymentMethodLabelBadge,
  PaymentStatusBadge,
} from "./payment-badges";
import { PaymentSubnav } from "./payment-subnav";
import type { PaymentDateRange } from "../types/payment.types";

export function PaymentDashboardView() {
  const [dateRange, setDateRange] = useState<PaymentDateRange>("30d");
  const { data, isLoading, isError, refetch } = usePaymentDashboard(dateRange);

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <div className="flex items-center gap-2.5">
            <h1 className="text-2xl font-semibold tracking-tight text-slate-900">
              Payments
            </h1>
            <Badge variant="outline">Mock Customer Collections</Badge>
          </div>
          <p className="mt-1 text-sm text-slate-500">
            Track incoming customer collections, allocations, refunds, and bank statement reconciliation.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <Select
            aria-label="Payment dashboard date range"
            value={dateRange}
            onChange={(e) => setDateRange(e.target.value as PaymentDateRange)}
          >
            <option value="30d">Last 30 Days</option>
            <option value="90d">Last 90 Days</option>
            <option value="ytd">Year to Date</option>
            <option value="12m">Last 12 Months</option>
          </Select>

          <Link
            href="/payments/record"
            className={buttonVariants({ variant: "primary" })}
          >
            <Plus className="h-4 w-4" aria-hidden="true" />
            Record Payment
          </Link>
        </div>
      </div>

      <PaymentSubnav />

      {isError ? (
        <Card className="border-red-200 bg-red-50/50">
          <CardContent className="flex items-center justify-between gap-4 p-5">
            <div className="flex items-center gap-3">
              <AlertCircle className="h-5 w-5 text-red-600" aria-hidden="true" />
              <p className="text-sm font-medium text-red-900">
                Unable to load payment dashboard metrics.
              </p>
            </div>
            <Button variant="outline" size="sm" onClick={() => void refetch()}>
              Retry
            </Button>
          </CardContent>
        </Card>
      ) : null}

      {/* 6 KPI Cards */}
      {isLoading || !data ? (
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-6">
          {Array.from({ length: 6 }).map((_, i) => (
            <Skeleton key={i} className="h-28 w-full rounded-xl" />
          ))}
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-6">
          {[
            {
              label: "Total Collected",
              value: formatCurrency(data.metrics.totalCollected),
              icon: DollarSign,
              tone: "bg-blue-50 text-blue-600",
            },
            {
              label: "Successful Payments",
              value: formatNumber(data.metrics.successfulPaymentsCount),
              icon: CheckCircle2,
              tone: "bg-emerald-50 text-emerald-600",
            },
            {
              label: "Pending Payments",
              value: formatCurrency(data.metrics.pendingPaymentsAmount),
              icon: Clock,
              tone: "bg-amber-50 text-amber-600",
            },
            {
              label: "Failed Payments",
              value: formatCurrency(data.metrics.failedPaymentsAmount),
              icon: AlertTriangle,
              tone: "bg-red-50 text-red-600",
            },
            {
              label: "Total Refunds",
              value: formatCurrency(data.metrics.totalRefunds),
              icon: RotateCcw,
              tone: "bg-slate-100 text-slate-600",
            },
            {
              label: "Net Collections",
              value: formatCurrency(data.metrics.netCollections),
              icon: TrendingUp,
              tone: "bg-emerald-50 text-emerald-600",
            },
          ].map((kpi) => {
            const Icon = kpi.icon;
            return (
              <Card key={kpi.label}>
                <CardContent className="p-4">
                  <div className="flex items-start justify-between gap-2">
                    <p className="text-xs font-medium text-slate-500">
                      {kpi.label}
                    </p>
                    <div
                      className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-lg ${kpi.tone}`}
                    >
                      <Icon className="h-3.5 w-3.5" aria-hidden="true" />
                    </div>
                  </div>
                  <p className="mt-2 text-lg font-semibold text-slate-900 tabular-nums">
                    {kpi.value}
                  </p>
                </CardContent>
              </Card>
            );
          })}
        </div>
      )}

      {/* Charts */}
      <div className="grid grid-cols-1 gap-6 xl:grid-cols-12">
        <Card className="xl:col-span-7">
          <CardHeader>
            <div>
              <CardTitle>Monthly Collection Trend</CardTitle>
              <CardDescription>
                Incoming customer collections vs. refunds (illustrative mock data)
              </CardDescription>
            </div>
          </CardHeader>
          <CardContent>
            {isLoading || !data ? (
              <Skeleton className="h-[260px] w-full rounded-lg" />
            ) : (
              <div className="h-[260px] w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <AreaChart data={data.monthlyCollectionTrend}>
                    <defs>
                      <linearGradient id="colFill" x1="0" y1="0" x2="0" y2="1">
                        <stop offset="5%" stopColor="#2563eb" stopOpacity={0.18} />
                        <stop offset="95%" stopColor="#2563eb" stopOpacity={0} />
                      </linearGradient>
                    </defs>
                    <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#e2e8f0" />
                    <XAxis dataKey="month" tickLine={false} axisLine={false} tick={{ fill: "#64748b", fontSize: 12 }} />
                    <YAxis
                      tickLine={false}
                      axisLine={false}
                      width={56}
                      tick={{ fill: "#64748b", fontSize: 12 }}
                      tickFormatter={(v: number) => formatCurrency(v, { compact: true })}
                    />
                    <Tooltip
                      formatter={(val, name) => [
                        formatCurrency(Number(val ?? 0)),
                        name === "collected" ? "Collected" : "Refunded",
                      ]}
                    />
                    <Area type="monotone" dataKey="collected" stroke="#2563eb" strokeWidth={2} fill="url(#colFill)" />
                    <Area type="monotone" dataKey="refunded" stroke="#dc2626" strokeWidth={2} fill="none" />
                  </AreaChart>
                </ResponsiveContainer>
              </div>
            )}
          </CardContent>
        </Card>

        <Card className="xl:col-span-5">
          <CardHeader>
            <div>
              <CardTitle>Payment Method Distribution</CardTitle>
              <CardDescription>Net collections by payment method</CardDescription>
            </div>
          </CardHeader>
          <CardContent>
            {isLoading || !data ? (
              <Skeleton className="h-[260px] w-full rounded-lg" />
            ) : (
              <div className="h-[260px] w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={data.methodDistribution} layout="vertical" margin={{ left: 16 }}>
                    <CartesianGrid strokeDasharray="3 3" horizontal={false} stroke="#e2e8f0" />
                    <XAxis
                      type="number"
                      tickLine={false}
                      axisLine={false}
                      tickFormatter={(v: number) => formatCurrency(v, { compact: true })}
                      tick={{ fill: "#64748b", fontSize: 11 }}
                    />
                    <YAxis
                      type="category"
                      dataKey="method"
                      width={105}
                      tickLine={false}
                      axisLine={false}
                      tick={{ fill: "#475569", fontSize: 12 }}
                    />
                    <Tooltip
                      formatter={(val) => [formatCurrency(Number(val ?? 0)), "Net Collected"]}
                    />
                    <Bar dataKey="amount" fill="#2563eb" radius={[0, 4, 4, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            )}
          </CardContent>
        </Card>
      </div>

      {/* Recent Transactions & Top Customers */}
      <div className="grid grid-cols-1 gap-6 xl:grid-cols-12">
        <Card className="xl:col-span-7">
          <CardHeader>
            <div>
              <CardTitle>Recent Transactions</CardTitle>
              <CardDescription>Latest simulated incoming payments</CardDescription>
            </div>
            <Link
              href="/payments/transactions"
              className={buttonVariants({ variant: "outline", size: "sm" })}
            >
              View all
              <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
            </Link>
          </CardHeader>
          <CardContent className="px-0 pb-2">
            {isLoading || !data ? (
              <div className="space-y-2 px-6 pb-4">
                {Array.from({ length: 5 }).map((_, i) => (
                  <Skeleton key={i} className="h-10 w-full" />
                ))}
              </div>
            ) : (
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Transaction</TableHead>
                    <TableHead>Customer</TableHead>
                    <TableHead>Method</TableHead>
                    <TableHead>Status</TableHead>
                    <TableHead className="text-right">Net Amount</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {data.recentTransactions.map((tx) => (
                    <TableRow key={tx.id}>
                      <TableCell className="font-mono text-xs font-semibold">
                        <Link
                          href={`/payments/${tx.id}`}
                          className="text-blue-600 hover:underline"
                        >
                          {tx.id}
                        </Link>
                      </TableCell>
                      <TableCell className="font-medium text-slate-900">
                        {tx.customerName}
                      </TableCell>
                      <TableCell>
                        <PaymentMethodLabelBadge method={tx.paymentMethod} />
                      </TableCell>
                      <TableCell>
                        <PaymentStatusBadge status={tx.paymentStatus} />
                      </TableCell>
                      <TableCell className="text-right font-semibold tabular-nums">
                        {formatCurrency(tx.netAmount, { currency: tx.currency })}
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            )}
          </CardContent>
        </Card>

        <Card className="xl:col-span-5">
          <CardHeader>
            <div>
              <CardTitle>Top Customers by Payments</CardTitle>
              <CardDescription>Cumulative mock collections</CardDescription>
            </div>
          </CardHeader>
          <CardContent>
            {isLoading || !data ? (
              <div className="space-y-3">
                {Array.from({ length: 5 }).map((_, i) => (
                  <Skeleton key={i} className="h-11 w-full" />
                ))}
              </div>
            ) : (
              <ul className="divide-y divide-slate-100">
                {data.topCustomersByPayments.map((c) => (
                  <li
                    key={c.customerId}
                    className="flex items-center justify-between gap-3 py-3 first:pt-0 last:pb-0"
                  >
                    <div>
                      <p className="text-sm font-medium text-slate-900">
                        {c.customerName}
                      </p>
                      <p className="text-xs text-slate-500">
                        {c.transactionsCount} transactions
                      </p>
                    </div>
                    <p className="text-sm font-semibold text-slate-900 tabular-nums">
                      {formatCurrency(c.totalPaid)}
                    </p>
                  </li>
                ))}
              </ul>
            )}
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
