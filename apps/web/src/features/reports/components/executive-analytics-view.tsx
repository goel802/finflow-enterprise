"use client";

import { usePathname, useRouter, useSearchParams } from "next/navigation";
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import {
  AlertCircle,
  CheckCircle2,
  Clock,
  DollarSign,
  Percent,
  TrendingUp,
  Wallet,
} from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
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
import { formatCurrency } from "@/lib/utils";
import { useExecutiveAnalytics } from "../hooks/use-reports";
import { ReportExportBar } from "./report-export-bar";
import { ReportSubnav } from "./report-subnav";
import type { ReportDateRange } from "../types/report.types";

const CHART_COLORS = ["#2563eb", "#10b981", "#f59e0b", "#64748b", "#dc2626"];

export function ExecutiveAnalyticsView() {
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();

  const dateRange =
    (searchParams.get("range") as ReportDateRange | null) ?? "30d";
  const financialYear = searchParams.get("fy") ?? "2026";
  const month = searchParams.get("month") ?? "all";
  const partnerId = searchParams.get("partner") ?? "all";
  const customerId = searchParams.get("customer") ?? "all";
  const currency =
    (searchParams.get("currency") as "all" | "USD" | "EUR" | "GBP" | null) ??
    "all";
  const status = searchParams.get("status") ?? "all";

  function updateParam(key: string, value: string) {
    const next = new URLSearchParams(searchParams.toString());
    if (!value || value === "all") next.delete(key);
    else next.set(key, value);
    const qs = next.toString();
    router.replace(qs ? `${pathname}?${qs}` : pathname, { scroll: false });
  }

  const { data, isLoading, isError, refetch } = useExecutiveAnalytics({
    dateRange,
    financialYear,
    month,
    partnerId,
    customerId,
    currency,
    status,
  });

  const exportRows = (data?.topPartnersByRevenue ?? []).map((p) => [
    p.partnerId,
    p.partnerName,
    p.partnerType,
    p.revenue,
    p.commission,
  ]);

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <div className="flex items-center gap-2.5">
            <h1 className="text-2xl font-semibold tracking-tight text-slate-900">
              Reports &amp; Analytics
            </h1>
            <Badge variant="outline">Simulated Mock Analytics</Badge>
          </div>
          <p className="mt-1 text-sm text-slate-500">
            Cross-module executive intelligence aggregated from live session mock services.
          </p>
        </div>

        <ReportExportBar
          title="FinFlow Executive Analytics Summary"
          filename="finflow-executive-analytics"
          headers={["Partner ID", "Partner", "Tier", "Revenue", "Commission"]}
          rows={exportRows}
        />
      </div>

      <ReportSubnav />

      {/* Global Filters */}
      <Card className="print:hidden">
        <CardContent className="flex flex-wrap items-center gap-2.5 p-4">
          <Select
            aria-label="Date range"
            value={dateRange}
            onChange={(e) => updateParam("range", e.target.value)}
          >
            <option value="30d">Last 30 Days</option>
            <option value="90d">Last 90 Days</option>
            <option value="ytd">Year to Date</option>
            <option value="12m">Last 12 Months</option>
          </Select>

          <Select
            aria-label="Financial year"
            value={financialYear}
            onChange={(e) => updateParam("fy", e.target.value)}
          >
            <option value="2026">FY 2026</option>
            <option value="2025">FY 2025</option>
          </Select>

          <Select
            aria-label="Month"
            value={month}
            onChange={(e) => updateParam("month", e.target.value)}
          >
            <option value="all">All Months</option>
            <option value="12">December</option>
            <option value="11">November</option>
            <option value="10">October</option>
          </Select>

          <Select
            aria-label="Partner filter"
            value={partnerId}
            onChange={(e) => updateParam("partner", e.target.value)}
          >
            <option value="all">All Partners</option>
            <option value="PRT-2001">Vanguard Advisory Group</option>
            <option value="PRT-2002">Apex Channel Partners</option>
            <option value="PRT-2003">Summit FinTech Collective</option>
          </Select>

          <Select
            aria-label="Customer filter"
            value={customerId}
            onChange={(e) => updateParam("customer", e.target.value)}
          >
            <option value="all">All Customers</option>
            <option value="CUS-1001">Northstar Logistics Inc.</option>
            <option value="CUS-1002">Meridian Health Systems</option>
            <option value="CUS-1003">Kestrel Cloud Solutions</option>
          </Select>

          <Select
            aria-label="Currency filter"
            value={currency}
            onChange={(e) => updateParam("currency", e.target.value)}
          >
            <option value="all">All Currencies</option>
            <option value="USD">USD</option>
            <option value="EUR">EUR</option>
            <option value="GBP">GBP</option>
          </Select>

          <Select
            aria-label="Status filter"
            value={status}
            onChange={(e) => updateParam("status", e.target.value)}
          >
            <option value="all">All Statuses</option>
            <option value="paid">Paid</option>
            <option value="issued">Issued</option>
            <option value="overdue">Overdue</option>
          </Select>
        </CardContent>
      </Card>

      {isError ? (
        <Card className="border-red-200 bg-red-50/50">
          <CardContent className="flex items-center justify-between gap-4 p-5">
            <div className="flex items-center gap-2.5">
              <AlertCircle className="h-5 w-5 text-red-600" aria-hidden="true" />
              <p className="text-sm font-medium text-red-900">
                Unable to load analytics.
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
            { label: "Total Revenue", val: data.kpis.totalRevenue, icon: DollarSign },
            { label: "Total Collections", val: data.kpis.totalCollections, icon: CheckCircle2 },
            { label: "Outstanding Balance", val: data.kpis.outstandingBalance, icon: Clock },
            { label: "Total Commissions", val: data.kpis.totalCommissions, icon: Percent },
            { label: "Total Payouts", val: data.kpis.totalPayouts, icon: Wallet },
            { label: "Net Collections", val: data.kpis.netCollections, icon: TrendingUp },
          ].map((k) => {
            const Icon = k.icon;
            return (
              <Card key={k.label}>
                <CardContent className="p-4">
                  <div className="flex items-start justify-between">
                    <p className="text-xs font-medium text-slate-500">{k.label}</p>
                    <Icon className="h-4 w-4 text-blue-600" aria-hidden="true" />
                  </div>
                  <p className="mt-2 text-lg font-semibold text-slate-900 tabular-nums">
                    {formatCurrency(k.val)}
                  </p>
                </CardContent>
              </Card>
            );
          })}
        </div>
      )}

      {/* Charts Row 1 */}
      {isLoading || !data ? (
        <div className="grid grid-cols-1 gap-6 xl:grid-cols-2">
          <Skeleton className="h-72 w-full rounded-xl" />
          <Skeleton className="h-72 w-full rounded-xl" />
        </div>
      ) : (
        <>
          <div className="grid grid-cols-1 gap-6 xl:grid-cols-2">
            <Card>
              <CardHeader>
                <div>
                  <CardTitle>Revenue vs. Collections Trend</CardTitle>
                  <CardDescription>
                    Invoiced revenue compared with confirmed customer cash collections
                  </CardDescription>
                </div>
              </CardHeader>
              <CardContent className="h-[260px]">
                <ResponsiveContainer width="100%" height="100%">
                  <AreaChart data={data.revenueTrend}>
                    <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#e2e8f0" />
                    <XAxis dataKey="month" tickLine={false} axisLine={false} tick={{ fontSize: 12, fill: "#64748b" }} />
                    <YAxis tickLine={false} axisLine={false} width={56} tick={{ fontSize: 12, fill: "#64748b" }} tickFormatter={(v: number) => formatCurrency(v, { compact: true })} />
                    <Tooltip formatter={(v) => formatCurrency(Number(v ?? 0))} />
                    <Area type="monotone" dataKey="revenue" stroke="#2563eb" fill="#2563eb" fillOpacity={0.12} strokeWidth={2} />
                    <Area type="monotone" dataKey="collections" stroke="#10b981" fill="none" strokeWidth={2} />
                  </AreaChart>
                </ResponsiveContainer>
              </CardContent>
            </Card>

            <Card>
              <CardHeader>
                <div>
                  <CardTitle>Collection vs. Outstanding</CardTitle>
                  <CardDescription>Monthly collected amounts vs. open receivables</CardDescription>
                </div>
              </CardHeader>
              <CardContent className="h-[260px]">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={data.collectionVsOutstanding}>
                    <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#e2e8f0" />
                    <XAxis dataKey="month" tickLine={false} axisLine={false} tick={{ fontSize: 12, fill: "#64748b" }} />
                    <YAxis tickLine={false} axisLine={false} width={56} tick={{ fontSize: 12, fill: "#64748b" }} tickFormatter={(v: number) => formatCurrency(v, { compact: true })} />
                    <Tooltip formatter={(v) => formatCurrency(Number(v ?? 0))} />
                    <Bar dataKey="collected" fill="#2563eb" radius={[4, 4, 0, 0]} />
                    <Bar dataKey="outstanding" fill="#f59e0b" radius={[4, 4, 0, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              </CardContent>
            </Card>
          </div>

          {/* Charts Row 2 */}
          <div className="grid grid-cols-1 gap-6 xl:grid-cols-3">
            <Card>
              <CardHeader>
                <CardTitle>Invoice Status Distribution</CardTitle>
              </CardHeader>
              <CardContent className="h-[240px]">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={data.invoiceStatusDistribution}>
                    <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#e2e8f0" />
                    <XAxis dataKey="status" tickLine={false} axisLine={false} tick={{ fontSize: 11, fill: "#64748b" }} />
                    <YAxis tickLine={false} axisLine={false} width={44} tick={{ fontSize: 11, fill: "#64748b" }} />
                    <Tooltip formatter={(v) => formatCurrency(Number(v ?? 0))} />
                    <Bar dataKey="amount" fill="#2563eb" radius={[4, 4, 0, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              </CardContent>
            </Card>

            <Card>
              <CardHeader>
                <CardTitle>Payment Method Distribution</CardTitle>
              </CardHeader>
              <CardContent className="h-[240px]">
                <ResponsiveContainer width="100%" height="100%">
                  <PieChart>
                    <Pie
                      data={data.paymentMethodDistribution}
                      dataKey="amount"
                      nameKey="method"
                      innerRadius={45}
                      outerRadius={75}
                    >
                      {data.paymentMethodDistribution.map((_, idx) => (
                        <Cell key={idx} fill={CHART_COLORS[idx % CHART_COLORS.length]} />
                      ))}
                    </Pie>
                    <Tooltip formatter={(v) => formatCurrency(Number(v ?? 0))} />
                  </PieChart>
                </ResponsiveContainer>
              </CardContent>
            </Card>

            <Card>
              <CardHeader>
                <CardTitle>Commission vs. Payout</CardTitle>
              </CardHeader>
              <CardContent className="h-[240px]">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={data.commissionVsPayout}>
                    <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#e2e8f0" />
                    <XAxis dataKey="month" tickLine={false} axisLine={false} tick={{ fontSize: 11, fill: "#64748b" }} />
                    <YAxis tickLine={false} axisLine={false} width={48} tick={{ fontSize: 11, fill: "#64748b" }} tickFormatter={(v: number) => formatCurrency(v, { compact: true })} />
                    <Tooltip formatter={(v) => formatCurrency(Number(v ?? 0))} />
                    <Bar dataKey="commissions" fill="#10b981" radius={[4, 4, 0, 0]} />
                    <Bar dataKey="payouts" fill="#2563eb" radius={[4, 4, 0, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              </CardContent>
            </Card>
          </div>

          {/* Tables Row: Top 10 Partners & Top 10 Customers + Revenue by Partner Type */}
          <div className="grid grid-cols-1 gap-6 xl:grid-cols-2">
            <Card>
              <CardHeader>
                <CardTitle>Top 10 Partners by Revenue</CardTitle>
              </CardHeader>
              <CardContent className="px-0 pb-2">
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>Partner</TableHead>
                      <TableHead>Tier</TableHead>
                      <TableHead className="text-right">Revenue</TableHead>
                      <TableHead className="text-right">Commission</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {data.topPartnersByRevenue.map((p) => (
                      <TableRow key={p.partnerId}>
                        <TableCell className="font-medium text-slate-900">
                          {p.partnerName}
                        </TableCell>
                        <TableCell className="capitalize">{p.partnerType}</TableCell>
                        <TableCell className="text-right tabular-nums">
                          {formatCurrency(p.revenue)}
                        </TableCell>
                        <TableCell className="text-right font-semibold tabular-nums">
                          {formatCurrency(p.commission)}
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              </CardContent>
            </Card>

            <Card>
              <CardHeader>
                <CardTitle>Top 10 Customers by Collections</CardTitle>
              </CardHeader>
              <CardContent className="px-0 pb-2">
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>Customer</TableHead>
                      <TableHead className="text-right">Collected</TableHead>
                      <TableHead className="text-right">Outstanding</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {data.topCustomersByCollections.map((c) => (
                      <TableRow key={c.customerId}>
                        <TableCell className="font-medium text-slate-900">
                          {c.customerName}
                        </TableCell>
                        <TableCell className="text-right font-semibold text-emerald-600 tabular-nums">
                          {formatCurrency(c.collected)}
                        </TableCell>
                        <TableCell className="text-right tabular-nums">
                          {formatCurrency(c.outstanding)}
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              </CardContent>
            </Card>
          </div>
        </>
      )}
    </div>
  );
}
