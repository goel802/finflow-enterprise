"use client";

import type { ReactNode } from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { AlertCircle, CheckCircle2, Info } from "lucide-react";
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
import { Select } from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import {
  PARTNER_TIER_LABELS,
  RULE_STATUS_LABELS,
} from "../data/commissions.mock";
import {
  commissionRuleFormSchema,
  type CommissionRuleFormValues,
} from "../schemas/commission.schema";

function Field({
  id,
  label,
  required,
  error,
  children,
}: {
  id: string;
  label: string;
  required?: boolean;
  error?: string;
  children: ReactNode;
}) {
  return (
    <div className="space-y-1.5">
      <Label htmlFor={id} required={required}>
        {label}
      </Label>
      {children}
      {error ? (
        <p role="alert" className="text-xs font-medium text-red-600">
          {error}
        </p>
      ) : null}
    </div>
  );
}

interface CommissionRuleFormProps {
  mode: "create" | "edit";
  hasHistoricalUsage?: boolean;
  defaultValues?: Partial<CommissionRuleFormValues>;
  isSubmitting: boolean;
  submitError?: string | null;
  submitSuccess?: string | null;
  onSubmit: (values: CommissionRuleFormValues) => void;
  onCancel: () => void;
}

const DEFAULT_VALUES: CommissionRuleFormValues = {
  name: "",
  description: "",
  partnerId: "",
  partnerName: "",
  partnerType: "channel",
  commissionType: "percentage",
  commissionValue: 10,
  minTransactionAmount: undefined,
  maxTransactionAmount: undefined,
  effectiveFrom: "2026-12-01",
  effectiveUntil: "",
  status: "draft",
  changeNote: "",
};

export function CommissionRuleForm({
  mode,
  hasHistoricalUsage = false,
  defaultValues,
  isSubmitting,
  submitError,
  submitSuccess,
  onSubmit,
  onCancel,
}: CommissionRuleFormProps) {
  const {
    register,
    handleSubmit,
    formState: { errors },
  } = useForm<CommissionRuleFormValues>({
    resolver: zodResolver(commissionRuleFormSchema),
    defaultValues: { ...DEFAULT_VALUES, ...defaultValues },
  });

  return (
    <form onSubmit={handleSubmit(onSubmit)} noValidate className="space-y-6">
      {hasHistoricalUsage ? (
        <div className="flex items-start gap-3 rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-900">
          <Info className="mt-0.5 h-4 w-4 shrink-0 text-amber-600" aria-hidden="true" />
          <p>
            <strong>Historical Rule Protection:</strong> This rule has already been applied to commission calculations. Saving changes will preserve the existing historical version and create a new versioned rule for future calculations.
          </p>
        </div>
      ) : null}

      {submitError ? (
        <div
          role="alert"
          className="flex items-start gap-3 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-800"
        >
          <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-red-600" aria-hidden="true" />
          <p>{submitError}</p>
        </div>
      ) : null}

      {submitSuccess ? (
        <div
          role="status"
          className="flex items-start gap-3 rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-900"
        >
          <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600" aria-hidden="true" />
          <p>{submitSuccess}</p>
        </div>
      ) : null}

      <Card>
        <CardHeader>
          <div>
            <CardTitle>Rule Definition &amp; Partner Scope</CardTitle>
            <CardDescription>
              Specify the rule name, target partner or tier, and operational status.
            </CardDescription>
          </div>
        </CardHeader>
        <CardContent className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <Field id="name" label="Rule Name" required error={errors.name?.message}>
            <Input id="name" placeholder="e.g. Strategic Tier Revenue Share" {...register("name")} />
          </Field>

          <Field id="status" label="Status" required error={errors.status?.message}>
            <Select id="status" className="w-full" {...register("status")}>
              {Object.entries(RULE_STATUS_LABELS).map(([val, lbl]) => (
                <option key={val} value={val}>
                  {lbl}
                </option>
              ))}
            </Select>
          </Field>

          <Field id="partnerName" label="Partner Name / Scope" required error={errors.partnerName?.message}>
            <Input id="partnerName" placeholder="e.g. Vanguard Advisory Group" {...register("partnerName")} />
          </Field>

          <Field id="partnerId" label="Partner ID (Optional)" error={errors.partnerId?.message}>
            <Input id="partnerId" placeholder="e.g. PRT-2001" {...register("partnerId")} />
          </Field>

          <Field id="partnerType" label="Partner Type" required error={errors.partnerType?.message}>
            <Select id="partnerType" className="w-full" {...register("partnerType")}>
              {Object.entries(PARTNER_TIER_LABELS).map(([val, lbl]) => (
                <option key={val} value={val}>
                  {lbl}
                </option>
              ))}
            </Select>
          </Field>

          <div className="sm:col-span-2">
            <Field id="description" label="Description" required error={errors.description?.message}>
              <Textarea
                id="description"
                placeholder="Describe eligibility criteria and business purpose..."
                {...register("description")}
              />
            </Field>
          </div>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <div>
            <CardTitle>Rate, Thresholds &amp; Effective Dates</CardTitle>
            <CardDescription>
              Configure percentage or fixed payout amounts and optional transaction bounds.
            </CardDescription>
          </div>
        </CardHeader>
        <CardContent className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <Field id="commissionType" label="Commission Type" required error={errors.commissionType?.message}>
            <Select id="commissionType" className="w-full" {...register("commissionType")}>
              <option value="percentage">Percentage (%)</option>
              <option value="fixed">Fixed ($ USD)</option>
            </Select>
          </Field>

          <Field id="commissionValue" label="Commission Value" required error={errors.commissionValue?.message}>
            <Input
              id="commissionValue"
              type="number"
              step="0.01"
              {...register("commissionValue", { valueAsNumber: true })}
            />
          </Field>

          <Field id="minTransactionAmount" label="Minimum Transaction Amount (Optional)" error={errors.minTransactionAmount?.message}>
            <Input
              id="minTransactionAmount"
              type="number"
              step="0.01"
              {...register("minTransactionAmount", {
                setValueAs: (v: string) => (v === "" ? undefined : Number(v)),
              })}
            />
          </Field>

          <Field id="maxTransactionAmount" label="Maximum Transaction Amount (Optional)" error={errors.maxTransactionAmount?.message}>
            <Input
              id="maxTransactionAmount"
              type="number"
              step="0.01"
              {...register("maxTransactionAmount", {
                setValueAs: (v: string) => (v === "" ? undefined : Number(v)),
              })}
            />
          </Field>

          <Field id="effectiveFrom" label="Effective From" required error={errors.effectiveFrom?.message}>
            <Input id="effectiveFrom" type="date" {...register("effectiveFrom")} />
          </Field>

          <Field id="effectiveUntil" label="Effective Until (Optional)" error={errors.effectiveUntil?.message}>
            <Input id="effectiveUntil" type="date" {...register("effectiveUntil")} />
          </Field>

          {mode === "edit" ? (
            <div className="sm:col-span-2">
              <Field id="changeNote" label="Version Change Note" error={errors.changeNote?.message}>
                <Input
                  id="changeNote"
                  placeholder="Reason for updating or superseding this rule..."
                  {...register("changeNote")}
                />
              </Field>
            </div>
          ) : null}
        </CardContent>
      </Card>

      <div className="flex flex-col-reverse items-stretch justify-between gap-3 sm:flex-row sm:items-center">
        <p className="text-xs text-slate-500">
          Mock mode: rule versions are stored in your browser session only.
        </p>
        <div className="flex items-center justify-end gap-2.5">
          <Button variant="outline" onClick={onCancel} disabled={isSubmitting}>
            Cancel
          </Button>
          <Button type="submit" disabled={isSubmitting}>
            {isSubmitting
              ? "Saving..."
              : mode === "create"
                ? "Create Rule"
                : hasHistoricalUsage
                  ? "Save as New Version"
                  : "Save Changes"}
          </Button>
        </div>
      </div>
    </form>
  );
}
