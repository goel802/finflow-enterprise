"use client";

import Link from "next/link";
import { ArrowLeft, Pencil } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { buttonVariants } from "@/components/ui/button";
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
import { formatCurrency, formatDate } from "@/lib/utils";
import { useCommissionRuleDetail } from "../hooks/use-commissions";
import {
  CalculationStatusBadge,
  PartnerTierBadge,
  RuleStatusBadge,
} from "./commission-badges";

export function CommissionRuleDetailView({ ruleId }: { ruleId: string }) {
  const { data, isLoading, isError, error } = useCommissionRuleDetail(ruleId);

  if (isLoading) return <Skeleton className="h-96 w-full rounded-xl" />;

  if (isError || !data) {
    return (
      <Card className="border-red-200 bg-red-50/50">
        <CardContent className="p-6 text-sm text-red-800">
          {error instanceof Error ? error.message : "Rule not found."}
        </CardContent>
      </Card>
    );
  }

  const { rule, versions, calculations } = data;

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
        <div>
          <Link
            href="/commissions/rules"
            className="mb-2 inline-flex items-center gap-1.5 text-xs font-medium text-slate-500 hover:text-slate-900"
          >
            <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
            Back to Rules
          </Link>
          <div className="flex flex-wrap items-center gap-2.5">
            <h1 className="text-2xl font-semibold tracking-tight text-slate-900">
              {rule.name}
            </h1>
            <span className="rounded bg-slate-100 px-2 py-0.5 font-mono text-xs font-semibold text-slate-600">
              {rule.id} &middot; v{rule.version}
            </span>
            <RuleStatusBadge status={rule.status} />
          </div>
          <p className="mt-1 text-sm text-slate-500">{rule.description}</p>
        </div>

        <Link
          href={`/commissions/rules/${rule.id}/edit`}
          className={buttonVariants({ variant: "primary" })}
        >
          <Pencil className="h-4 w-4" aria-hidden="true" />
          {rule.hasHistoricalUsage ? "Create New Version" : "Edit Rule"}
        </Link>
      </div>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle>Rule Parameters</CardTitle>
          </CardHeader>
          <CardContent>
            <dl className="divide-y divide-slate-100 text-sm">
              <div className="flex justify-between py-2">
                <dt className="text-slate-500">Partner / Scope</dt>
                <dd className="font-medium text-slate-900">{rule.partnerName}</dd>
              </div>
              <div className="flex justify-between py-2">
                <dt className="text-slate-500">Partner Tier</dt>
                <dd><PartnerTierBadge tier={rule.partnerType} /></dd>
              </div>
              <div className="flex justify-between py-2">
                <dt className="text-slate-500">Commission Rate</dt>
                <dd className="font-semibold text-slate-900 tabular-nums">
                  {rule.commissionType === "percentage"
                    ? `${rule.commissionValue}%`
                    : formatCurrency(rule.commissionValue)}
                </dd>
              </div>
              <div className="flex justify-between py-2">
                <dt className="text-slate-500">Effective Window</dt>
                <dd className="text-slate-700">
                  {rule.effectiveFrom}
                  {rule.effectiveUntil ? ` → ${rule.effectiveUntil}` : " → Ongoing"}
                </dd>
              </div>
            </dl>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <div>
              <CardTitle>Version History</CardTitle>
              <CardDescription>
                Historical versions are preserved when rules are superseded.
              </CardDescription>
            </div>
          </CardHeader>
          <CardContent>
            <ul className="divide-y divide-slate-100">
              {versions.map((v) => (
                <li key={v.id} className="py-2.5 first:pt-0 last:pb-0">
                  <div className="flex items-center justify-between">
                    <div className="flex items-center gap-2">
                      <Badge variant="outline">v{v.version}</Badge>
                      <span className="text-sm font-semibold tabular-nums">
                        {v.commissionType === "percentage"
                          ? `${v.commissionValue}%`
                          : formatCurrency(v.commissionValue)}
                      </span>
                    </div>
                    <span className="text-xs text-slate-400">
                      {formatDate(v.savedAt)}
                    </span>
                  </div>
                  <p className="mt-1 text-xs text-slate-600">{v.changeNote}</p>
                </li>
              ))}
            </ul>
          </CardContent>
        </Card>
      </div>

      <Card>
        <CardHeader>
          <CardTitle>Calculations Using This Rule ({calculations.length})</CardTitle>
        </CardHeader>
        <CardContent className="px-0 pb-2">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Calculation ID</TableHead>
                <TableHead>Transaction</TableHead>
                <TableHead>Version</TableHead>
                <TableHead>Status</TableHead>
                <TableHead className="text-right">Commission</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {calculations.map((c) => (
                <TableRow key={c.id}>
                  <TableCell className="font-mono text-xs font-semibold">
                    <Link
                      href={`/commissions/calculations/${c.id}`}
                      className="text-blue-600 hover:underline"
                    >
                      {c.id}
                    </Link>
                  </TableCell>
                  <TableCell>{c.transactionId}</TableCell>
                  <TableCell>v{c.ruleVersion}</TableCell>
                  <TableCell>
                    <CalculationStatusBadge status={c.status} />
                  </TableCell>
                  <TableCell className="text-right font-semibold tabular-nums">
                    {formatCurrency(c.calculatedCommission)}
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </CardContent>
      </Card>
    </div>
  );
}
