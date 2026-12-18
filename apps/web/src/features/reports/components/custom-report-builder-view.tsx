"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { useForm, useWatch } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { AlertCircle, Save } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select } from "@/components/ui/select";
import { Skeleton } from "@/components/ui/skeleton";
import { DATA_SOURCE_SCHEMA } from "../data/reports.mock";
import { useCustomReportPreview, useSaveReport } from "../hooks/use-reports";
import {
  customReportConfigSchema,
  type CustomReportFormValues,
} from "../schemas/report.schema";
import { validateBuilderCombination } from "../utils/report.utils";
import { ReportExportBar } from "./report-export-bar";
import { ReportSubnav } from "./report-subnav";
import { ReportVisualization } from "./report-visualization";
import type { ReportDataSource } from "../types/report.types";

export function CustomReportBuilderView() {
  const router = useRouter();
  const saveMutation = useSaveReport();
  const [saveError, setSaveError] = useState<string | null>(null);

  const {
    register,
    control,
    setValue,
    handleSubmit,
    formState: { errors },
  } = useForm<CustomReportFormValues>({
    resolver: zodResolver(customReportConfigSchema),
    defaultValues: {
      name: "Custom Invoice Status Breakdown",
      description: "Grouped summary of mock invoices by lifecycle status.",
      category: "invoices",
      dataSource: "invoices",
      columns: ["id", "customerName", "status", "invoiceTotal"],
      groupBy: "status",
      aggregation: "sum",
      metricField: "invoiceTotal",
      visualization: "bar",
      filterStatus: "all",
      visibility: "organization",
    },
  });

  const dataSource = useWatch({ control, name: "dataSource" }) ?? "invoices";
  const columns = useWatch({ control, name: "columns" }) ?? [];
  const groupBy = useWatch({ control, name: "groupBy" }) ?? "status";
  const aggregation = useWatch({ control, name: "aggregation" }) ?? "sum";
  const metricField = useWatch({ control, name: "metricField" }) ?? "invoiceTotal";
  const visualization = useWatch({ control, name: "visualization" }) ?? "bar";
  const filterStatus = useWatch({ control, name: "filterStatus" }) ?? "all";
  const category = useWatch({ control, name: "category" }) ?? "invoices";
  const reportName = useWatch({ control, name: "name" }) ?? "Custom Report";

  const sourceMeta = DATA_SOURCE_SCHEMA[dataSource];

  function handleDataSourceChange(nextSource: ReportDataSource) {
    const nextMeta = DATA_SOURCE_SCHEMA[nextSource];
    setValue("dataSource", nextSource);
    setValue(
      "columns",
      nextMeta.columns.slice(0, 3).map((c) => c.key),
      { shouldValidate: true }
    );
    setValue("groupBy", nextMeta.groupFields[0].key);
    setValue("metricField", nextMeta.metricFields[0].key);
  }

  function toggleColumn(colKey: string) {
    const next = columns.includes(colKey)
      ? columns.filter((c) => c !== colKey)
      : [...columns, colKey];
    setValue("columns", next, { shouldValidate: true });
  }

  const combinationCheck = validateBuilderCombination({
    dataSource,
    visualization,
    columns,
  });

  const { data: preview, isLoading } = useCustomReportPreview({
    category,
    dataSource,
    columns,
    groupBy,
    aggregation,
    metricField,
    visualization,
    filterStatus,
  });

  function onSave(values: CustomReportFormValues) {
    setSaveError(null);
    if (!combinationCheck.valid) {
      setSaveError(combinationCheck.reason ?? "Invalid report configuration.");
      return;
    }
    saveMutation.mutate(values, {
      onSuccess: (saved) => router.push(`/reports/${saved.id}`),
      onError: (err) =>
        setSaveError(err instanceof Error ? err.message : "Save failed."),
    });
  }

  const exportRows = (preview?.grouped ?? []).map((g) => [
    g.groupKey,
    g.count,
    g.aggregatedValue,
  ]);

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-slate-900">
            Custom Report Builder
          </h1>
          <p className="mt-1 text-sm text-slate-500">
            Build strongly typed, schema-validated reports without arbitrary SQL.
          </p>
        </div>

        <ReportExportBar
          title={reportName}
          filename="finflow-custom-report"
          headers={["Group", "Record Count", `Aggregated (${aggregation})`]}
          rows={exportRows}
        />
      </div>

      <ReportSubnav />

      {saveError ? (
        <div
          role="alert"
          className="flex items-center gap-2 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-800"
        >
          <AlertCircle className="h-4 w-4 shrink-0 text-red-600" aria-hidden="true" />
          <p>{saveError}</p>
        </div>
      ) : null}

      <div className="grid grid-cols-1 gap-6 xl:grid-cols-12">
        {/* Configuration Panel */}
        <Card className="xl:col-span-5">
          <CardHeader>
            <CardTitle>Report Configuration</CardTitle>
          </CardHeader>
          <CardContent>
            <form
              onSubmit={handleSubmit(onSave)}
              noValidate
              className="space-y-4"
            >
              <div className="space-y-1.5">
                <Label htmlFor="rb-name" required>
                  Report Name
                </Label>
                <Input id="rb-name" {...register("name")} />
                {errors.name ? (
                  <p className="text-xs text-red-600">{errors.name.message}</p>
                ) : null}
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="rb-desc" required>
                  Description
                </Label>
                <Input id="rb-desc" {...register("description")} />
                {errors.description ? (
                  <p className="text-xs text-red-600">
                    {errors.description.message}
                  </p>
                ) : null}
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div className="space-y-1.5">
                  <Label htmlFor="rb-cat">Category</Label>
                  <Select id="rb-cat" className="w-full" {...register("category")}>
                    <option value="financial">Financial</option>
                    <option value="revenue">Revenue</option>
                    <option value="invoices">Invoices</option>
                    <option value="payments">Payments</option>
                    <option value="payouts">Payouts</option>
                    <option value="commissions">Commissions</option>
                    <option value="partners">Partners</option>
                    <option value="customers">Customers</option>
                  </Select>
                </div>

                <div className="space-y-1.5">
                  <Label htmlFor="rb-src">Data Source</Label>
                  <Select
                    id="rb-src"
                    className="w-full"
                    value={dataSource}
                    onChange={(e) =>
                      handleDataSourceChange(e.target.value as ReportDataSource)
                    }
                  >
                    {Object.entries(DATA_SOURCE_SCHEMA).map(([key, meta]) => (
                      <option key={key} value={key}>
                        {meta.label}
                      </option>
                    ))}
                  </Select>
                </div>
              </div>

              <div className="space-y-1.5">
                <Label required>Columns</Label>
                <div className="flex flex-wrap gap-2">
                  {sourceMeta.columns.map((col) => {
                    const checked = columns.includes(col.key);
                    return (
                      <button
                        key={col.key}
                        type="button"
                        onClick={() => toggleColumn(col.key)}
                        className={`rounded-lg border px-2.5 py-1 text-xs font-medium cursor-pointer ${
                          checked
                            ? "border-blue-600 bg-blue-50 text-blue-700"
                            : "border-slate-200 bg-white text-slate-600"
                        }`}
                      >
                        {col.label}
                      </button>
                    );
                  })}
                </div>
                {errors.columns ? (
                  <p className="text-xs text-red-600">{errors.columns.message}</p>
                ) : null}
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div className="space-y-1.5">
                  <Label htmlFor="rb-group">Group By</Label>
                  <Select id="rb-group" className="w-full" {...register("groupBy")}>
                    {sourceMeta.groupFields.map((g) => (
                      <option key={g.key} value={g.key}>
                        {g.label}
                      </option>
                    ))}
                  </Select>
                </div>

                <div className="space-y-1.5">
                  <Label htmlFor="rb-agg">Aggregation</Label>
                  <Select id="rb-agg" className="w-full" {...register("aggregation")}>
                    <option value="sum">Sum</option>
                    <option value="avg">Average</option>
                    <option value="count">Count</option>
                    <option value="min">Minimum</option>
                    <option value="max">Maximum</option>
                  </Select>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div className="space-y-1.5">
                  <Label htmlFor="rb-metric">Metric Field</Label>
                  <Select id="rb-metric" className="w-full" {...register("metricField")}>
                    {sourceMeta.metricFields.map((m) => (
                      <option key={m.key} value={m.key}>
                        {m.label}
                      </option>
                    ))}
                  </Select>
                </div>

                <div className="space-y-1.5">
                  <Label htmlFor="rb-viz">Visualization</Label>
                  <Select id="rb-viz" className="w-full" {...register("visualization")}>
                    <option value="table">Table</option>
                    <option value="bar">Bar Chart</option>
                    <option value="line">Line Chart</option>
                    <option value="donut">Donut Chart</option>
                    <option value="kpi">KPI Cards</option>
                  </Select>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div className="space-y-1.5">
                  <Label htmlFor="rb-status">Status Filter</Label>
                  <Input
                    id="rb-status"
                    placeholder="all, paid, active..."
                    {...register("filterStatus")}
                  />
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="rb-vis">Visibility</Label>
                  <Select id="rb-vis" className="w-full" {...register("visibility")}>
                    <option value="organization">Organization</option>
                    <option value="private">Private</option>
                  </Select>
                </div>
              </div>

              <Button
                type="submit"
                className="w-full"
                disabled={saveMutation.isPending}
              >
                <Save className="h-4 w-4" aria-hidden="true" />
                {saveMutation.isPending ? "Saving..." : "Save Report"}
              </Button>
            </form>
          </CardContent>
        </Card>

        {/* Live Preview */}
        <Card className="xl:col-span-7">
          <CardHeader>
            <div>
              <CardTitle>Live Report Preview</CardTitle>
              <CardDescription>
                {sourceMeta.label} &middot; Grouped by {groupBy} ({aggregation})
              </CardDescription>
            </div>
          </CardHeader>
          <CardContent className="space-y-6">
            {!combinationCheck.valid ? (
              <p className="text-sm text-amber-700">{combinationCheck.reason}</p>
            ) : isLoading || !preview ? (
              <Skeleton className="h-64 w-full" />
            ) : (
              <ReportVisualization
                visualization={visualization}
                aggregation={aggregation}
                grouped={preview.grouped}
              />
            )}
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
