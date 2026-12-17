"use client";

import { useState } from "react";
import Link from "next/link";
import { useForm, useWatch } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { ArrowLeft, Calculator, Pencil, Plus } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select } from "@/components/ui/select";
import { Skeleton } from "@/components/ui/skeleton";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { Textarea } from "@/components/ui/textarea";
import { formatCurrency } from "@/lib/utils";
import {
  useCreateCommissionRule,
  usePartnerDetail,
  useToggleCommissionRule,
  useUpdateCommissionRule,
} from "../hooks/use-partners";
import {
  commissionRuleFormSchema,
  type CommissionRuleFormValues,
} from "../schemas/partner.schema";
import { calculateCommissionPreview } from "../utils/partner.utils";
import type { PartnerCommissionRule } from "../types/partner.types";

const ILLUSTRATIVE_AMOUNTS = [10000, 25000, 100000];

export function PartnerCommissionsView({ partnerId }: { partnerId: string }) {
  const { data, isLoading, isError, error } = usePartnerDetail(partnerId);
  const createRuleMutation = useCreateCommissionRule(partnerId);
  const updateRuleMutation = useUpdateCommissionRule(partnerId);
  const toggleRuleMutation = useToggleCommissionRule(partnerId);

  const [editingRule, setEditingRule] = useState<PartnerCommissionRule | null>(
    null
  );
  const [pendingSubmitValues, setPendingSubmitValues] =
    useState<CommissionRuleFormValues | null>(null);
  const [sampleAmount, setSampleAmount] = useState(25000);

  const {
    register,
    control,
    reset,
    handleSubmit,
    formState: { errors },
  } = useForm<CommissionRuleFormValues>({
    resolver: zodResolver(commissionRuleFormSchema),
    defaultValues: {
      type: "percentage",
      value: 12,
      effectiveFrom: new Date().toISOString().slice(0, 10),
      effectiveUntil: "",
      status: "active",
      notes: "",
    },
  });

  const watchedType = useWatch({ control, name: "type" }) ?? "percentage";
  const watchedValue = Number(useWatch({ control, name: "value" }) ?? 0);

  if (isLoading) {
    return <Skeleton className="h-96 w-full rounded-xl" />;
  }

  if (isError || !data) {
    return (
      <Card className="border-red-200 bg-red-50/50">
        <CardContent className="p-6 text-sm text-red-800">
          {error instanceof Error ? error.message : "Partner not found."}
        </CardContent>
      </Card>
    );
  }

  const { partner, commissionRules } = data;
  const activeRule = commissionRules.find((r) => r.status === "active");

  function executeSave(values: CommissionRuleFormValues) {
    if (editingRule) {
      updateRuleMutation.mutate(
        { ruleId: editingRule.id, values },
        {
          onSuccess: () => {
            setEditingRule(null);
            setPendingSubmitValues(null);
            reset();
          },
        }
      );
    } else {
      createRuleMutation.mutate(values, {
        onSuccess: () => {
          setPendingSubmitValues(null);
          reset();
        },
      });
    }
  }

  function handleFormSubmit(values: CommissionRuleFormValues) {
    // Require confirmation before replacing or modifying an active rule
    if (activeRule && (values.status === "active" || editingRule?.id === activeRule.id)) {
      setPendingSubmitValues(values);
      return;
    }
    executeSave(values);
  }

  function startEdit(rule: PartnerCommissionRule) {
    if (rule.status === "historical") return;
    setEditingRule(rule);
    reset({
      type: rule.type,
      value: rule.value,
      effectiveFrom: rule.effectiveFrom,
      effectiveUntil: rule.effectiveUntil ?? "",
      status: rule.status,
      notes: rule.notes ?? "",
    });
  }

  return (
    <div className="space-y-6">
      <div>
        <Link
          href={`/partners/${partner.id}`}
          className="mb-2 inline-flex items-center gap-1.5 text-xs font-medium text-slate-500 hover:text-slate-900"
        >
          <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
          Back to {partner.companyName}
        </Link>
        <h1 className="text-2xl font-semibold tracking-tight text-slate-900">
          Commission Configuration
        </h1>
        <p className="mt-1 text-sm text-slate-500">
          Manage partner-specific commission rules for {partner.companyName} ({partner.id}). Historical rules are preserved for auditability.
        </p>
      </div>

      <div className="grid grid-cols-1 gap-6 xl:grid-cols-12">
        {/* Rule Editor Form */}
        <Card className="xl:col-span-7">
          <CardHeader>
            <div>
              <CardTitle>
                {editingRule ? "Edit Commission Rule" : "Create Commission Rule"}
              </CardTitle>
              <CardDescription>
                Activating a new rule archives the previous active rule into historical records.
              </CardDescription>
            </div>
          </CardHeader>
          <CardContent>
            <form
              onSubmit={handleSubmit(handleFormSubmit)}
              noValidate
              className="grid grid-cols-1 gap-4 sm:grid-cols-2"
            >
              <div className="space-y-1.5">
                <Label htmlFor="rule-type" required>
                  Commission Type
                </Label>
                <Select id="rule-type" className="w-full" {...register("type")}>
                  <option value="percentage">Percentage (%)</option>
                  <option value="fixed">Fixed ($ USD)</option>
                </Select>
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="rule-value" required>
                  Commission Value
                </Label>
                <Input
                  id="rule-value"
                  type="number"
                  step="0.01"
                  {...register("value", { valueAsNumber: true })}
                />
                {errors.value ? (
                  <p role="alert" className="text-xs font-medium text-red-600">
                    {errors.value.message}
                  </p>
                ) : null}
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="rule-from" required>
                  Effective From
                </Label>
                <Input id="rule-from" type="date" {...register("effectiveFrom")} />
                {errors.effectiveFrom ? (
                  <p role="alert" className="text-xs font-medium text-red-600">
                    {errors.effectiveFrom.message}
                  </p>
                ) : null}
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="rule-until">Effective Until (Optional)</Label>
                <Input id="rule-until" type="date" {...register("effectiveUntil")} />
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="rule-status" required>
                  Rule Status
                </Label>
                <Select id="rule-status" className="w-full" {...register("status")}>
                  <option value="active">Active</option>
                  <option value="inactive">Inactive</option>
                </Select>
              </div>

              <div className="space-y-1.5 sm:col-span-2">
                <Label htmlFor="rule-notes">Notes</Label>
                <Textarea
                  id="rule-notes"
                  placeholder="Optional justification or contract reference..."
                  {...register("notes")}
                />
              </div>

              <div className="flex items-center justify-end gap-2 sm:col-span-2">
                {editingRule ? (
                  <Button
                    variant="outline"
                    onClick={() => {
                      setEditingRule(null);
                      reset();
                    }}
                  >
                    Cancel Edit
                  </Button>
                ) : null}
                <Button
                  type="submit"
                  disabled={
                    createRuleMutation.isPending || updateRuleMutation.isPending
                  }
                >
                  <Plus className="h-4 w-4" aria-hidden="true" />
                  {editingRule ? "Save Rule Changes" : "Create Rule"}
                </Button>
              </div>
            </form>
          </CardContent>
        </Card>

        {/* Illustrative Preview Calculator */}
        <Card className="xl:col-span-5">
          <CardHeader>
            <div className="flex items-center gap-2">
              <Calculator className="h-4 w-4 text-blue-600" aria-hidden="true" />
              <CardTitle>Illustrative Commission Preview</CardTitle>
            </div>
            <CardDescription>
              Simulated payout preview using illustrative transaction amounts (not live billing).
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="space-y-1.5">
              <Label htmlFor="sample-amount">
                Illustrative Transaction Amount (USD)
              </Label>
              <Input
                id="sample-amount"
                type="number"
                min={0}
                value={sampleAmount}
                onChange={(e) => setSampleAmount(Number(e.target.value) || 0)}
              />
            </div>

            <div className="rounded-lg border border-blue-200 bg-blue-50/70 p-4">
              <p className="text-xs font-medium text-blue-900">
                Estimated Commission on {formatCurrency(sampleAmount)}
              </p>
              <p className="mt-1 text-2xl font-semibold text-blue-700 tabular-nums">
                {formatCurrency(
                  calculateCommissionPreview(
                    sampleAmount,
                    watchedType,
                    watchedValue
                  )
                )}
              </p>
            </div>

            <div className="space-y-2">
              <p className="text-xs font-semibold text-slate-500 uppercase">
                Illustrative Benchmarks
              </p>
              <ul className="divide-y divide-slate-100 text-sm">
                {ILLUSTRATIVE_AMOUNTS.map((amt) => (
                  <li key={amt} className="flex justify-between py-2">
                    <span className="text-slate-600">
                      Transaction {formatCurrency(amt)}
                    </span>
                    <span className="font-semibold text-slate-900 tabular-nums">
                      {formatCurrency(
                        calculateCommissionPreview(
                          amt,
                          watchedType,
                          watchedValue
                        )
                      )}
                    </span>
                  </li>
                ))}
              </ul>
            </div>
          </CardContent>
        </Card>
      </div>

      {/* Commission History Table */}
      <Card>
        <CardHeader>
          <div>
            <CardTitle>Commission History &amp; Rules</CardTitle>
            <CardDescription>
              Historical rules remain visible and immutable.
            </CardDescription>
          </div>
        </CardHeader>
        <CardContent className="px-0 pb-2">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Type</TableHead>
                <TableHead>Value</TableHead>
                <TableHead>Effective Dates</TableHead>
                <TableHead>Status</TableHead>
                <TableHead className="hidden md:table-cell">Notes</TableHead>
                <TableHead className="text-right">Actions</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {commissionRules.map((rule) => (
                <TableRow key={rule.id}>
                  <TableCell className="capitalize font-medium">
                    {rule.type}
                  </TableCell>
                  <TableCell className="font-semibold tabular-nums">
                    {rule.type === "percentage"
                      ? `${rule.value}%`
                      : formatCurrency(rule.value)}
                  </TableCell>
                  <TableCell className="text-slate-600">
                    {rule.effectiveFrom}
                    {rule.effectiveUntil
                      ? ` → ${rule.effectiveUntil}`
                      : " → Ongoing"}
                  </TableCell>
                  <TableCell>
                    <Badge
                      variant={
                        rule.status === "active"
                          ? "success"
                          : rule.status === "historical"
                            ? "outline"
                            : "default"
                      }
                    >
                      {rule.status}
                    </Badge>
                  </TableCell>
                  <TableCell className="hidden max-w-xs truncate text-slate-500 md:table-cell">
                    {rule.notes || "—"}
                  </TableCell>
                  <TableCell className="text-right">
                    {rule.status === "historical" ? (
                      <span className="text-xs text-slate-400">Locked</span>
                    ) : (
                      <div className="inline-flex items-center gap-1.5">
                        <Button
                          variant="ghost"
                          size="sm"
                          onClick={() => startEdit(rule)}
                          aria-label="Edit commission rule"
                        >
                          <Pencil className="h-3.5 w-3.5" aria-hidden="true" />
                        </Button>
                        <Button
                          variant="outline"
                          size="sm"
                          onClick={() =>
                            toggleRuleMutation.mutate({
                              ruleId: rule.id,
                              nextStatus:
                                rule.status === "active"
                                  ? "inactive"
                                  : "active",
                            })
                          }
                        >
                          {rule.status === "active" ? "Deactivate" : "Activate"}
                        </Button>
                      </div>
                    )}
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </CardContent>
      </Card>

      <ConfirmDialog
        open={Boolean(pendingSubmitValues)}
        title="Confirm active commission change?"
        description="Saving this rule will replace the current active commission configuration and move the previous active rule into historical records."
        confirmLabel="Confirm & Save Rule"
        variant="primary"
        isLoading={createRuleMutation.isPending || updateRuleMutation.isPending}
        onConfirm={() => {
          if (pendingSubmitValues) executeSave(pendingSubmitValues);
        }}
        onCancel={() => setPendingSubmitValues(null)}
      />
    </div>
  );
}
