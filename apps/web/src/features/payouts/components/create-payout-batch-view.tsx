"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  AlertCircle,
  AlertTriangle,
  ArrowLeft,
  Check,
  CheckCircle2,
} from "lucide-react";
import { Badge } from "@/components/ui/badge";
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
import { Skeleton } from "@/components/ui/skeleton";
import { Textarea } from "@/components/ui/textarea";
import { formatCurrency } from "@/lib/utils";
import {
  useCreatePayoutBatch,
  useEligibleCommissionCandidates,
} from "../hooks/use-payouts";
import {
  calculatePayoutTotals,
  validateCommissionEligibility,
} from "../utils/payout.utils";
import { cn } from "@/lib/utils";

const WIZARD_STEPS = [
  { id: 0, title: "1. Payout Period", subtitle: "Period & deduction rate" },
  { id: 1, title: "2. Select Commissions", subtitle: "Approved & verified only" },
  { id: 2, title: "3. Validate & Preview", subtitle: "Review & submit" },
] as const;

export function CreatePayoutBatchView() {
  const router = useRouter();
  const { data: candidates = [], isLoading } = useEligibleCommissionCandidates();
  const createBatchMutation = useCreatePayoutBatch();

  const [step, setStep] = useState(0);
  const [periodLabel, setPeriodLabel] = useState("December 2026 – Cycle C");
  const [deductionRatePercent, setDeductionRatePercent] = useState(5);
  const [notes, setNotes] = useState("");
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);

  const selectedCandidates = candidates.filter((c) =>
    selectedIds.includes(c.commissionId)
  );
  const partnerCount = new Set(selectedCandidates.map((c) => c.partnerId)).size;

  const totals =
    selectedCandidates.length > 0
      ? calculatePayoutTotals(
          selectedCandidates.map((c) => c.grossAmount),
          Math.round(deductionRatePercent * 100)
        )
      : { grossPayout: 0, deductions: 0, netPayout: 0 };

  function toggleCommission(id: string) {
    setSelectedIds((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id]
    );
  }

  function handleSelectAllEligible() {
    const eligibleIds = candidates
      .filter((c) => validateCommissionEligibility(c).eligible)
      .map((c) => c.commissionId);
    setSelectedIds(eligibleIds);
  }

  function handleSubmit(submitForApproval: boolean) {
    setErrorMsg(null);
    setSuccessMsg(null);

    if (!periodLabel.trim()) {
      setErrorMsg("Payout period label is required.");
      return;
    }
    if (selectedIds.length === 0) {
      setErrorMsg("Select at least one eligible approved commission.");
      return;
    }

    createBatchMutation.mutate(
      {
        periodLabel: periodLabel.trim(),
        commissionIds: selectedIds,
        deductionRatePercent,
        submitForApproval,
        submittedBy: "Marcus Holloway (Finance Executive)",
        notes: notes.trim() || undefined,
      },
      {
        onSuccess: (created) => {
          setSuccessMsg(
            `Batch ${created.id} (${created.status}) created in session mock store. Redirecting...`
          );
          setTimeout(() => {
            router.push(`/payouts/batches/${created.id}`);
          }, 500);
        },
        onError: (err) => {
          setErrorMsg(
            err instanceof Error ? err.message : "Failed to create batch."
          );
        },
      }
    );
  }

  return (
    <div className="space-y-6">
      <div>
        <Link
          href="/payouts/batches"
          className="mb-2 inline-flex items-center gap-1.5 text-xs font-medium text-slate-500 hover:text-slate-900"
        >
          <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
          Back to Batches
        </Link>
        <h1 className="text-2xl font-semibold tracking-tight text-slate-900">
          Create Payout Batch
        </h1>
        <p className="mt-1 text-sm text-slate-500">
          Allocate eligible approved commissions to a governed disbursement batch.
        </p>
      </div>

      {/* Stepper */}
      <ol className="grid grid-cols-1 gap-2 sm:grid-cols-3">
        {WIZARD_STEPS.map((item) => {
          const isCurrent = item.id === step;
          const isDone = item.id < step;
          return (
            <li key={item.id}>
              <button
                type="button"
                disabled={item.id > step}
                onClick={() => {
                  if (item.id <= step) setStep(item.id);
                }}
                className={cn(
                  "flex w-full items-center gap-3 rounded-xl border px-4 py-3 text-left",
                  isCurrent
                    ? "border-blue-600 bg-blue-50/70 text-blue-900"
                    : isDone
                      ? "border-emerald-200 bg-emerald-50/60 text-emerald-900 cursor-pointer"
                      : "border-slate-200 bg-white text-slate-400"
                )}
              >
                <span
                  className={cn(
                    "flex h-6 w-6 shrink-0 items-center justify-center rounded-full text-xs font-semibold",
                    isCurrent
                      ? "bg-blue-600 text-white"
                      : isDone
                        ? "bg-emerald-600 text-white"
                        : "bg-slate-100 text-slate-500"
                  )}
                >
                  {isDone ? <Check className="h-3.5 w-3.5" /> : item.id + 1}
                </span>
                <div>
                  <p className="text-xs font-semibold">{item.title}</p>
                  <p className="text-[11px] opacity-75">{item.subtitle}</p>
                </div>
              </button>
            </li>
          );
        })}
      </ol>

      {errorMsg ? (
        <div
          role="alert"
          className="flex items-start gap-2.5 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-800"
        >
          <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-red-600" aria-hidden="true" />
          <p>{errorMsg}</p>
        </div>
      ) : null}

      {successMsg ? (
        <div
          role="status"
          className="flex items-start gap-2.5 rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-900"
        >
          <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600" aria-hidden="true" />
          <p>{successMsg}</p>
        </div>
      ) : null}

      {step === 0 ? (
        <Card>
          <CardHeader>
            <div>
              <CardTitle>Select Payout Period &amp; Illustrative Deductions</CardTitle>
              <CardDescription>
                Deduction rates below are illustrative mock examples only — not tax or TDS advice.
              </CardDescription>
            </div>
          </CardHeader>
          <CardContent className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div className="space-y-1.5">
              <Label htmlFor="period-label" required>
                Payout Period
              </Label>
              <Input
                id="period-label"
                value={periodLabel}
                onChange={(e) => setPeriodLabel(e.target.value)}
              />
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="deduction-rate" required>
                Illustrative Mock Deduction Rate (%)
              </Label>
              <Input
                id="deduction-rate"
                type="number"
                min={0}
                max={50}
                step="0.5"
                value={deductionRatePercent}
                onChange={(e) =>
                  setDeductionRatePercent(Math.max(0, Number(e.target.value) || 0))
                }
              />
            </div>

            <div className="space-y-1.5 sm:col-span-2">
              <Label htmlFor="batch-notes">Batch Notes (Optional)</Label>
              <Textarea
                id="batch-notes"
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                placeholder="Cycle context or treasury notes..."
              />
            </div>
          </CardContent>
        </Card>
      ) : null}

      {step === 1 ? (
        <Card>
          <CardHeader>
            <div>
              <CardTitle>Select Approved Commissions</CardTitle>
              <CardDescription>
                Only approved commissions for active, KYB-verified partners can be allocated. Ineligible items show explicit reasons.
              </CardDescription>
            </div>
            <Button variant="outline" size="sm" onClick={handleSelectAllEligible}>
              Select All Eligible
            </Button>
          </CardHeader>
          <CardContent className="space-y-3">
            {isLoading ? (
              <Skeleton className="h-48 w-full" />
            ) : (
              candidates.map((c) => {
                const check = validateCommissionEligibility(c);
                const checked = selectedIds.includes(c.commissionId);

                return (
                  <label
                    key={c.commissionId}
                    className={cn(
                      "flex flex-col justify-between gap-3 rounded-xl border p-4 sm:flex-row sm:items-center",
                      check.eligible
                        ? checked
                          ? "border-blue-600 bg-blue-50/50 cursor-pointer"
                          : "border-slate-200 bg-white hover:bg-slate-50 cursor-pointer"
                        : "border-amber-200 bg-amber-50/40 opacity-85"
                    )}
                  >
                    <div className="flex items-start gap-3">
                      <input
                        type="checkbox"
                        checked={checked}
                        disabled={!check.eligible}
                        onChange={() => toggleCommission(c.commissionId)}
                        className="mt-1 h-4 w-4 rounded border-slate-300 text-blue-600"
                      />
                      <div>
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="font-mono text-xs font-semibold text-slate-900">
                            {c.commissionId}
                          </span>
                          <span className="text-sm font-medium text-slate-900">
                            {c.partnerName}
                          </span>
                          <Badge variant={check.eligible ? "success" : "warning"}>
                            {check.eligible ? "Eligible" : "Ineligible"}
                          </Badge>
                        </div>
                        <p className="mt-0.5 text-xs text-slate-500">
                          {c.transactionId} &middot; Account {c.maskedBankAccount} &middot; {c.calculatedDate}
                        </p>
                        {!check.eligible ? (
                          <div className="mt-1.5 flex items-start gap-1.5 text-xs font-medium text-amber-800">
                            <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                            <span>{check.reasons.join(" ")}</span>
                          </div>
                        ) : null}
                      </div>
                    </div>

                    <p className="text-base font-semibold text-slate-900 tabular-nums">
                      {formatCurrency(c.grossAmount)}
                    </p>
                  </label>
                );
              })
            )}
          </CardContent>
        </Card>
      ) : null}

      {step === 2 ? (
        <Card>
          <CardHeader>
            <div>
              <CardTitle>Batch Preview &amp; Validation Summary</CardTitle>
              <CardDescription>
                Period: {periodLabel} &middot; Illustrative deduction rate: {deductionRatePercent}% (example only, not tax advice)
              </CardDescription>
            </div>
          </CardHeader>
          <CardContent className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-5">
            <div className="rounded-lg border border-slate-200 p-4">
              <p className="text-xs text-slate-500">Selected Commissions</p>
              <p className="mt-1 text-xl font-semibold tabular-nums">
                {selectedCandidates.length}
              </p>
            </div>
            <div className="rounded-lg border border-slate-200 p-4">
              <p className="text-xs text-slate-500">Selected Partners</p>
              <p className="mt-1 text-xl font-semibold tabular-nums">
                {partnerCount}
              </p>
            </div>
            <div className="rounded-lg border border-slate-200 p-4">
              <p className="text-xs text-slate-500">Gross Commission</p>
              <p className="mt-1 text-xl font-semibold tabular-nums">
                {formatCurrency(totals.grossPayout)}
              </p>
            </div>
            <div className="rounded-lg border border-slate-200 p-4">
              <p className="text-xs text-slate-500">Mock Deductions</p>
              <p className="mt-1 text-xl font-semibold text-amber-700 tabular-nums">
                {formatCurrency(totals.deductions)}
              </p>
            </div>
            <div className="rounded-lg border border-blue-200 bg-blue-50/70 p-4">
              <p className="text-xs font-medium text-blue-900">Net Payable</p>
              <p className="mt-1 text-xl font-semibold text-blue-700 tabular-nums">
                {formatCurrency(totals.netPayout)}
              </p>
            </div>
          </CardContent>
        </Card>
      ) : null}

      {/* Footer Navigation */}
      <div className="flex flex-col-reverse items-stretch justify-between gap-3 sm:flex-row sm:items-center">
        <p className="text-xs text-slate-500">
          Mock mode: batch allocations are stored in your active browser session only.
        </p>
        <div className="flex flex-wrap items-center justify-end gap-2">
          {step > 0 ? (
            <Button
              variant="outline"
              onClick={() => setStep((s) => s - 1)}
              disabled={createBatchMutation.isPending}
            >
              Previous
            </Button>
          ) : (
            <Button
              variant="outline"
              onClick={() => router.push("/payouts/batches")}
            >
              Cancel
            </Button>
          )}

          {step < WIZARD_STEPS.length - 1 ? (
            <Button
              onClick={() => {
                setErrorMsg(null);
                if (step === 0 && !periodLabel.trim()) {
                  setErrorMsg("Enter a payout period label.");
                  return;
                }
                if (step === 1 && selectedIds.length === 0) {
                  setErrorMsg("Select at least one eligible commission.");
                  return;
                }
                setStep((s) => s + 1);
              }}
            >
              Next
            </Button>
          ) : (
            <>
              <Button
                variant="outline"
                onClick={() => handleSubmit(false)}
                disabled={createBatchMutation.isPending}
              >
                Save Draft
              </Button>
              <Button
                onClick={() => handleSubmit(true)}
                disabled={createBatchMutation.isPending}
              >
                {createBatchMutation.isPending
                  ? "Submitting..."
                  : "Submit for Approval"}
              </Button>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
