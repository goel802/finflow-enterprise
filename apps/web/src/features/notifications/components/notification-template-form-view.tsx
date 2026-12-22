"use client";

import * as React from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { ArrowLeft, Info, Save } from "lucide-react";
import {
  useCreateNotificationTemplate,
  useNotificationTemplateDetail,
  useUpdateNotificationTemplate,
} from "../hooks/use-notifications";
import { NOTIFICATION_CATEGORY_LABELS } from "../data/notifications.mock";
import {
  notificationTemplateSchema,
  type NotificationTemplateValues,
} from "../schemas/notifications.schema";
import {
  extractTemplateVariables,
  interpolateTemplate,
} from "../utils/template-interpolation";
import { NotificationsNav } from "./notifications-nav";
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
import { Select } from "@/components/ui/select";
import { Skeleton } from "@/components/ui/skeleton";
import { Textarea } from "@/components/ui/textarea";

const SAMPLE_PREVIEW_VALUES: Record<string, string> = {
  recipientName: "Elena Vance",
  batchId: "PAY-BATCH-2026-12",
  amount: "$48,250.00",
  partnerCount: "14",
  eventTitle: "MFA Enforcement Verified",
  tenantName: "Acme Global Corp",
  timestamp: "2026-12-18 08:00 UTC",
  invoiceId: "INV-2026-014",
  daysOverdue: "15",
  customerName: "Northstar Logistics",
  outstandingAmount: "$12,400.00",
  paymentId: "TXN-2026-019",
  statementRef: "STMT-904",
  partnerName: "Apex Channel Advisors",
  partnerId: "PRT-004",
  inviteeEmail: "daniel.kim@finflow.io",
  inviteeName: "Daniel Kim",
  roleName: "Operations Analyst",
  actorName: "Elena Vance",
};

interface NotificationTemplateFormViewProps {
  mode: "create" | "edit";
  templateId?: string;
}

export function NotificationTemplateFormView({
  mode,
  templateId,
}: NotificationTemplateFormViewProps) {
  const router = useRouter();
  const { data: existing, isLoading } = useNotificationTemplateDetail(
    templateId ?? "",
  );
  const createTemplate = useCreateNotificationTemplate();
  const updateTemplate = useUpdateNotificationTemplate(templateId ?? "");
  const [errorMsg, setErrorMsg] = React.useState<string | null>(null);

  const {
    register,
    watch,
    handleSubmit,
    reset,
    formState: { errors },
  } = useForm<NotificationTemplateValues>({
    resolver: zodResolver(notificationTemplateSchema),
    defaultValues: {
      name: "",
      category: "payouts",
      subject: "",
      body: "",
      isActive: true,
    },
  });

  React.useEffect(() => {
    if (mode === "edit" && existing) {
      reset({
        name: existing.name,
        category: existing.category,
        subject: existing.subject,
        body: existing.body,
        isActive: existing.isActive,
      });
    }
  }, [mode, existing, reset]);

  if (mode === "edit" && isLoading) {
    return <Skeleton className="h-96 w-full" />;
  }

  if (mode === "edit" && !existing) {
    return (
      <Card>
        <CardContent className="p-8 text-center">
          <p className="text-sm font-medium text-slate-900">
            Template not found.
          </p>
          <Link
            href="/notifications/templates"
            className="mt-3 inline-flex items-center gap-1.5 text-sm font-medium text-blue-600 hover:underline"
          >
            <ArrowLeft className="h-4 w-4" />
            Back to Templates
          </Link>
        </CardContent>
      </Card>
    );
  }

  const subjectValue = watch("subject") ?? "";
  const bodyValue = watch("body") ?? "";
  const detectedVars = Array.from(
    new Set([
      ...extractTemplateVariables(subjectValue),
      ...extractTemplateVariables(bodyValue),
    ]),
  );

  const previewSubject = interpolateTemplate(
    subjectValue,
    SAMPLE_PREVIEW_VALUES,
  );
  const previewBody = interpolateTemplate(bodyValue, SAMPLE_PREVIEW_VALUES);

  const onSubmit = (values: NotificationTemplateValues) => {
    setErrorMsg(null);
    if (mode === "create") {
      createTemplate.mutate(values, {
        onSuccess: () => router.push("/notifications/templates"),
        onError: (err) =>
          setErrorMsg(
            err instanceof Error ? err.message : "Failed to create template.",
          ),
      });
      return;
    }

    updateTemplate.mutate(values, {
      onSuccess: () => router.push("/notifications/templates"),
      onError: (err) =>
        setErrorMsg(
          err instanceof Error ? err.message : "Failed to update template.",
        ),
    });
  };

  const isPending = createTemplate.isPending || updateTemplate.isPending;

  return (
    <div className="space-y-6">
      <div>
        <Link
          href="/notifications/templates"
          className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-500 hover:text-slate-800"
        >
          <ArrowLeft className="h-3.5 w-3.5" />
          Back to Templates
        </Link>
        <div className="mt-2 flex flex-wrap items-center gap-3">
          <h1 className="text-2xl font-semibold tracking-tight text-slate-900">
            {mode === "create"
              ? "Create Notification Template"
              : `Edit ${existing?.name ?? "Template"}`}
          </h1>
          {existing && <Badge variant="primary">v{existing.version}</Badge>}
        </div>
      </div>

      <NotificationsNav />

      <div className="flex items-start gap-2.5 rounded-lg border border-blue-200 bg-blue-50/70 px-4 py-3 text-xs text-blue-900">
        <Info className="mt-0.5 h-4 w-4 shrink-0 text-blue-600" />
        <span>
          <strong>Plain-Text Interpolation:</strong> Use{" "}
          <code>{"{{variableName}}"}</code> tokens. HTML and scripts are never
          executed in previews.
        </span>
      </div>

      {errorMsg && (
        <div
          role="alert"
          className="rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-900"
        >
          {errorMsg}
        </div>
      )}

      <div className="grid gap-6 lg:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle>Template Editor</CardTitle>
            <CardDescription>
              Configure subject, message body, and active state.
            </CardDescription>
          </CardHeader>
          <CardContent>
            <form onSubmit={handleSubmit(onSubmit)} className="space-y-4">
              <div className="space-y-1.5">
                <Label htmlFor="tpl-name" required>
                  Template Name
                </Label>
                <Input
                  id="tpl-name"
                  placeholder="e.g. Payout Approval Reminder"
                  {...register("name")}
                />
                {errors.name && (
                  <p className="text-xs text-red-600">{errors.name.message}</p>
                )}
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="tpl-cat" required>
                  Event Category
                </Label>
                <Select id="tpl-cat" {...register("category")}>
                  {Object.entries(NOTIFICATION_CATEGORY_LABELS).map(
                    ([k, label]) => (
                      <option key={k} value={k}>
                        {label}
                      </option>
                    ),
                  )}
                </Select>
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="tpl-sub" required>
                  Subject
                </Label>
                <Input
                  id="tpl-sub"
                  placeholder="[FinFlow] Approval needed for {{batchId}}"
                  {...register("subject")}
                />
                {errors.subject && (
                  <p className="text-xs text-red-600">
                    {errors.subject.message}
                  </p>
                )}
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="tpl-body" required>
                  Message Body
                </Label>
                <Textarea
                  id="tpl-body"
                  rows={5}
                  placeholder="Hello {{recipientName}}, payout batch {{batchId}}..."
                  {...register("body")}
                />
                {errors.body && (
                  <p className="text-xs text-red-600">{errors.body.message}</p>
                )}
              </div>

              <label className="flex items-center gap-2.5 text-sm cursor-pointer">
                <input
                  type="checkbox"
                  className="h-4 w-4 rounded border-slate-300 text-blue-600"
                  {...register("isActive")}
                />
                <span>Template is active for simulated notifications</span>
              </label>

              <div className="flex justify-end gap-2 border-t border-slate-100 pt-4">
                <Link
                  href="/notifications/templates"
                  className="inline-flex h-10 items-center justify-center rounded-lg border border-slate-300 bg-white px-4 text-sm font-medium text-slate-700 hover:bg-slate-50"
                >
                  Cancel
                </Link>
                <Button type="submit" disabled={isPending}>
                  <Save className="h-4 w-4" />
                  {isPending ? "Saving..." : "Save Template"}
                </Button>
              </div>
            </form>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>Live Plain-Text Preview</CardTitle>
            <CardDescription>
              Rendered using sample FinFlow mock placeholders.
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            <div>
              <p className="text-xs font-medium text-slate-500">
                Detected Placeholders
              </p>
              <div className="mt-1.5 flex flex-wrap gap-1.5">
                {detectedVars.length === 0 ? (
                  <span className="text-xs text-slate-400">
                    None detected yet
                  </span>
                ) : (
                  detectedVars.map((v) => (
                    <span
                      key={v}
                      className="rounded bg-blue-50 px-2 py-0.5 font-mono text-xs text-blue-700"
                    >
                      {`{{${v}}}`}
                    </span>
                  ))
                )}
              </div>
            </div>

            <div className="rounded-lg border border-slate-200 bg-slate-50 p-4 space-y-2">
              <p className="text-xs font-medium uppercase tracking-wider text-slate-400">
                Subject Preview
              </p>
              <p className="text-sm font-semibold text-slate-900">
                {previewSubject || "Subject preview will appear here..."}
              </p>
              <p className="pt-2 text-xs font-medium uppercase tracking-wider text-slate-400">
                Body Preview
              </p>
              <p className="whitespace-pre-wrap text-sm text-slate-700">
                {previewBody || "Message body preview will appear here..."}
              </p>
            </div>
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
