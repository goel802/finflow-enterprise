"use client";

import * as React from "react";
import { useForm, useFieldArray } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { Info, Lock, RotateCcw, Save } from "lucide-react";
import {
  useNotificationPreferences,
  useResetNotificationPreferences,
  useUpdateNotificationPreferences,
} from "../hooks/use-notifications";
import {
  notificationPreferencesSchema,
  type NotificationPreferencesValues,
} from "../schemas/notifications.schema";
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
import { Label } from "@/components/ui/label";
import { Select } from "@/components/ui/select";
import { Skeleton } from "@/components/ui/skeleton";

export function NotificationPreferencesView() {
  const { data, isLoading } = useNotificationPreferences();
  const updatePrefs = useUpdateNotificationPreferences();
  const resetPrefs = useResetNotificationPreferences();
  const [feedback, setFeedback] = React.useState<string | null>(null);

  const {
    register,
    control,
    handleSubmit,
    reset,
    formState: { isDirty },
  } = useForm<NotificationPreferencesValues>({
    resolver: zodResolver(notificationPreferencesSchema),
    defaultValues: {
      globalInAppEnabled: true,
      globalEmailEnabled: true,
      digestFrequency: "realtime",
      rules: [],
    },
  });

  const { fields } = useFieldArray({
    control,
    name: "rules",
  });

  React.useEffect(() => {
    if (data) {
      reset({
        globalInAppEnabled: data.globalInAppEnabled,
        globalEmailEnabled: data.globalEmailEnabled,
        digestFrequency: data.digestFrequency,
        rules: data.rules,
      });
    }
  }, [data, reset]);

  if (isLoading || !data) {
    return <Skeleton className="h-96 w-full" />;
  }

  const onSubmit = (values: NotificationPreferencesValues) => {
    setFeedback(null);
    updatePrefs.mutate(values, {
      onSuccess: () => {
        setFeedback(
          "Notification preferences saved in session memory. Email delivery remains simulated.",
        );
      },
    });
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight text-slate-900">
          Notification Preferences
        </h1>
        <p className="mt-1 text-sm text-slate-500">
          Configure personal channel defaults and event-level delivery rules
          for your workspace account.
        </p>
      </div>

      <NotificationsNav />

      <div className="flex items-start gap-2.5 rounded-lg border border-blue-200 bg-blue-50/70 px-4 py-3 text-xs text-blue-900">
        <Info className="mt-0.5 h-4 w-4 shrink-0 text-blue-600" />
        <span>
          <strong>Simulated Email & Mandatory Security Rules:</strong> Email
          notifications are simulated in this frontend phase. Critical security
          notifications are mandatory and cannot be disabled.
        </span>
      </div>

      {feedback && (
        <div
          role="status"
          className="rounded-lg border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-900"
        >
          {feedback}
        </div>
      )}

      <form onSubmit={handleSubmit(onSubmit)} className="space-y-6">
        <Card>
          <CardHeader>
            <CardTitle>Global Channel Controls</CardTitle>
            <CardDescription>
              Master switches for in-app alerts and simulated email delivery.
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="grid gap-4 sm:grid-cols-2">
              <label className="flex items-start gap-3 rounded-lg border border-slate-200 bg-slate-50 p-4 cursor-pointer">
                <input
                  type="checkbox"
                  className="mt-1 h-4 w-4 rounded border-slate-300 text-blue-600"
                  {...register("globalInAppEnabled")}
                />
                <div>
                  <span className="text-sm font-medium text-slate-900">
                    Global In-App Notifications
                  </span>
                  <p className="text-xs text-slate-500">
                    Show operational alerts in the header bell and Notification
                    Center.
                  </p>
                </div>
              </label>

              <label className="flex items-start gap-3 rounded-lg border border-slate-200 bg-slate-50 p-4 cursor-pointer">
                <input
                  type="checkbox"
                  className="mt-1 h-4 w-4 rounded border-slate-300 text-blue-600"
                  {...register("globalEmailEnabled")}
                />
                <div>
                  <span className="text-sm font-medium text-slate-900">
                    Global Simulated Email Notifications
                  </span>
                  <p className="text-xs text-slate-500">
                    Log simulated outbound email deliveries in Notification
                    Activity.
                  </p>
                </div>
              </label>
            </div>

            <div className="max-w-xs space-y-1.5">
              <Label htmlFor="digest-freq">Email Digest Cadence</Label>
              <Select id="digest-freq" {...register("digestFrequency")}>
                <option value="realtime">Real-time (Simulated)</option>
                <option value="daily">Daily Summary (Simulated)</option>
                <option value="weekly">Weekly Summary (Simulated)</option>
              </Select>
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>Event-Level Preferences</CardTitle>
            <CardDescription>
              Customize in-app and email routing per business event category.
            </CardDescription>
          </CardHeader>
          <CardContent className="divide-y divide-slate-100">
            {fields.map((field, index) => (
              <div
                key={field.id}
                className="flex flex-col gap-3 py-4 first:pt-0 last:pb-0 sm:flex-row sm:items-center sm:justify-between"
              >
                <div>
                  <div className="flex items-center gap-2">
                    <span className="text-sm font-semibold text-slate-900">
                      {field.label}
                    </span>
                    {field.mandatorySecurity && (
                      <Badge variant="danger">
                        <Lock className="mr-1 h-3 w-3" />
                        Mandatory Security
                      </Badge>
                    )}
                  </div>
                  <p className="mt-0.5 text-xs text-slate-500">
                    {field.description}
                  </p>
                </div>

                <div className="flex shrink-0 items-center gap-5 text-xs font-medium text-slate-700">
                  <label className="inline-flex items-center gap-2 cursor-pointer">
                    <input
                      type="checkbox"
                      disabled={field.mandatorySecurity}
                      className="h-4 w-4 rounded border-slate-300 text-blue-600"
                      {...register(`rules.${index}.inAppEnabled`)}
                    />
                    <span>In-App</span>
                  </label>
                  <label className="inline-flex items-center gap-2 cursor-pointer">
                    <input
                      type="checkbox"
                      disabled={field.mandatorySecurity}
                      className="h-4 w-4 rounded border-slate-300 text-blue-600"
                      {...register(`rules.${index}.emailEnabled`)}
                    />
                    <span>Email (Sim)</span>
                  </label>
                </div>
              </div>
            ))}
          </CardContent>
        </Card>

        <div className="flex items-center justify-between">
          <Button
            type="button"
            variant="outline"
            disabled={resetPrefs.isPending}
            onClick={() => {
              resetPrefs.mutate(undefined, {
                onSuccess: () =>
                  setFeedback("Reset preferences to organization defaults."),
              });
            }}
          >
            <RotateCcw className="h-4 w-4" />
            Reset to Defaults
          </Button>
          <Button type="submit" disabled={!isDirty || updatePrefs.isPending}>
            <Save className="h-4 w-4" />
            {updatePrefs.isPending ? "Saving..." : "Save Preferences"}
          </Button>
        </div>
      </form>
    </div>
  );
}
