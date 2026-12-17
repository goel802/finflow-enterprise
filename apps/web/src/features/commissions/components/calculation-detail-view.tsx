"use client";

import { useState } from "react";
import Link from "next/link";
import {
  AlertCircle,
  ArrowLeft,
  Calculator,
  CheckCircle2,
  RotateCcw,
  XCircle,
} from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { formatCurrency, formatDate } from "@/lib/utils";
import {
  useCommissionCalculationDetail,
  useUpdateCalculationStatus,
} from "../hooks/use-commissions";
import { calculateCommissionAmount } from "../utils/commission.utils";
import {
  CalculationStatusBadge,
  CommissionPayoutBadge,
  PartnerTierBadge,
} from "./commission-badges";

export function CalculationDetailView({
  calculationId,
}: {
  calculationId: string;
}) {
  const { data, isLoading, isError, error } =
    useCommissionCalculationDetail(calculationId);
  const statusMutation = useUpdateCalculationStatus(calculationId);
  const [confirmAction, setConfirmAction] = useState<
    "approved" | "rejected" | "reversed" | null
  >(null);

  if (isLoading) return <Skeleton className="h-96 w-full rounded-xl" />;

  if (isError || !data) {
    return (
      <Card className="border-red-200 bg-red-50/50">
        <CardContent className="p-6 text-sm text-red-800">
          {error instanceof Error ? error.message : "Calculation not found."}
        </CardContent>
      </Card>
    );
  }

  const { calculation: calc, history } = data;
  const illustrativeAmount = calculateCommissionAmount({
    transactionAmount: calc.transactionAmount,
    commissionType: calc.commissionType,
    commissionValue: calc.commissionRateOrValue,
    isEligible: calc.transactionEligible,
  });

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-4 lg:flex-row lg:items-start lg:justify-between">
        <div>
          <Link
            href="/commissions/calculations"
            className="mb-2 inline-flex items-center gap-1.5 text-xs font-medium text-slate-500 hover:text-slate-900"
          >
            <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
            Back to Calculations
          </Link>
          <div className="flex flex-wrap items-center gap-2.5">
            <h1 className="text-2xl font-semibold tracking-tight text-slate-900">
              Calculation {calc.id}
            </h1>
            <CalculationStatusBadge status={calc.status} />
            <CommissionPayoutBadge status={calc.payoutStatus} />
          </div>
          <p className="mt-1 text-sm text-slate-500">
            Transaction {calc.transactionId} &middot; {calc.partnerName}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <Button
            size="sm"
            disabled={calc.status === "approved" || calc.status === "reversed"}
            onClick={() => setConfirmAction("approved")}
          >
            <CheckCircle2 className="h-4 w-4" aria-hidden="true" />
            Approve
          </Button>
          <Button
            variant="outline"
            size="sm"
            disabled={calc.status === "rejected" || calc.status === "reversed"}
            onClick={() => setConfirmAction("rejected")}
          >
            <XCircle className="h-4 w-4" aria-hidden="true" />
            Reject
          </Button>
          <Button
            variant="danger"
            size="sm"
            disabled={calc.status === "reversed"}
            onClick={() => setConfirmAction("reversed")}
          >
            <RotateCcw className="h-4 w-4" aria-hidden="true" />
            Record Reversal
          </Button>
        </div>
      </div>

      <div className="flex items-start gap-2.5 rounded-xl border border-blue-200 bg-blue-50/70 px-4 py-3 text-xs text-blue-900">
        <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-blue-600" aria-hidden="true" />
        <p>
          <strong>Mock Simulation Notice:</strong> Approvals and reversals update session mock state only and do not execute real financial processing or payouts. Commission status is tracked separately from payout settlement status.
        </p>
      </div>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle>Transaction &amp; Partner Context</CardTitle>
          </CardHeader>
          <CardContent>
            <dl className="divide-y divide-slate-100 text-sm">
              <div className="flex justify-between py-2">
                <dt className="text-slate-500">Transaction ID</dt>
                <dd className="font-mono font-semibold text-slate-900">
                  {calc.transactionId}
                </dd>
              </div>
              <div className="flex justify-between py-2">
                <dt className="text-slate-500">Partner</dt>
                <dd className="font-medium text-slate-900">{calc.partnerName}</dd>
              </div>
              <div className="flex justify-between py-2">
                <dt className="text-slate-500">Partner Tier</dt>
                <dd><PartnerTierBadge tier={calc.partnerType} /></dd>
              </div>
              <div className="flex justify-between py-2">
                <dt className="text-slate-500">Applied Rule</dt>
                <dd className="font-medium text-blue-600">
                  <Link href={`/commissions/rules/${calc.ruleId}`} className="hover:underline">
                    {calc.ruleName} ({calc.ruleId} v{calc.ruleVersion})
                  </Link>
                </dd>
              </div>
              <div className="flex justify-between py-2">
                <dt className="text-slate-500">Calculation Date</dt>
                <dd className="text-slate-700">{formatDate(calc.calculationDate)}</dd>
              </div>
              {calc.reversalOfCalculationId ? (
                <div className="flex justify-between py-2">
                  <dt className="text-slate-500">Reversal Of</dt>
                  <dd className="font-mono text-xs font-semibold text-red-600">
                    {calc.reversalOfCalculationId}
                  </dd>
                </div>
              ) : null}
            </dl>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <div className="flex items-center gap-2">
              <Calculator className="h-4 w-4 text-blue-600" aria-hidden="true" />
              <CardTitle>Illustrative Calculation Breakdown</CardTitle>
            </div>
            <CardDescription>
              Computed with integer-cent minor-unit rounding to 2 decimal places.
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="rounded-lg border border-slate-200 bg-slate-50/70 p-4 text-sm">
              <p className="text-xs font-semibold text-slate-500 uppercase">
                Formula Applied ({calc.commissionType})
              </p>
              <p className="mt-1.5 font-mono text-xs text-slate-700">
                {calc.commissionType === "percentage"
                  ? `${formatCurrency(calc.transactionAmount)} × ${calc.commissionRateOrValue}% / 100 = ${formatCurrency(illustrativeAmount)}`
                  : `Fixed ${formatCurrency(calc.commissionRateOrValue)} per eligible transaction`}
              </p>
            </div>

            <dl className="divide-y divide-slate-100 text-sm">
              <div className="flex justify-between py-2">
                <dt className="text-slate-500">Eligible Transaction Amount</dt>
                <dd className="font-medium tabular-nums">
                  {formatCurrency(calc.transactionAmount)}
                </dd>
              </div>
              <div className="flex justify-between py-2">
                <dt className="text-slate-500">Commission Rate / Value</dt>
                <dd className="font-medium tabular-nums">
                  {calc.commissionType === "percentage"
                    ? `${calc.commissionRateOrValue}%`
                    : formatCurrency(calc.commissionRateOrValue)}
                </dd>
              </div>
              <div className="flex justify-between py-2">
                <dt className="font-semibold text-slate-900">
                  Final Commission Amount
                </dt>
                <dd className="text-lg font-semibold text-blue-700 tabular-nums">
                  {formatCurrency(calc.calculatedCommission)}
                </dd>
              </div>
            </dl>
          </CardContent>
        </Card>
      </div>

      <Card>
        <CardHeader>
          <CardTitle>Calculation Audit History</CardTitle>
        </CardHeader>
        <CardContent>
          {history.length === 0 ? (
            <p className="text-sm text-slate-500">
              No additional audit events recorded for this calculation in the current session.
            </p>
          ) : (
            <ul className="divide-y divide-slate-100">
              {history.map((entry) => (
                <li key={entry.id} className="py-3 first:pt-0 last:pb-0">
                  <div className="flex items-center justify-between gap-2">
                    <Badge variant="outline">{entry.action.replace(/_/g, " ")}</Badge>
                    <span className="text-xs text-slate-400">
                      {formatDate(entry.timestamp)}
                    </span>
                  </div>
                  <p className="mt-1 text-sm text-slate-700">{entry.description}</p>
                  <p className="mt-0.5 text-xs text-slate-400">Actor: {entry.actor}</p>
                </li>
              ))}
            </ul>
          )}
        </CardContent>
      </Card>

      <ConfirmDialog
        open={Boolean(confirmAction)}
        title={
          confirmAction === "reversed"
            ? "Create non-destructive reversal?"
            : `Mark calculation as ${confirmAction}?`
        }
        description={
          confirmAction === "reversed"
            ? `This marks ${calc.id} as Reversed and creates a separate negative reversal record for audit traceability.`
            : `Confirm updating ${calc.id} status to ${confirmAction} in session mock state.`
        }
        confirmLabel="Confirm"
        variant={confirmAction === "approved" ? "primary" : "danger"}
        isLoading={statusMutation.isPending}
        onConfirm={() => {
          if (!confirmAction) return;
          statusMutation.mutate(
            { nextStatus: confirmAction },
            { onSuccess: () => setConfirmAction(null) }
          );
        }}
        onCancel={() => setConfirmAction(null)}
      />
    </div>
  );
}
