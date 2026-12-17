"use client";

import Link from "next/link";
import {
  Area,
  AreaChart,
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
import { formatCurrency } from "@/lib/utils";
import { PartnerTypeBadge } from "./partner-badges";
import type {
  Partner,
  PartnerMonthlyPerformance,
} from "../types/partner.types";

interface PartnerPerformanceSectionProps {
  monthlyPerformance?: PartnerMonthlyPerformance[];
  topPartners?: Partner[];
  isLoading: boolean;
}

export function PartnerPerformanceSection({
  monthlyPerformance,
  topPartners,
  isLoading,
}: PartnerPerformanceSectionProps) {
  return (
    <div className="grid grid-cols-1 gap-6 xl:grid-cols-12">
      <Card className="xl:col-span-7">
        <CardHeader>
          <div>
            <div className="flex items-center gap-2">
              <CardTitle>Partner Revenue &amp; Commission Trend</CardTitle>
              <Badge variant="outline">Illustrative Mock</Badge>
            </div>
            <CardDescription>
              Monthly partner-attributed revenue and commission accruals
            </CardDescription>
          </div>
        </CardHeader>
        <CardContent>
          {isLoading || !monthlyPerformance ? (
            <Skeleton className="h-[250px] w-full rounded-lg" />
          ) : (
            <div className="h-[250px] w-full">
              <ResponsiveContainer width="100%" height="100%">
                <AreaChart
                  data={monthlyPerformance}
                  margin={{ top: 10, right: 12, left: 0, bottom: 0 }}
                >
                  <defs>
                    <linearGradient id="partnerRevFill" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="5%" stopColor="#2563eb" stopOpacity={0.18} />
                      <stop offset="95%" stopColor="#2563eb" stopOpacity={0} />
                    </linearGradient>
                    <linearGradient id="partnerCommFill" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="5%" stopColor="#10b981" stopOpacity={0.18} />
                      <stop offset="95%" stopColor="#10b981" stopOpacity={0} />
                    </linearGradient>
                  </defs>
                  <CartesianGrid
                    strokeDasharray="3 3"
                    vertical={false}
                    stroke="#e2e8f0"
                  />
                  <XAxis
                    dataKey="month"
                    tickLine={false}
                    axisLine={false}
                    tick={{ fill: "#64748b", fontSize: 12 }}
                  />
                  <YAxis
                    tickLine={false}
                    axisLine={false}
                    width={56}
                    tick={{ fill: "#64748b", fontSize: 12 }}
                    tickFormatter={(value: number) =>
                      formatCurrency(value, { compact: true })
                    }
                  />
                  <Tooltip
                    contentStyle={{
                      backgroundColor: "#ffffff",
                      border: "1px solid #e2e8f0",
                      borderRadius: "0.75rem",
                      fontSize: "12px",
                    }}
                    formatter={(value, name) => [
                      formatCurrency(Number(value ?? 0)),
                      name === "revenue" ? "Revenue" : "Commission",
                    ]}
                  />
                  <Area
                    type="monotone"
                    dataKey="revenue"
                    stroke="#2563eb"
                    strokeWidth={2}
                    fill="url(#partnerRevFill)"
                  />
                  <Area
                    type="monotone"
                    dataKey="commission"
                    stroke="#10b981"
                    strokeWidth={2}
                    fill="url(#partnerCommFill)"
                  />
                </AreaChart>
              </ResponsiveContainer>
            </div>
          )}
        </CardContent>
      </Card>

      <Card className="xl:col-span-5">
        <CardHeader>
          <div>
            <CardTitle>Top-Performing Partners</CardTitle>
            <CardDescription>
              Ranked by total mock attributed revenue
            </CardDescription>
          </div>
        </CardHeader>
        <CardContent>
          {isLoading || !topPartners ? (
            <div className="space-y-3">
              {Array.from({ length: 5 }).map((_, index) => (
                <Skeleton key={index} className="h-11 w-full rounded-md" />
              ))}
            </div>
          ) : (
            <ul className="divide-y divide-slate-100">
              {topPartners.map((partner) => (
                <li
                  key={partner.id}
                  className="flex items-center justify-between gap-3 py-2.5 first:pt-0 last:pb-0"
                >
                  <div className="min-w-0">
                    <Link
                      href={`/partners/${partner.id}`}
                      className="truncate text-sm font-medium text-slate-900 hover:text-blue-600"
                    >
                      {partner.companyName}
                    </Link>
                    <div className="mt-0.5 flex items-center gap-2">
                      <PartnerTypeBadge type={partner.partnerType} />
                      <span className="text-xs text-slate-500">
                        {partner.firstName} {partner.lastName}
                      </span>
                    </div>
                  </div>
                  <div className="text-right">
                    <p className="text-sm font-semibold text-slate-900 tabular-nums">
                      {formatCurrency(partner.totalRevenue, { compact: true })}
                    </p>
                    <p className="text-xs text-emerald-600 tabular-nums">
                      {formatCurrency(partner.totalCommission, { compact: true })} comm.
                    </p>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
