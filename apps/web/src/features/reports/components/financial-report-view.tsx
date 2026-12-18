"use client";

import { ArrowUpRight } from "lucide-react";
import { Badge } from "@/components/ui/badge";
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
import { formatCurrency, formatDelta } from "@/lib/utils";
import { useExecutiveAnalytics, useFinancialReport } from "../hooks/use-reports";
import { ReportExportBar } from "./report-export-bar";
import { ReportSubnav } from "./report-subnav";

export function FinancialReportView({
  mode = "financial",
}: {
  mode?: "financial" | "revenue";
}) {
  const { data, isLoading } = useFinancialReport({});
  const { data: exec } = useExecutiveAnalytics({});

  const title =
    mode === "revenue" ? "Revenue Analytics Report" : "Financial Summary Report";

  const exportRows = data
    ? [
        ["Revenue Summary (Invoiced)", data.revenueSummary],
        ["Collections Summary (Gross)", data.collectionsSummary],
        ["Refund Summary", data.refundSummary],
        ["Net Collections", data.netCollections],
        ["Outstanding Balance", data.outstandingBalance],
        ["Commission Expense", data.commissionExpense],
        ["Partner Payout Summary", data.partnerPayoutSummary],
      ]
    : [];

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <div className="flex items-center gap-2.5">
            <h1 className="text-2xl font-semibold tracking-tight text-slate-900">
              {title}
            </h1>
            <Badge variant="outline">Illustrative Mock Data</Badge>
          </div>
          <p className="mt-1 text-sm text-slate-500">
            Non-statutory operational summary separating invoiced revenue, cash collections, refunds, and partner payouts.
          </p>
        </div>

        <ReportExportBar
          title={title}
          filename={`finflow-${mode}-report`}
          headers={["Metric", "Amount (USD)"]}
          rows={exportRows}
        />
      </div>

      <ReportSubnav />

      {isLoading || !data ? (
        <Skeleton className="h-96 w-full rounded-xl" />
      ) : (
        <>
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
            {[
              { label: "Revenue Summary", value: data.revenueSummary },
              { label: "Collections Summary", value: data.collectionsSummary },
              { label: "Net Collections", value: data.netCollections },
              { label: "Outstanding Balance", value: data.outstandingBalance },
              { label: "Refund Summary", value: data.refundSummary },
              { label: "Commission Expense", value: data.commissionExpense },
              { label: "Partner Payouts", value: data.partnerPayoutSummary },
            ].map((item) => (
              <Card key={item.label}>
                <CardContent className="p-4">
                  <p className="text-xs font-medium text-slate-500">
                    {item.label}
                  </p>
                  <p className="mt-2 text-xl font-semibold text-slate-900 tabular-nums">
                    {formatCurrency(item.value)}
                  </p>
                </CardContent>
              </Card>
            ))}
          </div>

          <div className="grid grid-cols-1 gap-6 md:grid-cols-2">
            <Card>
              <CardHeader>
                <CardTitle>Month-over-Month Comparison</CardTitle>
                <CardDescription>
                  {data.momComparison.currentMonthLabel} vs.{" "}
                  {data.momComparison.previousMonthLabel}
                </CardDescription>
              </CardHeader>
              <CardContent className="flex items-center justify-between">
                <div>
                  <p className="text-2xl font-semibold tabular-nums">
                    {formatCurrency(data.momComparison.currentRevenue)}
                  </p>
                  <p className="text-xs text-slate-500">
                    Previous: {formatCurrency(data.momComparison.previousRevenue)}
                  </p>
                </div>
                <Badge variant="success" className="tabular-nums">
                  <ArrowUpRight className="h-3 w-3" aria-hidden="true" />
                  {formatDelta(data.momComparison.changePercent)}
                </Badge>
              </CardContent>
            </Card>

            <Card>
              <CardHeader>
                <CardTitle>Year-over-Year Comparison</CardTitle>
                <CardDescription>
                  {data.yoyComparison.currentYearLabel} vs.{" "}
                  {data.yoyComparison.previousYearLabel}
                </CardDescription>
              </CardHeader>
              <CardContent className="flex items-center justify-between">
                <div>
                  <p className="text-2xl font-semibold tabular-nums">
                    {formatCurrency(data.yoyComparison.currentRevenue)}
                  </p>
                  <p className="text-xs text-slate-500">
                    Previous: {formatCurrency(data.yoyComparison.previousRevenue)}
                  </p>
                </div>
                <Badge variant="success" className="tabular-nums">
                  <ArrowUpRight className="h-3 w-3" aria-hidden="true" />
                  {formatDelta(data.yoyComparison.changePercent)}
                </Badge>
              </CardContent>
            </Card>
          </div>

          {mode === "revenue" && exec ? (
            <Card>
              <CardHeader>
                <CardTitle>Revenue by Partner Type</CardTitle>
              </CardHeader>
              <CardContent className="px-0 pb-2">
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>Partner Type</TableHead>
                      <TableHead className="text-right">Revenue</TableHead>
                      <TableHead className="text-right">Share</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {exec.revenueByPartnerType.map((row) => (
                      <TableRow key={row.partnerType}>
                        <TableCell className="font-medium capitalize">
                          {row.partnerType}
                        </TableCell>
                        <TableCell className="text-right tabular-nums">
                          {formatCurrency(row.revenue)}
                        </TableCell>
                        <TableCell className="text-right tabular-nums">
                          {row.sharePercent}%
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              </CardContent>
            </Card>
          ) : null}

          <Card>
            <CardHeader>
              <CardTitle>KPI Definitions &amp; Accounting Boundaries</CardTitle>
            </CardHeader>
            <CardContent className="divide-y divide-slate-100 text-sm">
              {data.kpiDefinitions.map((def) => (
                <div key={def.name} className="py-2.5 first:pt-0 last:pb-0">
                  <p className="font-semibold text-slate-900">{def.name}</p>
                  <p className="text-xs text-slate-600">{def.definition}</p>
                </div>
              ))}
            </CardContent>
          </Card>
        </>
      )}
    </div>
  );
}
