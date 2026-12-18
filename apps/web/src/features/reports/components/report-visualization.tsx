"use client";

import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Line,
  LineChart,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { BarChart3 } from "lucide-react";
import { Card, CardContent } from "@/components/ui/card";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { EmptyState } from "@/components/shared/empty-state";
import { formatCurrency } from "@/lib/utils";
import type {
  ReportAggregation,
  ReportPreviewRow,
  ReportVisualizationType,
} from "../types/report.types";

const COLORS = ["#2563eb", "#10b981", "#f59e0b", "#64748b", "#dc2626", "#7c3aed"];

interface ReportVisualizationProps {
  visualization: ReportVisualizationType;
  aggregation: ReportAggregation;
  grouped: ReportPreviewRow[];
}

export function ReportVisualization({
  visualization,
  aggregation,
  grouped,
}: ReportVisualizationProps) {
  if (grouped.length === 0) {
    return (
      <EmptyState
        icon={BarChart3}
        title="No matching rows for this configuration"
        description="Adjust your filters or data source to preview report data."
      />
    );
  }

  const formatMetric = (val: number) =>
    aggregation === "count" ? String(val) : formatCurrency(val);

  if (visualization === "kpi") {
    return (
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {grouped.map((g) => (
          <Card key={g.groupKey}>
            <CardContent className="p-4">
              <p className="text-xs font-medium text-slate-500 capitalize">
                {g.groupKey.replace(/_/g, " ")}
              </p>
              <p className="mt-1.5 text-xl font-semibold text-slate-900 tabular-nums">
                {formatMetric(g.aggregatedValue)}
              </p>
              <p className="mt-1 text-xs text-slate-400">{g.count} records</p>
            </CardContent>
          </Card>
        ))}
      </div>
    );
  }

  if (visualization === "bar") {
    return (
      <div className="h-[280px] w-full">
        <ResponsiveContainer width="100%" height="100%">
          <BarChart data={grouped}>
            <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#e2e8f0" />
            <XAxis dataKey="groupKey" tickLine={false} axisLine={false} tick={{ fontSize: 12, fill: "#64748b" }} />
            <YAxis tickLine={false} axisLine={false} width={56} tick={{ fontSize: 12, fill: "#64748b" }} />
            <Tooltip formatter={(v) => formatMetric(Number(v ?? 0))} />
            <Bar dataKey="aggregatedValue" fill="#2563eb" radius={[4, 4, 0, 0]} />
          </BarChart>
        </ResponsiveContainer>
      </div>
    );
  }

  if (visualization === "line") {
    return (
      <div className="h-[280px] w-full">
        <ResponsiveContainer width="100%" height="100%">
          <LineChart data={grouped}>
            <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#e2e8f0" />
            <XAxis dataKey="groupKey" tickLine={false} axisLine={false} tick={{ fontSize: 12, fill: "#64748b" }} />
            <YAxis tickLine={false} axisLine={false} width={56} tick={{ fontSize: 12, fill: "#64748b" }} />
            <Tooltip formatter={(v) => formatMetric(Number(v ?? 0))} />
            <Line type="monotone" dataKey="aggregatedValue" stroke="#2563eb" strokeWidth={2.25} />
          </LineChart>
        </ResponsiveContainer>
      </div>
    );
  }

  if (visualization === "donut") {
    return (
      <div className="h-[280px] w-full">
        <ResponsiveContainer width="100%" height="100%">
          <PieChart>
            <Pie
              data={grouped}
              dataKey="aggregatedValue"
              nameKey="groupKey"
              innerRadius={55}
              outerRadius={90}
            >
              {grouped.map((_, idx) => (
                <Cell key={idx} fill={COLORS[idx % COLORS.length]} />
              ))}
            </Pie>
            <Tooltip formatter={(v) => formatMetric(Number(v ?? 0))} />
          </PieChart>
        </ResponsiveContainer>
      </div>
    );
  }

  return (
    <Table>
      <TableHeader>
        <TableRow>
          <TableHead>Group</TableHead>
          <TableHead className="text-right">Record Count</TableHead>
          <TableHead className="text-right">Aggregated ({aggregation})</TableHead>
        </TableRow>
      </TableHeader>
      <TableBody>
        {grouped.map((g) => (
          <TableRow key={g.groupKey}>
            <TableCell className="font-medium capitalize">
              {g.groupKey.replace(/_/g, " ")}
            </TableCell>
            <TableCell className="text-right tabular-nums">{g.count}</TableCell>
            <TableCell className="text-right font-semibold tabular-nums">
              {formatMetric(g.aggregatedValue)}
            </TableCell>
          </TableRow>
        ))}
      </TableBody>
    </Table>
  );
}
