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
  ArrowRight,
  ArrowUpRight,
  CheckCircle2,
  Clock,
  DollarSign,
  Plus,
  Wallet,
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
import { formatCurrency, formatDate, formatDelta } from "@/lib/utils";
import { useCommissionDashboard } from "../hooks/use-commissions";
import { CalculationStatusBadge, PartnerTierBadge } from "./commission-badges";
import { CommissionSubnav } from "./commission-subnav";
import type { CommissionDateRange } from "../types/commission.types";

export function CommissionDashboardView() {
  const [dateRange, setDateRange] = useState<CommissionDateRange>("30d");
  const { data, isLoading, isError, refetch } =
    useCommissionDashboard(dateRange);

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <div className="flex items-center gap-2.5">
            <h1 className="text-2xl font-semibold tracking-tight text-slate-900">
              Commissions
            </h1>
            <Badge variant="outline">Mock Analytics</Badge>
          </div>
          <p className="mt-1 text-sm text-slate-500">
            Configure partner commission rules, audit calculations, and track accruals.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <Select
            aria-label="Commission dashboard date range"
            value={dateRange}
            onChange={(e) => setDateRange(e.target.value as CommissionDateRange)}
          >
            <option value="30d">Last 30 Days</option>
            <option value="90d">Last 90 Days</option>
            <option value="ytd">Year to Date</option>
            <option value="12m">Last 12 Months</option>
          </Select>

          <Link
            href="/commissions/rules/new"
            className={buttonVariants({ variant: "primary" })}
          >
            <Plus className="h-4 w-4" aria-hidden="true" />
            New Rule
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
                Unable to load commission dashboard metrics.
              </p>
            </div>
            <Button variant="outline" size="sm" onClick={() => void refetch()}>
              Retry
            </Button>
          </CardContent>
        </Card>
      ) : null}

      {/* KPI Cards */}
      {isLoading || !data ? (
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
          {Array.from({ length: 4 }).map((_, i) => (
            <Skeleton key={i} className="h-32 w-full rounded-xl" />
          ))}
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
          {[
            {
              label: "Total Commission",
              value: formatCurrency(data.metrics.totalCommission),
              extra: (
                <Badge variant="success" className="tabular-nums">
                  <ArrowUpRight className="h-3 w-3" aria-hidden="true" />
                  {formatDelta(data.metrics.growthPercent)} growth
                </Badge>
              ),
              icon: DollarSign,
            },
            {
              label: "Pending Commission",
              value: formatCurrency(data.metrics.pendingCommission),
              extra: <span className="text-xs text-slate-500">Awaiting approval</span>,
              icon: Clock,
            },
            {
              label: "Approved Commission",
              value: formatCurrency(data.metrics.approvedCommission),
              extra: <span className="text-xs text-slate-500">Eligible for payout batch</span>,
              icon: CheckCircle2,
            },
            {
              label: "Paid Commission",
              value: formatCurrency(data.metrics.paidCommission),
              extra: <span className="text-xs text-slate-500">Illustrative settled total</span>,
              icon: Wallet,
            },
          ].map((kpi) => {
            const Icon = kpi.icon;
            return (
              <Card key={kpi.label}>
                <CardContent className="p-5">
                  <div className="flex items-start justify-between">
                    <p className="text-sm font-medium text-slate-500">{kpi.label}</p>
                    <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-blue-50 text-blue-600">
                      <Icon className="h-4 w-4" aria-hidden="true" />
                    </div>
                  </div>
                  <p className="mt-2 text-2xl font-semibold text-slate-900 tabular-nums">
                    {kpi.value}
                  </p>
                  <div className="mt-2.5">{kpi.extra}</div>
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
              <CardTitle>Monthly Commission Trend</CardTitle>
              <CardDescription>
                Total calculated vs. approved commissions (illustrative mock data)
              </CardDescription>
            </div>
          </CardHeader>
          <CardContent>
            {isLoading || !data ? (
              <Skeleton className="h-[260px] w-full rounded-lg" />
            ) : (
              <div className="h-[260px] w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <AreaChart data={data.monthlyTrend}>
                    <defs>
                      <linearGradient id="commTotal" x1="0" y1="0" x2="0" y2="1">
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
                        name === "commission" ? "Calculated" : "Approved",
                      ]}
                    />
                    <Area type="monotone" dataKey="commission" stroke="#2563eb" strokeWidth={2} fill="url(#commTotal)" />
                    <Area type="monotone" dataKey="approved" stroke="#10b981" strokeWidth={2} fill="none" />
                  </AreaChart>
                </ResponsiveContainer>
              </div>
            )}
          </CardContent>
        </Card>

        <Card className="xl:col-span-5">
          <CardHeader>
            <div>
              <CardTitle>Commission by Partner Type</CardTitle>
              <CardDescription>
                Distribution across partner tiers
              </CardDescription>
            </div>
          </CardHeader>
          <CardContent>
            {isLoading || !data ? (
              <Skeleton className="h-[260px] w-full rounded-lg" />
            ) : (
              <div className="h-[260px] w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={data.breakdownByPartnerType}>
                    <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#e2e8f0" />
                    <XAxis dataKey="partnerType" tickLine={false} axisLine={false} tick={{ fill: "#64748b", fontSize: 12 }} />
                    <YAxis
                      tickLine={false}
                      axisLine={false}
                      width={56}
                      tick={{ fill: "#64748b", fontSize: 12 }}
                      tickFormatter={(v: number) => formatCurrency(v, { compact: true })}
                    />
                    <Tooltip
                      formatter={(val) => [formatCurrency(Number(val ?? 0)), "Commission"]}
                    />
                    <Bar dataKey="commission" fill="#2563eb" radius={[4, 4, 0, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            )}
          </CardContent>
        </Card>
      </div>

      {/* Recent Calculations & Top Earning Partners */}
      <div className="grid grid-cols-1 gap-6 xl:grid-cols-12">
        <Card className="xl:col-span-7">
          <CardHeader>
            <div>
              <CardTitle>Recent Commission Calculations</CardTitle>
              <CardDescription>Latest transaction-level accruals</CardDescription>
            </div>
            <Link
              href="/commissions/calculations"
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
                    <TableHead>Calculation</TableHead>
                    <TableHead>Partner</TableHead>
                    <TableHead>Status</TableHead>
                    <TableHead className="hidden md:table-cell">Date</TableHead>
                    <TableHead className="text-right">Commission</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {data.recentCalculations.map((calc) => (
                    <TableRow key={calc.id}>
                      <TableCell>
                        <Link
                          href={`/commissions/calculations/${calc.id}`}
                          className="font-mono text-xs font-semibold text-blue-600 hover:underline"
                        >
                          {calc.id}
                        </Link>
                        <p className="text-xs text-slate-500">{calc.transactionId}</p>
                      </TableCell>
                      <TableCell className="font-medium text-slate-900">
                        {calc.partnerName}
                      </TableCell>
                      <TableCell>
                        <CalculationStatusBadge status={calc.status} />
                      </TableCell>
                      <TableCell className="hidden text-slate-500 md:table-cell">
                        {formatDate(calc.calculationDate)}
                      </TableCell>
                      <TableCell className="text-right font-semibold tabular-nums">
                        {formatCurrency(calc.calculatedCommission)}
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
              <CardTitle>Top Earning Partners</CardTitle>
              <CardDescription>Ranked by mock accrued commission</CardDescription>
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
                {data.topEarningPartners.map((p) => (
                  <li
                    key={p.partnerId}
                    className="flex items-center justify-between gap-3 py-3 first:pt-0 last:pb-0"
                  >
                    <div className="min-w-0">
                      <p className="truncate text-sm font-medium text-slate-900">
                        {p.partnerName}
                      </p>
                      <div className="mt-1 flex items-center gap-2">
                        <PartnerTierBadge tier={p.partnerType} />
                        <span className="text-xs text-slate-500">
                          {p.calculationsCount} calculations
                        </span>
                      </div>
                    </div>
                    <p className="text-sm font-semibold text-slate-900 tabular-nums">
                      {formatCurrency(p.totalCommission)}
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
