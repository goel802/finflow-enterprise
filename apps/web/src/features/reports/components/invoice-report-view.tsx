"use client";

import {
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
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
import { formatCurrency } from "@/lib/utils";
import { useInvoiceReport } from "../hooks/use-reports";
import { ReportExportBar } from "./report-export-bar";
import { ReportSubnav } from "./report-subnav";

export function InvoiceReportView() {
  const { data, isLoading } = useInvoiceReport({});

  const exportRows = (data?.agingBuckets ?? []).map((b) => [
    b.bucket,
    b.count,
    b.amount,
  ]);

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <div className="flex items-center gap-2.5">
            <h1 className="text-2xl font-semibold tracking-tight text-slate-900">
              Invoice &amp; Aging Report
            </h1>
            <Badge variant="outline">Mock Receivables</Badge>
          </div>
          <p className="mt-1 text-sm text-slate-500">
            Aging analysis derived from due dates and unpaid balances (paid invoices excluded).
          </p>
        </div>

        <ReportExportBar
          title="Invoice Aging Report"
          filename="finflow-invoice-aging-report"
          headers={["Aging Bucket", "Invoice Count", "Outstanding Amount"]}
          rows={exportRows}
        />
      </div>

      <ReportSubnav />

      {isLoading || !data ? (
        <Skeleton className="h-96 w-full rounded-xl" />
      ) : (
        <>
          <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-7">
            {[
              { label: "Total Invoices", value: String(data.totalInvoices) },
              { label: "Issued", value: String(data.issuedInvoices) },
              { label: "Paid", value: String(data.paidInvoices) },
              { label: "Partially Paid", value: String(data.partiallyPaidInvoices) },
              { label: "Overdue", value: String(data.overdueInvoices) },
              { label: "Avg Value", value: formatCurrency(data.averageInvoiceValue) },
              { label: "Avg Collection", value: `${data.averageCollectionDays}d` },
            ].map((item) => (
              <Card key={item.label}>
                <CardContent className="p-4">
                  <p className="text-xs text-slate-500">{item.label}</p>
                  <p className="mt-1.5 text-lg font-semibold text-slate-900 tabular-nums">
                    {item.value}
                  </p>
                </CardContent>
              </Card>
            ))}
          </div>

          <div className="grid grid-cols-1 gap-6 xl:grid-cols-12">
            <Card className="xl:col-span-7">
              <CardHeader>
                <div>
                  <CardTitle>Receivables Aging Chart</CardTitle>
                  <CardDescription>Outstanding balances by aging bucket</CardDescription>
                </div>
              </CardHeader>
              <CardContent className="h-[260px]">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={data.agingBuckets}>
                    <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#e2e8f0" />
                    <XAxis dataKey="bucket" tickLine={false} axisLine={false} tick={{ fontSize: 12, fill: "#64748b" }} />
                    <YAxis tickLine={false} axisLine={false} width={56} tick={{ fontSize: 12, fill: "#64748b" }} tickFormatter={(v: number) => formatCurrency(v, { compact: true })} />
                    <Tooltip formatter={(v) => formatCurrency(Number(v ?? 0))} />
                    <Bar dataKey="amount" fill="#2563eb" radius={[4, 4, 0, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              </CardContent>
            </Card>

            <Card className="xl:col-span-5">
              <CardHeader>
                <CardTitle>Aging Buckets Table</CardTitle>
              </CardHeader>
              <CardContent className="px-0 pb-2">
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>Bucket</TableHead>
                      <TableHead className="text-right">Count</TableHead>
                      <TableHead className="text-right">Amount</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {data.agingBuckets.map((b) => (
                      <TableRow key={b.bucket}>
                        <TableCell className="font-medium">{b.bucket}</TableCell>
                        <TableCell className="text-right tabular-nums">
                          {b.count}
                        </TableCell>
                        <TableCell className="text-right font-semibold tabular-nums">
                          {formatCurrency(b.amount)}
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
