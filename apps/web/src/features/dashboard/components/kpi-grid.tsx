import {
  ArrowDownRight,
  ArrowUpRight,
  DollarSign,
  Handshake,
  Users,
  Wallet,
} from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { formatCurrency, formatDelta, formatNumber } from "@/lib/utils";
import type { KpiMetric } from "@/types/dashboard";

const KPI_ICON_MAP = {
  revenue: DollarSign,
  customers: Users,
  partners: Handshake,
  payouts: Wallet,
} as const;

interface KpiGridProps {
  kpis?: KpiMetric[];
  isLoading: boolean;
}

export function KpiGrid({ kpis, isLoading }: KpiGridProps) {
  if (isLoading || !kpis) {
    return (
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {Array.from({ length: 4 }).map((_, index) => (
          <Card key={index}>
            <CardContent className="p-5">
              <div className="flex items-center justify-between">
                <Skeleton className="h-4 w-28" />
                <Skeleton className="h-9 w-9 rounded-lg" />
              </div>
              <Skeleton className="mt-4 h-8 w-36" />
              <div className="mt-3 flex items-center gap-2">
                <Skeleton className="h-5 w-16 rounded-full" />
                <Skeleton className="h-3.5 w-24" />
              </div>
            </CardContent>
          </Card>
        ))}
      </div>
    );
  }

  return (
    <section aria-label="Key performance indicators">
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {kpis.map((kpi) => {
          const Icon = KPI_ICON_MAP[kpi.id];
          const formattedValue =
            kpi.format === "currency"
              ? formatCurrency(kpi.value)
              : formatNumber(kpi.value);

          const isPositive = kpi.deltaPercent >= 0;
          const badgeVariant =
            kpi.id === "payouts"
              ? isPositive
                ? "warning"
                : "success"
              : isPositive
                ? "success"
                : "danger";

          return (
            <Card
              key={kpi.id}
              className="transition-shadow hover:shadow-md"
            >
              <CardContent className="p-5">
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <p className="text-sm font-medium text-slate-500">
                      {kpi.label}
                    </p>
                    <p className="mt-2 text-2xl font-semibold tracking-tight text-slate-900 tabular-nums">
                      {formattedValue}
                    </p>
                  </div>
                  <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-blue-50 text-blue-600 ring-1 ring-blue-600/10">
                    <Icon className="h-5 w-5" aria-hidden="true" />
                  </div>
                </div>

                <div className="mt-3.5 flex items-center gap-2">
                  <Badge variant={badgeVariant} className="tabular-nums">
                    {isPositive ? (
                      <ArrowUpRight className="h-3 w-3" aria-hidden="true" />
                    ) : (
                      <ArrowDownRight className="h-3 w-3" aria-hidden="true" />
                    )}
                    {formatDelta(kpi.deltaPercent)}
                  </Badge>
                  <span className="truncate text-xs text-slate-500">
                    {kpi.comparisonLabel}
                  </span>
                </div>
                <p className="mt-2 text-xs text-slate-400">{kpi.subtitle}</p>
              </CardContent>
            </Card>
          );
        })}
      </div>
    </section>
  );
}
