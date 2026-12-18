"use client";

import * as React from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { Info, RotateCcw, Save } from "lucide-react";
import {
  useSettingsBundle,
  useUpdateFinancialPreferences,
  useUpdateGeneralPreferences,
  useUpdateNotificationPreferences,
  useUpdateOrganizationProfile,
  useUpdateSecuritySettings,
} from "../hooks/use-settings";
import {
  financialPreferencesSchema,
  generalPreferencesSchema,
  notificationPreferencesSchema,
  organizationProfileSchema,
  securitySettingsSchema,
  type FinancialPreferencesValues,
  type GeneralPreferencesValues,
  type NotificationPreferencesValues,
  type OrganizationProfileValues,
  type SecuritySettingsValues,
} from "../schemas/settings.schema";
import { SettingsNav } from "./settings-nav";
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

function SettingsShell({
  title,
  description,
  children,
}: {
  title: string;
  description: string;
  children: React.ReactNode;
}) {
  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight text-slate-900">
          {title}
        </h1>
        <p className="mt-1 text-sm text-slate-500">{description}</p>
      </div>
      <SettingsNav />
      <div className="flex items-start gap-2.5 rounded-lg border border-blue-200 bg-blue-50/70 px-4 py-3 text-xs text-blue-900">
        <Info className="mt-0.5 h-4 w-4 shrink-0 text-blue-600" />
        <span>
          <strong>Simulated Configuration:</strong> Saving updates session
          memory and logs a mock audit event. No backend persistence or real
          authentication/2FA changes occur.
        </span>
      </div>
      {children}
    </div>
  );
}

export function OrganizationSettingsView() {
  const { data, isLoading } = useSettingsBundle();
  const update = useUpdateOrganizationProfile();
  const [feedback, setFeedback] = React.useState<string | null>(null);

  const {
    register,
    handleSubmit,
    reset,
    formState: { errors, isDirty },
  } = useForm<OrganizationProfileValues>({
    resolver: zodResolver(organizationProfileSchema),
  });

  React.useEffect(() => {
    if (data) reset(data.organization);
  }, [data, reset]);

  if (isLoading || !data) return <Skeleton className="h-72 w-full" />;

  return (
    <SettingsShell
      title="Organization Profile"
      description={`Tenant ${data.organization.tenantId} • ${data.organization.planName}`}
    >
      {feedback && (
        <div
          role="status"
          className="rounded-lg border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-900"
        >
          {feedback}
        </div>
      )}
      <Card>
        <CardHeader>
          <CardTitle>Company & Contact Details</CardTitle>
          <CardDescription>
            Primary legal entity and support contact metadata.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <form
            onSubmit={handleSubmit((values) => {
              setFeedback(null);
              update.mutate(values, {
                onSuccess: () =>
                  setFeedback(
                    "Organization profile saved in session memory (simulated).",
                  ),
              });
            })}
            className="space-y-4"
          >
            <div className="grid gap-4 sm:grid-cols-2">
              <div className="space-y-1.5">
                <Label htmlFor="org-name" required>
                  Organization Name
                </Label>
                <Input id="org-name" {...register("organizationName")} />
                {errors.organizationName && (
                  <p className="text-xs text-red-600">
                    {errors.organizationName.message}
                  </p>
                )}
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="legal-name" required>
                  Legal Entity Name
                </Label>
                <Input id="legal-name" {...register("legalEntityName")} />
                {errors.legalEntityName && (
                  <p className="text-xs text-red-600">
                    {errors.legalEntityName.message}
                  </p>
                )}
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="primary-email" required>
                  Primary Email
                </Label>
                <Input
                  id="primary-email"
                  type="email"
                  {...register("primaryEmail")}
                />
                {errors.primaryEmail && (
                  <p className="text-xs text-red-600">
                    {errors.primaryEmail.message}
                  </p>
                )}
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="support-phone" required>
                  Support Phone
                </Label>
                <Input id="support-phone" {...register("supportPhone")} />
                {errors.supportPhone && (
                  <p className="text-xs text-red-600">
                    {errors.supportPhone.message}
                  </p>
                )}
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="hq-country" required>
                  Headquarters Country
                </Label>
                <Input id="hq-country" {...register("headquartersCountry")} />
                {errors.headquartersCountry && (
                  <p className="text-xs text-red-600">
                    {errors.headquartersCountry.message}
                  </p>
                )}
              </div>
            </div>
            <div className="flex items-center justify-between border-t border-slate-100 pt-4">
              <span className="text-xs text-slate-500">
                {isDirty ? "You have unsaved changes." : "All changes saved."}
              </span>
              <div className="flex items-center gap-2">
                <Button
                  type="button"
                  variant="outline"
                  disabled={!isDirty}
                  onClick={() => reset(data.organization)}
                >
                  <RotateCcw className="h-4 w-4" />
                  Cancel
                </Button>
                <Button type="submit" disabled={!isDirty || update.isPending}>
                  <Save className="h-4 w-4" />
                  Save Changes
                </Button>
              </div>
            </div>
          </form>
        </CardContent>
      </Card>
    </SettingsShell>
  );
}

export function GeneralSettingsView() {
  const { data, isLoading } = useSettingsBundle();
  const update = useUpdateGeneralPreferences();
  const [feedback, setFeedback] = React.useState<string | null>(null);

  const {
    register,
    handleSubmit,
    reset,
    formState: { isDirty },
  } = useForm<GeneralPreferencesValues>({
    resolver: zodResolver(generalPreferencesSchema),
  });

  React.useEffect(() => {
    if (data) reset(data.general);
  }, [data, reset]);

  if (isLoading || !data) return <Skeleton className="h-72 w-full" />;

  return (
    <SettingsShell
      title="General Preferences"
      description="Configure default locale, timezone, date format, and table density."
    >
      {feedback && (
        <div
          role="status"
          className="rounded-lg border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-900"
        >
          {feedback}
        </div>
      )}
      <Card>
        <CardHeader>
          <CardTitle>Localization & Display</CardTitle>
        </CardHeader>
        <CardContent>
          <form
            onSubmit={handleSubmit((values) => {
              setFeedback(null);
              update.mutate(values, {
                onSuccess: () =>
                  setFeedback(
                    "General preferences saved in session memory (simulated).",
                  ),
              });
            })}
            className="space-y-4"
          >
            <div className="grid gap-4 sm:grid-cols-2">
              <div className="space-y-1.5">
                <Label htmlFor="gen-lang">Default Language</Label>
                <Select id="gen-lang" {...register("defaultLanguage")}>
                  <option value="en-US">English (US)</option>
                  <option value="en-GB">English (UK)</option>
                  <option value="de-DE">German (DE)</option>
                </Select>
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="gen-tz">Timezone</Label>
                <Select id="gen-tz" {...register("timezone")}>
                  <option value="America/New_York">America/New_York</option>
                  <option value="UTC">UTC</option>
                  <option value="Europe/London">Europe/London</option>
                  <option value="Asia/Kolkata">Asia/Kolkata</option>
                </Select>
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="gen-df">Date Format</Label>
                <Select id="gen-df" {...register("dateFormat")}>
                  <option value="YYYY-MM-DD">YYYY-MM-DD</option>
                  <option value="MM/DD/YYYY">MM/DD/YYYY</option>
                  <option value="DD/MM/YYYY">DD/MM/YYYY</option>
                </Select>
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="gen-ps">Default Table Page Size</Label>
                <Select
                  id="gen-ps"
                  {...register("defaultPageSize", { valueAsNumber: true })}
                >
                  <option value={10}>10 rows</option>
                  <option value={25}>25 rows</option>
                  <option value={50}>50 rows</option>
                </Select>
              </div>
            </div>
            <div className="flex items-center justify-between border-t border-slate-100 pt-4">
              <span className="text-xs text-slate-500">
                {isDirty ? "You have unsaved changes." : "All changes saved."}
              </span>
              <div className="flex items-center gap-2">
                <Button
                  type="button"
                  variant="outline"
                  disabled={!isDirty}
                  onClick={() => reset(data.general)}
                >
                  Cancel
                </Button>
                <Button type="submit" disabled={!isDirty || update.isPending}>
                  <Save className="h-4 w-4" />
                  Save Preferences
                </Button>
              </div>
            </div>
          </form>
        </CardContent>
      </Card>
    </SettingsShell>
  );
}

export function SecuritySettingsView() {
  const { data, isLoading } = useSettingsBundle();
  const update = useUpdateSecuritySettings();
  const [pendingValues, setPendingValues] =
    React.useState<SecuritySettingsValues | null>(null);
  const [feedback, setFeedback] = React.useState<string | null>(null);

  const {
    register,
    handleSubmit,
    reset,
    formState: { errors, isDirty },
  } = useForm<SecuritySettingsValues>({
    resolver: zodResolver(securitySettingsSchema),
  });

  React.useEffect(() => {
    if (data) reset(data.security);
  }, [data, reset]);

  if (isLoading || !data) return <Skeleton className="h-72 w-full" />;

  return (
    <SettingsShell
      title="Security Settings (Simulated)"
      description="Simulated MFA policy, idle session timeout, SAML SSO metadata, and IP allowlist."
    >
      {feedback && (
        <div
          role="status"
          className="rounded-lg border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-900"
        >
          {feedback}
        </div>
      )}
      <Card>
        <CardHeader>
          <CardTitle>Authentication & Access Policies</CardTitle>
          <CardDescription>
            Real password changes, 2FA enrollment, and session invalidation are
            not performed in this frontend-only phase.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <form
            onSubmit={handleSubmit((values) => setPendingValues(values))}
            className="space-y-4"
          >
            <div className="grid gap-4 sm:grid-cols-2">
              <div className="space-y-1.5">
                <Label htmlFor="sec-timeout" required>
                  Idle Session Timeout (minutes)
                </Label>
                <Input
                  id="sec-timeout"
                  type="number"
                  {...register("sessionTimeoutMinutes", {
                    valueAsNumber: true,
                  })}
                />
                {errors.sessionTimeoutMinutes && (
                  <p className="text-xs text-red-600">
                    {errors.sessionTimeoutMinutes.message}
                  </p>
                )}
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="sec-sso-label">SSO Provider Label</Label>
                <Input id="sec-sso-label" {...register("ssoProviderLabel")} />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="sec-sso-domain">SSO Domain</Label>
                <Input id="sec-sso-domain" {...register("ssoDomain")} />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="sec-cidr">IP Allowlist CIDR</Label>
                <Input id="sec-cidr" {...register("ipAllowlistCidr")} />
              </div>
            </div>

            <div className="space-y-3">
              <label className="flex items-center gap-3 rounded-lg border border-slate-200 bg-slate-50 p-3 text-sm cursor-pointer">
                <input
                  type="checkbox"
                  className="h-4 w-4 rounded border-slate-300 text-blue-600"
                  {...register("enforceMfa")}
                />
                <span>Enforce MFA for all workspace members (simulated)</span>
              </label>
              <label className="flex items-center gap-3 rounded-lg border border-slate-200 bg-slate-50 p-3 text-sm cursor-pointer">
                <input
                  type="checkbox"
                  className="h-4 w-4 rounded border-slate-300 text-blue-600"
                  {...register("ssoEnabled")}
                />
                <span>Enable SAML 2.0 / OIDC Single Sign-On (simulated)</span>
              </label>
              <label className="flex items-center gap-3 rounded-lg border border-slate-200 bg-slate-50 p-3 text-sm cursor-pointer">
                <input
                  type="checkbox"
                  className="h-4 w-4 rounded border-slate-300 text-blue-600"
                  {...register("ipAllowlistEnabled")}
                />
                <span>Restrict access to allowlisted CIDR ranges (simulated)</span>
              </label>
            </div>

            <div className="flex items-center justify-between border-t border-slate-100 pt-4">
              <span className="text-xs text-slate-500">
                {isDirty ? "You have unsaved changes." : "All changes saved."}
              </span>
              <div className="flex items-center gap-2">
                <Button
                  type="button"
                  variant="outline"
                  disabled={!isDirty}
                  onClick={() => reset(data.security)}
                >
                  Cancel
                </Button>
                <Button type="submit" disabled={!isDirty || update.isPending}>
                  <Save className="h-4 w-4" />
                  Save Security Policy
                </Button>
              </div>
            </div>
          </form>
        </CardContent>
      </Card>

      <ConfirmDialog
        open={Boolean(pendingValues)}
        title="Confirm Security Policy Change"
        description="Updating security policies affects simulated authentication rules across the workspace."
        confirmLabel="Apply Policy"
        variant="primary"
        isLoading={update.isPending}
        onConfirm={() => {
          if (!pendingValues) return;
          update.mutate(pendingValues, {
            onSuccess: () => {
              setPendingValues(null);
              setFeedback(
                "Simulated security settings updated in session memory.",
              );
            },
          });
        }}
        onCancel={() => setPendingValues(null)}
      />
    </SettingsShell>
  );
}

export function NotificationsSettingsView() {
  const { data, isLoading } = useSettingsBundle();
  const update = useUpdateNotificationPreferences();
  const [feedback, setFeedback] = React.useState<string | null>(null);

  const {
    register,
    handleSubmit,
    reset,
    formState: { errors, isDirty },
  } = useForm<NotificationPreferencesValues>({
    resolver: zodResolver(notificationPreferencesSchema),
  });

  React.useEffect(() => {
    if (data) reset(data.notifications);
  }, [data, reset]);

  if (isLoading || !data) return <Skeleton className="h-72 w-full" />;

  return (
    <SettingsShell
      title="Notification Preferences"
      description="Configure simulated operational alerts and executive digest routing."
    >
      {feedback && (
        <div
          role="status"
          className="rounded-lg border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-900"
        >
          {feedback}
        </div>
      )}
      <Card>
        <CardHeader>
          <CardTitle>Alert Channels</CardTitle>
        </CardHeader>
        <CardContent>
          <form
            onSubmit={handleSubmit((values) => {
              setFeedback(null);
              update.mutate(values, {
                onSuccess: () =>
                  setFeedback(
                    "Notification preferences saved in session memory (simulated).",
                  ),
              });
            })}
            className="space-y-4"
          >
            <div className="space-y-2.5">
              <label className="flex items-center gap-3 rounded-lg border border-slate-200 p-3 text-sm cursor-pointer">
                <input
                  type="checkbox"
                  className="h-4 w-4 rounded border-slate-300 text-blue-600"
                  {...register("payoutApprovalAlerts")}
                />
                <span>Payout batch approval & failure alerts</span>
              </label>
              <label className="flex items-center gap-3 rounded-lg border border-slate-200 p-3 text-sm cursor-pointer">
                <input
                  type="checkbox"
                  className="h-4 w-4 rounded border-slate-300 text-blue-600"
                  {...register("failedPaymentAlerts")}
                />
                <span>Failed incoming customer payment alerts</span>
              </label>
              <label className="flex items-center gap-3 rounded-lg border border-slate-200 p-3 text-sm cursor-pointer">
                <input
                  type="checkbox"
                  className="h-4 w-4 rounded border-slate-300 text-blue-600"
                  {...register("invoiceOverdueAlerts")}
                />
                <span>Overdue invoice escalation alerts</span>
              </label>
              <label className="flex items-center gap-3 rounded-lg border border-slate-200 p-3 text-sm cursor-pointer">
                <input
                  type="checkbox"
                  className="h-4 w-4 rounded border-slate-300 text-blue-600"
                  {...register("roleChangeAlerts")}
                />
                <span>RBAC role & permission change alerts</span>
              </label>
              <label className="flex items-center gap-3 rounded-lg border border-slate-200 p-3 text-sm cursor-pointer">
                <input
                  type="checkbox"
                  className="h-4 w-4 rounded border-slate-300 text-blue-600"
                  {...register("weeklyExecutiveDigest")}
                />
                <span>Weekly executive summary digest (simulated)</span>
              </label>
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="notif-email" required>
                Digest Recipient Email
              </Label>
              <Input
                id="notif-email"
                type="email"
                {...register("digestRecipientEmail")}
              />
              {errors.digestRecipientEmail && (
                <p className="text-xs text-red-600">
                  {errors.digestRecipientEmail.message}
                </p>
              )}
            </div>

            <div className="flex items-center justify-between border-t border-slate-100 pt-4">
              <span className="text-xs text-slate-500">
                {isDirty ? "You have unsaved changes." : "All changes saved."}
              </span>
              <div className="flex items-center gap-2">
                <Button
                  type="button"
                  variant="outline"
                  disabled={!isDirty}
                  onClick={() => reset(data.notifications)}
                >
                  Cancel
                </Button>
                <Button type="submit" disabled={!isDirty || update.isPending}>
                  <Save className="h-4 w-4" />
                  Save Preferences
                </Button>
              </div>
            </div>
          </form>
        </CardContent>
      </Card>
    </SettingsShell>
  );
}

export function FinancialSettingsView() {
  const { data, isLoading } = useSettingsBundle();
  const update = useUpdateFinancialPreferences();
  const [pendingValues, setPendingValues] =
    React.useState<FinancialPreferencesValues | null>(null);
  const [feedback, setFeedback] = React.useState<string | null>(null);

  const {
    register,
    handleSubmit,
    reset,
    formState: { errors, isDirty },
  } = useForm<FinancialPreferencesValues>({
    resolver: zodResolver(financialPreferencesSchema),
  });

  React.useEffect(() => {
    if (data) reset(data.financial);
  }, [data, reset]);

  if (isLoading || !data) return <Skeleton className="h-72 w-full" />;

  return (
    <SettingsShell
      title="Financial Preferences"
      description="Configure base currency, fiscal year, payout approval controls, and webhook endpoints."
    >
      {feedback && (
        <div
          role="status"
          className="rounded-lg border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-900"
        >
          {feedback}
        </div>
      )}
      <Card>
        <CardHeader>
          <CardTitle>Accounting & Payout Controls</CardTitle>
        </CardHeader>
        <CardContent>
          <form
            onSubmit={handleSubmit((values) => setPendingValues(values))}
            className="space-y-4"
          >
            <div className="grid gap-4 sm:grid-cols-2">
              <div className="space-y-1.5">
                <Label htmlFor="fin-curr">Default Currency</Label>
                <Select id="fin-curr" {...register("defaultCurrency")}>
                  <option value="USD">USD</option>
                  <option value="EUR">EUR</option>
                  <option value="GBP">GBP</option>
                </Select>
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="fin-fy">Fiscal Year Start Month</Label>
                <Select id="fin-fy" {...register("fiscalYearStartMonth")}>
                  <option value="January">January</option>
                  <option value="April">April</option>
                  <option value="July">July</option>
                  <option value="October">October</option>
                </Select>
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="fin-terms" required>
                  Default Invoice Terms (days)
                </Label>
                <Input
                  id="fin-terms"
                  type="number"
                  {...register("defaultInvoiceTermsDays", {
                    valueAsNumber: true,
                  })}
                />
                {errors.defaultInvoiceTermsDays && (
                  <p className="text-xs text-red-600">
                    {errors.defaultInvoiceTermsDays.message}
                  </p>
                )}
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="fin-thresh" required>
                  Payout Approval Threshold (USD)
                </Label>
                <Input
                  id="fin-thresh"
                  type="number"
                  {...register("payoutApprovalThresholdUsd", {
                    valueAsNumber: true,
                  })}
                />
                {errors.payoutApprovalThresholdUsd && (
                  <p className="text-xs text-red-600">
                    {errors.payoutApprovalThresholdUsd.message}
                  </p>
                )}
              </div>
              <div className="space-y-1.5 sm:col-span-2">
                <Label htmlFor="fin-webhook" required>
                  Webhook Endpoint URL
                </Label>
                <Input id="fin-webhook" {...register("webhookEndpointUrl")} />
                {errors.webhookEndpointUrl && (
                  <p className="text-xs text-red-600">
                    {errors.webhookEndpointUrl.message}
                  </p>
                )}
              </div>
              <div className="space-y-1.5 sm:col-span-2">
                <Label htmlFor="fin-secret">
                  Webhook Signing Secret (Masked)
                </Label>
                <Input
                  id="fin-secret"
                  value={data.financial.maskedWebhookSecret}
                  readOnly
                  disabled
                  className="font-mono"
                />
              </div>
            </div>

            <label className="flex items-center gap-3 rounded-lg border border-slate-200 bg-slate-50 p-3 text-sm cursor-pointer">
              <input
                type="checkbox"
                className="h-4 w-4 rounded border-slate-300 text-blue-600"
                {...register("dualPayoutApprovalRequired")}
              />
              <span>
                Require dual approval for payout batches above threshold
              </span>
            </label>

            <div className="flex items-center justify-between border-t border-slate-100 pt-4">
              <span className="text-xs text-slate-500">
                {isDirty ? "You have unsaved changes." : "All changes saved."}
              </span>
              <div className="flex items-center gap-2">
                <Button
                  type="button"
                  variant="outline"
                  disabled={!isDirty}
                  onClick={() => reset(data.financial)}
                >
                  Cancel
                </Button>
                <Button type="submit" disabled={!isDirty || update.isPending}>
                  <Save className="h-4 w-4" />
                  Save Financial Settings
                </Button>
              </div>
            </div>
          </form>
        </CardContent>
      </Card>

      <ConfirmDialog
        open={Boolean(pendingValues)}
        title="Confirm Financial Settings Change"
        description="Changing financial approval thresholds or webhook endpoints affects simulated governance rules."
        confirmLabel="Confirm Update"
        variant="primary"
        isLoading={update.isPending}
        onConfirm={() => {
          if (!pendingValues) return;
          update.mutate(pendingValues, {
            onSuccess: () => {
              setPendingValues(null);
              setFeedback(
                "Financial preferences updated in session memory (simulated).",
              );
            },
          });
        }}
        onCancel={() => setPendingValues(null)}
      />
    </SettingsShell>
  );
}
