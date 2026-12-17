"use client";

import { useState } from "react";
import { AlertCircle } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { useDashboardSummary } from "../hooks/use-dashboard";
import { DashboardHeader } from "./dashboard-header";
import { KpiGrid } from "./kpi-grid";
import { PayoutOverviewChart } from "./payout-overview-chart";
import { RecentTransactionsTable } from "./recent-transactions-table";
import { RevenueTrendChart } from "./revenue-trend-chart";
import { TopPartnersTable } from "./top-partners-table";
import type { DashboardPeriod, DateRangePreset } from "@/types/dashboard";

export function DashboardView() {
  const [period, setPeriod] = useState<DashboardPeriod>("30d");
  const [dateRange, setDateRange] = useState<DateRangePreset>("current_month");

  const { data, isLoading, isFetching, isError, refetch } =
    useDashboardSummary(period, dateRange);

  return (
    <div className="space-y-6">
      <DashboardHeader
        period={period}
        dateRange={dateRange}
        isFetching={isFetching}
        onPeriodChange={setPeriod}
        onDateRangeChange={setDateRange}
        onRefresh={() => {
          void refetch();
        }}
      />

      {isError ? (
        <Card className="border-red-200 bg-red-50/50">
          <CardContent className="flex flex-col items-start justify-between gap-4 p-5 sm:flex-row sm:items-center">
            <div className="flex items-center gap-3">
              <AlertCircle className="h-5 w-5 shrink-0 text-red-600" aria-hidden="true" />
              <div>
                <p className="text-sm font-semibold text-red-900">
                  Unable to load dashboard metrics
                </p>
                <p className="text-xs text-red-700">
                  Please retry or check your workspace connection.
                </p>
              </div>
            </div>
            <Button
              variant="outline"
              size="sm"
              onClick={() => {
                void refetch();
              }}
            >
              Retry
            </Button>
          </CardContent>
        </Card>
      ) : null}

      <KpiGrid kpis={data?.kpis} isLoading={isLoading} />

      <div className="grid grid-cols-1 gap-6 xl:grid-cols-12">
        <div className="xl:col-span-7">
          <RevenueTrendChart
            data={data?.revenueTrend}
            isLoading={isLoading}
          />
        </div>
        <div className="xl:col-span-5">
          <PayoutOverviewChart
            data={data?.payoutOverview}
            isLoading={isLoading}
          />
        </div>
      </div>

      <div className="grid grid-cols-1 gap-6 xl:grid-cols-2">
        <RecentTransactionsTable
          transactions={data?.recentTransactions}
          isLoading={isLoading}
        />
        <TopPartnersTable
          partners={data?.topPartners}
          isLoading={isLoading}
        />
      </div>
    </div>
  );
}
