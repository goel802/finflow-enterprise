"use client";

import { useState } from "react";
import Link from "next/link";
import {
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
  RefreshCw,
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
import { formatCurrency, formatDate } from "@/lib/utils";
import { usePayoutDashboard } from "../hooks/use-payouts";
import { PayoutStatusBadge } from "./payout-badges";
import { PayoutSubnav } from "./payout-subnav";
import type { PayoutDateRange } from "../types/payout.types";

export function PayoutDashboardView() {
  const [dateRange, setDateRange] = useState<PayoutDateRange>("30d");
  const { data, isLoading, isError, refetch } = usePayoutDashboard(dateRange);

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <div className="flex items-center gap-2.5">
            <h1 className="text-2xl font-semibold tracking-tight text-slate-900">
              Payouts
            </h1>
            <Badge variant="outline">Simulated Mock Treasury</Badge>
          </div>
          <p className="mt-1 text-sm text-slate-500">
            Orchestrate partner payout batches, approvals, simulated disbursements, and reconciliation.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <Select
            aria-label="Payout dashboard date range"
            value={dateRange}
            onChange={(e) => setDateRange(e.target.value as PayoutDateRange)}
          >
            <option value="30d">Last 30 Days</option>
            <option value="90d">Last 90 Days</option>
            <option value="ytd">Year to Date</option>
            <option value="12m">Last 12 Months</option>
          </Select>

          <Link
            href="/payouts/batches/new"
            className={buttonVariants({ variant: "primary" })}
          >
            <Plus className="h-4 w-4" aria-hidden="true" />
            Create Batch
          </Link>
        </div>
      </div>

      <PayoutSubnav />

      {isError ? (
        <Card className="border-red-200 bg-red-50/50">
          <CardContent className="flex items-center justify-between gap-4 p-5">
            <div className="flex items-center gap-3">
              <AlertCircle className="h-5 w-5 text-red-600" aria-hidden="true" />
              <p className="text-sm font-medium text-red-900">
                Unable to load payout dashboard metrics.
              </p>
            </div>
            <Button variant="outline" size="sm" onClick={() => void refetch()}>
              Retry
            </Button>
          </CardContent>
        </Card>
      ) : null}

      {/* 5 KPI Cards */}
      {isLoading || !data ? (
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-5">
          {Array.from({ length: 5 }).map((_, i) => (
            <Skeleton key={i} className="h-32 w-full rounded-xl" />
          ))}
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-5">
          {[
            {
              label: "Total Payout Amount",
              value: formatCurrency(data.metrics.totalPayoutAmount),
              icon: DollarSign,
              tone: "bg-blue-50 text-blue-600",
            },
            {
              label: "Total Paid Amount",
              value: formatCurrency(data.metrics.totalPaidAmount),
              icon: CheckCircle2,
              tone: "bg-emerald-50 text-emerald-600",
            },
            {
              label: "Pending Approval",
              value: formatCurrency(data.metrics.pendingApprovalAmount),
              icon: Clock,
              tone: "bg-amber-50 text-amber-600",
            },
            {
              label: "Processing Amount",
              value: formatCurrency(data.metrics.processingAmount),
              icon: RefreshCw,
              tone: "bg-blue-50 text-blue-600",
            },
            {
              label: "Failed Payout Amount",
              value: formatCurrency(data.metrics.failedPayoutAmount),
              icon: AlertTriangle,
              tone: "bg-red-50 text-red-600",
            },
          ].map((kpi) => {
            const Icon = kpi.icon;
            return (
              <Card key={kpi.label}>
                <CardContent className="p-5">
                  <div className="flex items-start justify-between gap-2">
                    <p className="text-xs font-medium text-slate-500">
                      {kpi.label}
                    </p>
                    <div
                      className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-lg ${kpi.tone}`}
                    >
                      <Icon className="h-4 w-4" aria-hidden="true" />
                    </div>
                  </div>
                  <p className="mt-2.5 text-xl font-semibold text-slate-900 tabular-nums">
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
              <CardTitle>Monthly Payout Trend</CardTitle>
              <CardDescription>
                Simulated paid, pending, and failed payouts by month
              </CardDescription>
            </div>
          </CardHeader>
          <CardContent>
            {isLoading || !data ? (
              <Skeleton className="h-[260px] w-full rounded-lg" />
            ) : (
              <div className="h-[260px] w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={data.monthlyTrend}>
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
                        String(name).charAt(0).toUpperCase() + String(name).slice(1),
                      ]}
                    />
                    <Bar dataKey="paid" stackId="p" fill="#2563eb" />
                    <Bar dataKey="pending" stackId="p" fill="#f59e0b" />
                    <Bar dataKey="failed" stackId="p" fill="#dc2626" radius={[4, 4, 0, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            )}
          </CardContent>
        </Card>

        <Card className="xl:col-span-5">
          <CardHeader>
            <div>
              <CardTitle>Payout Status Distribution</CardTitle>
              <CardDescription>
                Breakdown across current mock payout records
              </CardDescription>
            </div>
          </CardHeader>
          <CardContent>
            {isLoading || !data ? (
              <Skeleton className="h-[260px] w-full rounded-lg" />
            ) : (
              <div className="h-[260px] w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={data.statusDistribution} layout="vertical" margin={{ left: 16 }}>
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
                      dataKey="status"
                      width={110}
                      tickLine={false}
                      axisLine={false}
                      tick={{ fill: "#475569", fontSize: 12 }}
                    />
                    <Tooltip
                      formatter={(val) => [formatCurrency(Number(val ?? 0)), "Amount"]}
                    />
                    <Bar dataKey="amount" fill="#2563eb" radius={[0, 4, 4, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            )}
          </CardContent>
        </Card>
      </div>

      {/* Recent Payouts & Top Partners */}
      <div className="grid grid-cols-1 gap-6 xl:grid-cols-12">
        <Card className="xl:col-span-7">
          <CardHeader>
            <div>
              <CardTitle>Recent Payouts</CardTitle>
              <CardDescription>Latest simulated partner disbursements</CardDescription>
            </div>
            <Link
              href="/payouts/records"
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
                    <TableHead>Payout ID</TableHead>
                    <TableHead>Partner</TableHead>
                    <TableHead>Status</TableHead>
                    <TableHead className="hidden md:table-cell">Date</TableHead>
                    <TableHead className="text-right">Net Payout</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {data.recentPayouts.map((p) => (
                    <TableRow key={p.id}>
                      <TableCell className="font-mono text-xs font-semibold">
                        <Link
                          href={`/payouts/${p.id}`}
                          className="text-blue-600 hover:underline"
                        >
                          {p.id}
                        </Link>
                      </TableCell>
                      <TableCell className="font-medium text-slate-900">
                        {p.partnerName}
                      </TableCell>
                      <TableCell>
                        <PayoutStatusBadge status={p.status} />
                      </TableCell>
                      <TableCell className="hidden text-slate-500 md:table-cell">
                        {formatDate(p.payoutDate)}
                      </TableCell>
                      <TableCell className="text-right font-semibold tabular-nums">
                        {formatCurrency(p.netPayout)}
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
              <CardTitle>Top Partners by Payout</CardTitle>
              <CardDescription>Cumulative simulated net disbursements</CardDescription>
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
                {data.topPartnersByPayout.map((p) => (
                  <li
                    key={p.partnerId}
                    className="flex items-center justify-between gap-3 py-3 first:pt-0 last:pb-0"
                  >
                    <div>
                      <p className="text-sm font-medium text-slate-900">
                        {p.partnerName}
                      </p>
                      <p className="text-xs text-slate-500">
                        {p.payoutCount} payout records
                      </p>
                    </div>
                    <p className="text-sm font-semibold text-slate-900 tabular-nums">
                      {formatCurrency(p.totalNetPayout)}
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
