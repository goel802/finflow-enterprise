"use client";

import { useState } from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { AlertCircle, Pause, Play, Plus, Trash2 } from "lucide-react";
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
import {
  useCreateScheduledReport,
  useDeleteScheduledReport,
  useScheduledReports,
  useToggleScheduledReport,
} from "../hooks/use-reports";
import {
  scheduledReportSchema,
  type ScheduledReportFormValues,
} from "../schemas/report.schema";
import { ReportSubnav } from "./report-subnav";
import type { ScheduledReport } from "../types/report.types";

export function ScheduledReportsView() {
  const { data: schedules = [], isLoading } = useScheduledReports();
  const createMutation = useCreateScheduledReport();
  const toggleMutation = useToggleScheduledReport();
  const deleteMutation = useDeleteScheduledReport();

  const [deleteTarget, setDeleteTarget] = useState<ScheduledReport | null>(
    null
  );

  const {
    register,
    reset,
    handleSubmit,
    formState: { errors },
  } = useForm<ScheduledReportFormValues>({
    resolver: zodResolver(scheduledReportSchema),
    defaultValues: {
      reportName: "",
      frequency: "monthly",
      startDate: "2027-01-01",
      recipientMetadata: "",
    },
  });

  function onSubmit(values: ScheduledReportFormValues) {
    createMutation.mutate(values, {
      onSuccess: () => reset(),
    });
  }

  return (
    <div className="space-y-6">
      <div>
        <div className="flex items-center gap-2.5">
          <h1 className="text-2xl font-semibold tracking-tight text-slate-900">
            Scheduled Reports
          </h1>
          <Badge variant="outline">Simulated Schedules</Badge>
        </div>
        <p className="mt-1 text-sm text-slate-500">
          Configure recurring report schedules in mock mode. No background cron jobs or emails are sent.
        </p>
      </div>

      <ReportSubnav />

      <div className="flex items-start gap-2.5 rounded-xl border border-blue-200 bg-blue-50/70 px-4 py-3 text-xs text-blue-900">
        <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-blue-600" aria-hidden="true" />
        <p>
          Simulation notice: Schedules are stored in your active browser session only and do not trigger automated backend jobs or email delivery.
        </p>
      </div>

      <Card>
        <CardHeader>
          <div>
            <CardTitle>Create Simulated Schedule</CardTitle>
            <CardDescription>
              Specify frequency and recipient metadata label.
            </CardDescription>
          </div>
        </CardHeader>
        <CardContent>
          <form
            onSubmit={handleSubmit(onSubmit)}
            noValidate
            className="grid grid-cols-1 gap-4 sm:grid-cols-4"
          >
            <div className="space-y-1.5">
              <Label htmlFor="sch-name" required>
                Report Name
              </Label>
              <Input
                id="sch-name"
                placeholder="Monthly Revenue Digest"
                {...register("reportName")}
              />
              {errors.reportName ? (
                <p className="text-xs text-red-600">
                  {errors.reportName.message}
                </p>
              ) : null}
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="sch-freq" required>
                Frequency
              </Label>
              <Select id="sch-freq" className="w-full" {...register("frequency")}>
                <option value="daily">Daily</option>
                <option value="weekly">Weekly</option>
                <option value="monthly">Monthly</option>
                <option value="custom">Custom</option>
              </Select>
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="sch-date" required>
                Start Date
              </Label>
              <Input id="sch-date" type="date" {...register("startDate")} />
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="sch-rec" required>
                Recipient Metadata
              </Label>
              <Input
                id="sch-rec"
                placeholder="Finance Team (Mock)"
                {...register("recipientMetadata")}
              />
              {errors.recipientMetadata ? (
                <p className="text-xs text-red-600">
                  {errors.recipientMetadata.message}
                </p>
              ) : null}
            </div>

            <div className="flex justify-end sm:col-span-4">
              <Button type="submit" disabled={createMutation.isPending}>
                <Plus className="h-4 w-4" aria-hidden="true" />
                Create Schedule
              </Button>
            </div>
          </form>
        </CardContent>
      </Card>

      <Card>
        <CardContent className="px-0 pb-2 pt-2">
          {isLoading ? (
            <div className="space-y-3 p-6">
              {Array.from({ length: 3 }).map((_, i) => (
                <Skeleton key={i} className="h-12 w-full" />
              ))}
            </div>
          ) : (
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Report Name</TableHead>
                  <TableHead>Frequency</TableHead>
                  <TableHead>Next Execution</TableHead>
                  <TableHead>Recipient Metadata</TableHead>
                  <TableHead>Status</TableHead>
                  <TableHead className="text-right">Actions</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {schedules.map((s) => (
                  <TableRow key={s.id}>
                    <TableCell className="font-medium text-slate-900">
                      {s.reportName}
                    </TableCell>
                    <TableCell className="capitalize">{s.frequency}</TableCell>
                    <TableCell className="text-slate-600">
                      {s.nextExecution}
                    </TableCell>
                    <TableCell className="text-slate-600">
                      {s.recipientMetadata}
                    </TableCell>
                    <TableCell>
                      <Badge
                        variant={s.status === "active" ? "success" : "default"}
                        className="capitalize"
                      >
                        {s.status}
                      </Badge>
                    </TableCell>
                    <TableCell className="text-right">
                      <div className="inline-flex items-center gap-1">
                        <Button
                          variant="outline"
                          size="sm"
                          onClick={() => toggleMutation.mutate(s.id)}
                        >
                          {s.status === "active" ? (
                            <>
                              <Pause className="h-3.5 w-3.5" aria-hidden="true" />
                              Pause
                            </>
                          ) : (
                            <>
                              <Play className="h-3.5 w-3.5" aria-hidden="true" />
                              Resume
                            </>
                          )}
                        </Button>
                        <Button
                          variant="ghost"
                          size="icon"
                          onClick={() => setDeleteTarget(s)}
                          aria-label={`Delete schedule ${s.reportName}`}
                          className="text-red-600 hover:bg-red-50"
                        >
                          <Trash2 className="h-4 w-4" aria-hidden="true" />
                        </Button>
                      </div>
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          )}
        </CardContent>
      </Card>

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        title="Delete simulated schedule?"
        description={
          deleteTarget
            ? `Remove "${deleteTarget.reportName}" from simulated schedules?`
            : ""
        }
        confirmLabel="Delete Schedule"
        isLoading={deleteMutation.isPending}
        onConfirm={() => {
          if (!deleteTarget) return;
          deleteMutation.mutate(deleteTarget.id, {
            onSuccess: () => setDeleteTarget(null),
          });
        }}
        onCancel={() => setDeleteTarget(null)}
      />
    </div>
  );
}
