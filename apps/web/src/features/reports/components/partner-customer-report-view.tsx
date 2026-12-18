"use client";

import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { usePaymentDashboard } from "@/features/payments/hooks/use-payments";
import { formatCurrency } from "@/lib/utils";
import {
  useCustomerAnalyticsReport,
  usePartnerPerformanceReport,
} from "../hooks/use-reports";
import { ReportExportBar } from "./report-export-bar";
import { ReportSubnav } from "./report-subnav";

export function PartnerReportView() {
  const { data, isLoading } = usePartnerPerformanceReport();
  const rows = (data?.partners ?? []).map((p) => [
    p.id,
    p.name,
    p.partnerType,
    p.revenue,
    p.commissionEarned,
    p.payoutReceived,
    p.pendingCommission,
  ]);

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <div className="flex items-center gap-2.5">
            <h1 className="text-2xl font-semibold tracking-tight text-slate-900">
              Partner Performance Report
            </h1>
            <Badge variant="outline">Mock Partner Analytics</Badge>
          </div>
          <p className="mt-1 text-sm text-slate-500">
            Revenue, commission earned, payouts received, and pending balances by partner.
          </p>
        </div>

        <ReportExportBar
          title="Partner Performance Report"
          filename="finflow-partner-performance"
          headers={[
            "Partner ID",
            "Company",
            "Type",
            "Revenue",
            "Commission",
            "Payouts",
            "Pending",
          ]}
          rows={rows}
        />
      </div>

      <ReportSubnav />

      {isLoading || !data ? (
        <Skeleton className="h-96 w-full rounded-xl" />
      ) : (
        <>
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
            <Card>
              <CardContent className="p-4">
                <p className="text-xs text-slate-500">Total Partners</p>
                <p className="mt-1 text-2xl font-semibold tabular-nums">
                  {data.totalPartners}
                </p>
              </CardContent>
            </Card>
            <Card>
              <CardContent className="p-4">
                <p className="text-xs text-slate-500">Active Partners</p>
                <p className="mt-1 text-2xl font-semibold text-emerald-600 tabular-nums">
                  {data.activePartners}
                </p>
              </CardContent>
            </Card>
            <Card>
              <CardContent className="p-4">
                <p className="text-xs text-slate-500">New Partners (Dec 2026)</p>
                <p className="mt-1 text-2xl font-semibold text-blue-600 tabular-nums">
                  {data.newPartners}
                </p>
              </CardContent>
            </Card>
          </div>

          <Card>
            <CardHeader>
              <CardTitle>Partner Revenue &amp; Payout Breakdown</CardTitle>
            </CardHeader>
            <CardContent className="px-0 pb-2">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Partner</TableHead>
                    <TableHead>Type</TableHead>
                    <TableHead className="text-right">Revenue</TableHead>
                    <TableHead className="text-right">Commission</TableHead>
                    <TableHead className="text-right">Payouts</TableHead>
                    <TableHead className="text-right">Pending</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {data.partners.map((p) => (
                    <TableRow key={p.id}>
                      <TableCell className="font-medium text-slate-900">
                        {p.name}
                      </TableCell>
                      <TableCell className="capitalize">{p.partnerType}</TableCell>
                      <TableCell className="text-right tabular-nums">
                        {formatCurrency(p.revenue)}
                      </TableCell>
                      <TableCell className="text-right tabular-nums">
                        {formatCurrency(p.commissionEarned)}
                      </TableCell>
                      <TableCell className="text-right tabular-nums">
                        {formatCurrency(p.payoutReceived)}
                      </TableCell>
                      <TableCell className="text-right font-semibold tabular-nums">
                        {formatCurrency(p.pendingCommission)}
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </CardContent>
          </Card>
        </>
      )}
    </div>
  );
}

export function CustomerReportView() {
  const { data, isLoading } = useCustomerAnalyticsReport();
  const rows = (data?.customers ?? []).map((c) => [
    c.id,
    c.name,
    c.type,
    c.invoicedRevenue,
    c.collectedAmount,
    c.outstandingBalance,
  ]);

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <div className="flex items-center gap-2.5">
            <h1 className="text-2xl font-semibold tracking-tight text-slate-900">
              Customer Analytics Report
            </h1>
            <Badge variant="outline">Mock Customer Cohort</Badge>
          </div>
          <p className="mt-1 text-sm text-slate-500">
            Customer activity, invoiced revenue, collections, and outstanding balances.
          </p>
        </div>

        <ReportExportBar
          title="Customer Analytics Report"
          filename="finflow-customer-analytics"
          headers={[
            "Customer ID",
            "Company",
            "Type",
            "Invoiced",
            "Collected",
            "Outstanding",
          ]}
          rows={rows}
        />
      </div>

      <ReportSubnav />

      {isLoading || !data ? (
        <Skeleton className="h-96 w-full rounded-xl" />
      ) : (
        <>
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-4">
            <Card>
              <CardContent className="p-4">
                <p className="text-xs text-slate-500">Total Customers</p>
                <p className="mt-1 text-2xl font-semibold tabular-nums">
                  {data.totalCustomers}
                </p>
              </CardContent>
            </Card>
            <Card>
              <CardContent className="p-4">
                <p className="text-xs text-slate-500">Active Customers</p>
                <p className="mt-1 text-2xl font-semibold text-emerald-600 tabular-nums">
                  {data.activeCustomers}
                </p>
              </CardContent>
            </Card>
            <Card>
              <CardContent className="p-4">
                <p className="text-xs text-slate-500">New This Month</p>
                <p className="mt-1 text-2xl font-semibold text-blue-600 tabular-nums">
                  {data.newCustomers}
                </p>
              </CardContent>
            </Card>
            <Card>
              <CardContent className="p-4">
                <p className="text-xs text-slate-500">Repeat Customer Rate</p>
                <p className="mt-1 text-2xl font-semibold tabular-nums">
                  {data.repeatCustomerRatePercent}%
                </p>
              </CardContent>
            </Card>
          </div>

          <Card>
            <CardHeader>
              <CardTitle>Customer Billing &amp; Collection Behavior</CardTitle>
            </CardHeader>
            <CardContent className="px-0 pb-2">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Customer</TableHead>
                    <TableHead>Type</TableHead>
                    <TableHead className="text-right">Invoiced</TableHead>
                    <TableHead className="text-right">Collected</TableHead>
                    <TableHead className="text-right">Outstanding</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {data.customers.map((c) => (
                    <TableRow key={c.id}>
                      <TableCell className="font-medium text-slate-900">
                        {c.name}
                      </TableCell>
                      <TableCell className="capitalize">
                        {c.type.replace(/_/g, " ")}
                      </TableCell>
                      <TableCell className="text-right tabular-nums">
                        {formatCurrency(c.invoicedRevenue)}
                      </TableCell>
                      <TableCell className="text-right text-emerald-600 tabular-nums">
                        {formatCurrency(c.collectedAmount)}
                      </TableCell>
                      <TableCell className="text-right font-semibold tabular-nums">
                        {formatCurrency(c.outstandingBalance)}
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </CardContent>
          </Card>
        </>
      )}
    </div>
  );
}

export function PaymentReportView() {
  const { data, isLoading } = usePaymentDashboard("30d");
  const rows = (data?.methodDistribution ?? []).map((m) => [
    m.method,
    m.count,
    m.amount,
  ]);

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <div className="flex items-center gap-2.5">
            <h1 className="text-2xl font-semibold tracking-tight text-slate-900">
              Payment Collections Report
            </h1>
            <Badge variant="outline">Mock Collections</Badge>
          </div>
          <p className="mt-1 text-sm text-slate-500">
            Incoming customer payment performance, refunds, and channel distribution.
          </p>
        </div>

        <ReportExportBar
          title="Payment Collections Report"
          filename="finflow-payment-report"
          headers={["Payment Method", "Count", "Net Amount"]}
          rows={rows}
        />
      </div>

      <ReportSubnav />

      {isLoading || !data ? (
        <Skeleton className="h-96 w-full rounded-xl" />
      ) : (
        <>
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-5">
            {[
              { label: "Successful Count", value: String(data.metrics.successfulPaymentsCount) },
              { label: "Pending Amount", value: formatCurrency(data.metrics.pendingPaymentsAmount) },
              { label: "Failed Amount", value: formatCurrency(data.metrics.failedPaymentsAmount) },
              { label: "Total Refunds", value: formatCurrency(data.metrics.totalRefunds) },
              { label: "Net Collections", value: formatCurrency(data.metrics.netCollections) },
            ].map((k) => (
              <Card key={k.label}>
                <CardContent className="p-4">
                  <p className="text-xs text-slate-500">{k.label}</p>
                  <p className="mt-1.5 text-lg font-semibold tabular-nums">
                    {k.value}
                  </p>
                </CardContent>
              </Card>
            ))}
          </div>

          <Card>
            <CardHeader>
              <CardTitle>Collections by Payment Method</CardTitle>
            </CardHeader>
            <CardContent className="px-0 pb-2">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Method</TableHead>
                    <TableHead className="text-right">Transactions</TableHead>
                    <TableHead className="text-right">Net Collected</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {data.methodDistribution.map((m) => (
                    <TableRow key={m.method}>
                      <TableCell className="font-medium">{m.method}</TableCell>
                      <TableCell className="text-right tabular-nums">
                        {m.count}
                      </TableCell>
                      <TableCell className="text-right font-semibold tabular-nums">
                        {formatCurrency(m.amount)}
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </CardContent>
          </Card>
        </>
      )}
    </div>
  );
}
