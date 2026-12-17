"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ArrowLeft } from "lucide-react";
import { Card, CardContent } from "@/components/ui/card";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import { Skeleton } from "@/components/ui/skeleton";
import {
  useCommissionRuleDetail,
  useUpdateCommissionRule,
} from "../hooks/use-commissions";
import { CommissionRuleForm } from "./commission-rule-form";
import type { CommissionRuleFormValues } from "../schemas/commission.schema";

export function EditCommissionRuleView({ ruleId }: { ruleId: string }) {
  const router = useRouter();
  const { data, isLoading, isError, error } = useCommissionRuleDetail(ruleId);
  const updateMutation = useUpdateCommissionRule(ruleId);
  const [confirmValues, setConfirmValues] =
    useState<CommissionRuleFormValues | null>(null);
  const [feedback, setFeedback] = useState<{
    error: string | null;
    success: string | null;
  }>({ error: null, success: null });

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

  const { rule } = data;

  function performUpdate(values: CommissionRuleFormValues) {
    setFeedback({ error: null, success: null });
    updateMutation.mutate(values, {
      onSuccess: (saved) => {
        setConfirmValues(null);
        setFeedback({
          error: null,
          success: rule.hasHistoricalUsage
            ? `Preserved ${rule.id} v${rule.version} and created ${saved.id} v${saved.version}. Redirecting...`
            : `Updated ${saved.name} in session mock store. Redirecting...`,
        });
        setTimeout(() => {
          router.push(`/commissions/rules/${saved.id}`);
        }, 500);
      },
      onError: (err) => {
        setConfirmValues(null);
        setFeedback({
          error: err instanceof Error ? err.message : "Failed to save rule.",
          success: null,
        });
      },
    });
  }

  return (
    <div className="space-y-6">
      <div>
        <Link
          href={`/commissions/rules/${rule.id}`}
          className="mb-2 inline-flex items-center gap-1.5 text-xs font-medium text-slate-500 hover:text-slate-900"
        >
          <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
          Back to {rule.name}
        </Link>
        <h1 className="text-2xl font-semibold tracking-tight text-slate-900">
          {rule.hasHistoricalUsage
            ? "Create New Rule Version"
            : "Edit Commission Rule"}
        </h1>
        <p className="mt-1 text-sm text-slate-500">
          {rule.id} &middot; Current Version v{rule.version}
        </p>
      </div>

      <CommissionRuleForm
        mode="edit"
        hasHistoricalUsage={rule.hasHistoricalUsage}
        defaultValues={{
          name: rule.name,
          description: rule.description,
          partnerId: rule.partnerId ?? "",
          partnerName: rule.partnerName,
          partnerType: rule.partnerType,
          commissionType: rule.commissionType,
          commissionValue: rule.commissionValue,
          minTransactionAmount: rule.minTransactionAmount,
          maxTransactionAmount: rule.maxTransactionAmount,
          effectiveFrom: rule.effectiveFrom,
          effectiveUntil: rule.effectiveUntil ?? "",
          status: rule.status,
          changeNote: "",
        }}
        isSubmitting={updateMutation.isPending}
        submitError={feedback.error}
        submitSuccess={feedback.success}
        onSubmit={(values) => {
          if (rule.hasHistoricalUsage || rule.status === "active") {
            setConfirmValues(values);
          } else {
            performUpdate(values);
          }
        }}
        onCancel={() => router.push(`/commissions/rules/${rule.id}`)}
      />

      <ConfirmDialog
        open={Boolean(confirmValues)}
        title={
          rule.hasHistoricalUsage
            ? "Create new rule version?"
            : "Confirm active rule update?"
        }
        description={
          rule.hasHistoricalUsage
            ? `Existing calculations will remain tied to ${rule.id} v${rule.version}. A new versioned rule will be created for future calculations.`
            : `Confirm updating active commission rule "${rule.name}".`
        }
        confirmLabel="Confirm & Save"
        variant="primary"
        isLoading={updateMutation.isPending}
        onConfirm={() => {
          if (confirmValues) performUpdate(confirmValues);
        }}
        onCancel={() => setConfirmValues(null)}
      />
    </div>
  );
}
