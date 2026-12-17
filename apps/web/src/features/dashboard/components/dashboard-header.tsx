"use client";

import { Calendar, RefreshCw } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Select } from "@/components/ui/select";
import type { DashboardPeriod, DateRangePreset } from "@/types/dashboard";
import { cn } from "@/lib/utils";

interface DashboardHeaderProps {
  period: DashboardPeriod;
  dateRange: DateRangePreset;
  isFetching: boolean;
  onPeriodChange: (period: DashboardPeriod) => void;
  onDateRangeChange: (range: DateRangePreset) => void;
  onRefresh: () => void;
}

const PERIOD_OPTIONS: { value: DashboardPeriod; label: string }[] = [
  { value: "7d", label: "7D" },
  { value: "30d", label: "30D" },
  { value: "90d", label: "90D" },
  { value: "12m", label: "12M" },
];

export function DashboardHeader({
  period,
  dateRange,
  isFetching,
  onPeriodChange,
  onDateRangeChange,
  onRefresh,
}: DashboardHeaderProps) {
  return (
    <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight text-slate-900">
          Executive Dashboard
        </h1>
        <p className="mt-1 text-sm text-slate-500">
          Real-time revenue, customer growth, and partner payout operations.
        </p>
      </div>

      <div className="flex flex-wrap items-center gap-2.5">
        {/* Date range filter */}
        <div className="flex items-center gap-1.5">
          <Calendar className="h-4 w-4 text-slate-400" aria-hidden="true" />
          <Select
            aria-label="Filter by date range"
            value={dateRange}
            onChange={(event) =>
              onDateRangeChange(event.target.value as DateRangePreset)
            }
          >
            <option value="current_month">Current Month</option>
            <option value="last_quarter">Last Quarter</option>
            <option value="ytd">Year to Date</option>
            <option value="last_12_months">Last 12 Months</option>
          </Select>
        </div>

        {/* Period segmented control */}
        <div
          role="group"
          aria-label="Dashboard period selection"
          className="inline-flex rounded-lg border border-slate-200 bg-white p-0.5 shadow-xs"
        >
          {PERIOD_OPTIONS.map((option) => {
            const active = period === option.value;
            return (
              <button
                key={option.value}
                type="button"
                aria-pressed={active}
                onClick={() => onPeriodChange(option.value)}
                className={cn(
                  "rounded-md px-2.5 py-1 text-xs font-semibold transition-colors cursor-pointer",
                  active
                    ? "bg-blue-600 text-white shadow-xs"
                    : "text-slate-600 hover:bg-slate-50 hover:text-slate-900"
                )}
              >
                {option.label}
              </button>
            );
          })}
        </div>

        <Button
          variant="outline"
          size="md"
          onClick={onRefresh}
          disabled={isFetching}
          aria-label="Refresh dashboard data"
        >
          <RefreshCw
            className={cn("h-3.5 w-3.5", isFetching && "animate-spin")}
            aria-hidden="true"
          />
          <span className="hidden sm:inline">Refresh</span>
        </Button>
      </div>
    </div>
  );
}
