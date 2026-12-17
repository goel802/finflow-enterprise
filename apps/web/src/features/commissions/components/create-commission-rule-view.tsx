"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ArrowLeft } from "lucide-react";
import { useCreateCommissionRule } from "../hooks/use-commissions";
import { CommissionRuleForm } from "./commission-rule-form";
import type { CommissionRuleFormValues } from "../schemas/commission.schema";

export function CreateCommissionRuleView() {
  const router = useRouter();
  const createMutation = useCreateCommissionRule();
  const [feedback, setFeedback] = useState<{
    error: string | null;
    success: string | null;
  }>({ error: null, success: null });

  function handleSubmit(values: CommissionRuleFormValues) {
    setFeedback({ error: null, success: null });
    createMutation.mutate(values, {
      onSuccess: (created) => {
        setFeedback({
          error: null,
          success: `Rule ${created.name} (${created.id}) created in session mock store. Redirecting...`,
        });
        setTimeout(() => {
          router.push(`/commissions/rules/${created.id}`);
        }, 500);
      },
      onError: (err) => {
        setFeedback({
          error: err instanceof Error ? err.message : "Failed to create rule.",
          success: null,
        });
      },
    });
  }

  return (
    <div className="space-y-6">
      <div>
        <Link
          href="/commissions/rules"
          className="mb-2 inline-flex items-center gap-1.5 text-xs font-medium text-slate-500 hover:text-slate-900"
        >
          <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
          Back to Rules
        </Link>
        <h1 className="text-2xl font-semibold tracking-tight text-slate-900">
          Create Commission Rule
        </h1>
        <p className="mt-1 text-sm text-slate-500">
          Configure a new percentage or fixed commission rule.
        </p>
      </div>

      <CommissionRuleForm
        mode="create"
        isSubmitting={createMutation.isPending}
        submitError={feedback.error}
        submitSuccess={feedback.success}
        onSubmit={handleSubmit}
        onCancel={() => router.push("/commissions/rules")}
      />
    </div>
  );
}
