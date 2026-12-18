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
import { formatCurrency } from "@/lib/utils";
import { useCommissionPayoutReport } from "../hooks/use-reports";
import { ReportExportBar } from "./report-export-bar";
import { ReportSubnav } from "./report-subnav";

export function CommissionPayoutReportView({
  focus = "commissions",
}: {
  focus?: "commissions" | "payouts";
}) {
  const { data, isLoading } = useCommissionPayoutReport();
  const title =
    focus === "payouts" ? "Payout Operations Report" : "Commission & Liability Report";

  const exportRows = (data?.commissionByPartner ?? []).map((row) => [
    row.partnerName,
    row.totalCommission,
    row.allocatedToPayout,
    row.unallocatedLiability,
  ]);

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <div className="flex items-center gap-2.5">
            <h1 className="text-2xl font-semibold tracking-tight text-slate-900">
              {title}
            </h1>
            <Badge variant="outline">No Double Counting</Badge>
          </div>
          <p className="mt-1 text-sm text-slate-500">
            Tracks commissions by partner and rule while excluding already-allocated commissions from unpaid liabilities.
          </p>
        </div>

        <ReportExportBar
          title={title}
          filename={`finflow-${focus}-report`}
          headers={[
            "Partner",
            "Total Commission",
            "Allocated to Payout",
            "Unpaid Liability",
          ]}
          rows={exportRows}
        />
      </div>

      <ReportSubnav />

      {isLoading || !data ? (
        <Skeleton className="h-96 w-full rounded-xl" />
      ) : (
        <>
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-6">
            {[
              { label: "Approved Commission", value: formatCurrency(data.approvedCommission) },
              { label: "Pending Commission", value: formatCurrency(data.pendingCommission) },
              { label: "Unpaid Liability", value: formatCurrency(data.unpaidCommissionLiability) },
              { label: "Total Payouts", value: formatCurrency(data.totalPayouts) },
              { label: "Failed Payouts", value: String(data.failedPayouts) },
              { label: "Avg Processing Time", value: `${data.avgProcessingDays} days` },
            ].map((k) => (
              <Card key={k.label}>
                <CardContent className="p-4">
                  <p className="text-xs text-slate-500">{k.label}</p>
                  <p className="mt-1.5 text-lg font-semibold text-slate-900 tabular-nums">
                    {k.value}
                  </p>
                </CardContent>
              </Card>
            ))}
          </div>

          <div className="grid grid-cols-1 gap-6 xl:grid-cols-2">
            <Card>
              <CardHeader>
                <CardTitle>Commission by Partner</CardTitle>
              </CardHeader>
              <CardContent className="px-0 pb-2">
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>Partner</TableHead>
                      <TableHead className="text-right">Total</TableHead>
                      <TableHead className="text-right">Allocated</TableHead>
                      <TableHead className="text-right">Unpaid Liability</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {data.commissionByPartner.map((p) => (
                      <TableRow key={p.partnerName}>
                        <TableCell className="font-medium">{p.partnerName}</TableCell>
                        <TableCell className="text-right tabular-nums">
                          {formatCurrency(p.totalCommission)}
                        </TableCell>
                        <TableCell className="text-right text-slate-600 tabular-nums">
                          {formatCurrency(p.allocatedToPayout)}
                        </TableCell>
                        <TableCell className="text-right font-semibold text-amber-700 tabular-nums">
                          {formatCurrency(p.unallocatedLiability)}
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              </CardContent>
            </Card>

            <Card>
              <CardHeader>
                <CardTitle>Commission by Rule</CardTitle>
              </CardHeader>
              <CardContent className="px-0 pb-2">
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>Rule Name</TableHead>
                      <TableHead className="text-right">Calculations</TableHead>
                      <TableHead className="text-right">Total Commission</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {data.commissionByRule.map((r) => (
                      <TableRow key={r.ruleName}>
                        <TableCell className="font-medium">{r.ruleName}</TableCell>
                        <TableCell className="text-right tabular-nums">
                          {r.count}
                        </TableCell>
                        <TableCell className="text-right font-semibold tabular-nums">
                          {formatCurrency(r.totalCommission)}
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
