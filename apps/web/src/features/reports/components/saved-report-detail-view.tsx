"use client";

import Link from "next/link";
import { ArrowLeft } from "lucide-react";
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
  useCustomReportPreview,
  useSavedReportDetail,
} from "../hooks/use-reports";
import { ReportExportBar } from "./report-export-bar";
import { ReportVisualization } from "./report-visualization";

export function SavedReportDetailView({ reportId }: { reportId: string }) {
  const { data: report, isLoading, isError, error } =
    useSavedReportDetail(reportId);

  const previewQuery = useCustomReportPreview(
    report?.configuration ?? {
      category: "invoices",
      dataSource: "invoices",
      columns: ["id"],
      groupBy: "status",
      aggregation: "count",
      metricField: "invoiceTotal",
      visualization: "table",
    }
  );

  if (isLoading) return <Skeleton className="h-96 w-full rounded-xl" />;

  if (isError || !report) {
    return (
      <Card className="border-red-200 bg-red-50/50">
        <CardContent className="p-6 text-sm text-red-800">
          {error instanceof Error ? error.message : "Report not found."}
        </CardContent>
      </Card>
    );
  }

  const grouped = previewQuery.data?.grouped ?? [];
  const exportRows = grouped.map((g) => [
    g.groupKey,
    g.count,
    g.aggregatedValue,
  ]);

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
        <div>
          <Link
            href="/reports/saved"
            className="mb-2 inline-flex items-center gap-1.5 text-xs font-medium text-slate-500 hover:text-slate-900"
          >
            <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
            Back to Saved Reports
          </Link>
          <div className="flex flex-wrap items-center gap-2.5">
            <h1 className="text-2xl font-semibold tracking-tight text-slate-900">
              {report.name}
            </h1>
            <Badge variant="outline">{report.id}</Badge>
            <Badge variant="primary" className="capitalize">
              {report.category}
            </Badge>
          </div>
          <p className="mt-1 text-sm text-slate-500">{report.description}</p>
        </div>

        <ReportExportBar
          title={report.name}
          filename={`finflow-${report.id.toLowerCase()}`}
          headers={[
            "Group",
            "Record Count",
            `Aggregated (${report.configuration.aggregation})`,
          ]}
          rows={exportRows}
        />
      </div>

      <Card>
        <CardHeader>
          <div>
            <CardTitle>Report Output</CardTitle>
            <CardDescription>
              Source: {report.configuration.dataSource} &middot; Grouped by{" "}
              {report.configuration.groupBy} ({report.configuration.aggregation})
            </CardDescription>
          </div>
        </CardHeader>
        <CardContent>
          {previewQuery.isLoading ? (
            <Skeleton className="h-64 w-full" />
          ) : (
            <ReportVisualization
              visualization={report.configuration.visualization}
              aggregation={report.configuration.aggregation}
              grouped={grouped}
            />
          )}
        </CardContent>
      </Card>
    </div>
  );
}
