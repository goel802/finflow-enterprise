"use client";

import * as React from "react";
import { Activity, Eye, Info, RefreshCw, Search, X } from "lucide-react";
import {
  useNotificationActivity,
  useRetryNotificationActivity,
} from "../hooks/use-notifications";
import { DELIVERY_STATUS_LABELS } from "../data/notifications.mock";
import type {
  DeliveryChannel,
  NotificationActivityRecord,
  NotificationDeliveryStatus,
} from "../types/notifications.types";
import { NotificationsNav } from "./notifications-nav";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader } from "@/components/ui/card";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import { Input } from "@/components/ui/input";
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
import { EmptyState } from "@/components/shared/empty-state";
import { formatDate } from "@/lib/utils";

const STATUS_BADGE: Record<
  NotificationDeliveryStatus,
  "default" | "primary" | "warning" | "success" | "danger"
> = {
  pending: "warning",
  processing: "primary",
  sent: "primary",
  delivered: "success",
  failed: "danger",
  cancelled: "default",
};

export function NotificationActivityView() {
  const [search, setSearch] = React.useState("");
  const [status, setStatus] = React.useState<NotificationDeliveryStatus | "all">(
    "all",
  );
  const [channel, setChannel] = React.useState<DeliveryChannel | "all">("all");
  const [dateFrom, setDateFrom] = React.useState("");
  const [dateTo, setDateTo] = React.useState("");
  const [page, setPage] = React.useState(1);

  const [detailTarget, setDetailTarget] =
    React.useState<NotificationActivityRecord | null>(null);
  const [retryTarget, setRetryTarget] =
    React.useState<NotificationActivityRecord | null>(null);
  const [feedback, setFeedback] = React.useState<{
    type: "success" | "error";
    message: string;
  } | null>(null);

  const { data, isLoading, isError } = useNotificationActivity({
    search,
    status,
    channel,
    dateFrom,
    dateTo,
    page,
    pageSize: 8,
  });

  const retry = useRetryNotificationActivity();
  const items = data?.items ?? [];
  const totalPages = data?.totalPages ?? 1;

  const handleConfirmRetry = () => {
    if (!retryTarget) return;
    setFeedback(null);
    retry.mutate(retryTarget.id, {
      onSuccess: (updated) => {
        setFeedback({
          type: "success",
          message: `Simulated retry #${updated.retryCount} dispatched for ${updated.notificationId} (${updated.channel}). No real email was sent.`,
        });
        setRetryTarget(null);
      },
      onError: (err) => {
        setFeedback({
          type: "error",
          message:
            err instanceof Error ? err.message : "Failed to retry delivery.",
        });
        setRetryTarget(null);
      },
    });
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight text-slate-900">
          Notification Delivery Activity
        </h1>
        <p className="mt-1 text-sm text-slate-500">
          Inspect simulated delivery attempts, channel status, retry counts,
          and failure diagnostics.
        </p>
      </div>

      <NotificationsNav />

      <div className="flex items-start gap-2.5 rounded-lg border border-blue-200 bg-blue-50/70 px-4 py-3 text-xs text-blue-900">
        <Info className="mt-0.5 h-4 w-4 shrink-0 text-blue-600" />
        <span>
          <strong>Simulated Delivery Telemetry:</strong> Delivery status is
          tracked independently from read/unread state. Retrying a failed
          notification is a simulation and does not duplicate business events or
          send real emails.
        </span>
      </div>

      {feedback && (
        <div
          role="status"
          className={`rounded-lg border px-4 py-3 text-sm ${
            feedback.type === "success"
              ? "border-emerald-200 bg-emerald-50 text-emerald-900"
              : "border-red-200 bg-red-50 text-red-900"
          }`}
        >
          {feedback.message}
        </div>
      )}

      <Card>
        <CardHeader className="border-b border-slate-100 pb-4">
          <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
            <div className="relative w-full lg:max-w-sm">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
              <Input
                value={search}
                onChange={(e) => {
                  setSearch(e.target.value);
                  setPage(1);
                }}
                placeholder="Search ID, recipient, event, or failure reason..."
                className="pl-9"
                aria-label="Search delivery activity"
              />
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <Select
                value={status}
                onChange={(e) => {
                  setStatus(
                    e.target.value as NotificationDeliveryStatus | "all",
                  );
                  setPage(1);
                }}
                aria-label="Filter by delivery status"
                className="w-36"
              >
                <option value="all">All Statuses</option>
                {Object.entries(DELIVERY_STATUS_LABELS).map(([k, label]) => (
                  <option key={k} value={k}>
                    {label}
                  </option>
                ))}
              </Select>
              <Select
                value={channel}
                onChange={(e) => {
                  setChannel(e.target.value as DeliveryChannel | "all");
                  setPage(1);
                }}
                aria-label="Filter by channel"
                className="w-32"
              >
                <option value="all">All Channels</option>
                <option value="in_app">In-App</option>
                <option value="email">Email (Sim)</option>
              </Select>
              <Input
                type="date"
                value={dateFrom}
                onChange={(e) => {
                  setDateFrom(e.target.value);
                  setPage(1);
                }}
                aria-label="From date"
                className="w-36"
              />
              <Input
                type="date"
                value={dateTo}
                onChange={(e) => {
                  setDateTo(e.target.value);
                  setPage(1);
                }}
                aria-label="To date"
                className="w-36"
              />
            </div>
          </div>
        </CardHeader>

        <CardContent className="p-0">
          {isLoading ? (
            <div className="space-y-3 p-6">
              {Array.from({ length: 5 }).map((_, i) => (
                <Skeleton key={i} className="h-12 w-full" />
              ))}
            </div>
          ) : isError ? (
            <div className="p-6 text-center text-sm text-red-600">
              Failed to load delivery activity.
            </div>
          ) : items.length === 0 ? (
            <div className="p-6">
              <EmptyState
                icon={Activity}
                title="No delivery activity matches your filters"
                description="Clear the search or adjust status, channel, or date filters."
              />
            </div>
          ) : (
            <>
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Notification</TableHead>
                    <TableHead>Recipient</TableHead>
                    <TableHead>Event Type</TableHead>
                    <TableHead>Channel</TableHead>
                    <TableHead>Created</TableHead>
                    <TableHead>Status</TableHead>
                    <TableHead>Retries</TableHead>
                    <TableHead>Failure Reason</TableHead>
                    <TableHead className="text-right">Actions</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {items.map((item) => (
                    <TableRow key={item.id}>
                      <TableCell className="font-mono text-xs font-medium text-slate-900">
                        <div>{item.notificationId}</div>
                        <div className="text-[10px] text-slate-400">
                          {item.id}
                        </div>
                      </TableCell>
                      <TableCell className="text-xs text-slate-700">
                        {item.recipientEmail}
                      </TableCell>
                      <TableCell className="font-mono text-xs text-slate-700">
                        {item.eventType}
                      </TableCell>
                      <TableCell>
                        <Badge variant="default">
                          {item.channel === "in_app" ? "In-App" : "Email (Sim)"}
                        </Badge>
                      </TableCell>
                      <TableCell className="text-xs text-slate-500">
                        {formatDate(item.createdAt)}
                      </TableCell>
                      <TableCell>
                        <Badge variant={STATUS_BADGE[item.deliveryStatus]}>
                          {DELIVERY_STATUS_LABELS[item.deliveryStatus]}
                        </Badge>
                      </TableCell>
                      <TableCell className="text-xs font-medium text-slate-700">
                        {item.retryCount}
                      </TableCell>
                      <TableCell className="max-w-xs truncate text-xs text-slate-500">
                        {item.failureReason ?? "—"}
                      </TableCell>
                      <TableCell className="text-right">
                        <div className="inline-flex items-center gap-1.5">
                          <Button
                            type="button"
                            size="sm"
                            variant="ghost"
                            onClick={() => setDetailTarget(item)}
                          >
                            <Eye className="h-3.5 w-3.5" />
                            Details
                          </Button>
                          {item.deliveryStatus === "failed" && (
                            <Button
                              type="button"
                              size="sm"
                              variant="outline"
                              onClick={() => setRetryTarget(item)}
                            >
                              <RefreshCw className="h-3.5 w-3.5" />
                              Sim Retry
                            </Button>
                          )}
                        </div>
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>

              <div className="flex items-center justify-between border-t border-slate-100 px-6 py-4 text-xs text-slate-500">
                <span>
                  Page {data?.page ?? 1} of {totalPages} ({data?.total ?? 0}{" "}
                  records)
                </span>
                <div className="flex items-center gap-2">
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    disabled={page <= 1}
                    onClick={() => setPage((p) => Math.max(1, p - 1))}
                  >
                    Previous
                  </Button>
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    disabled={page >= totalPages}
                    onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                  >
                    Next
                  </Button>
                </div>
              </div>
            </>
          )}
        </CardContent>
      </Card>

      {detailTarget && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="activity-detail-title"
        >
          <div
            className="fixed inset-0 bg-slate-950/50 backdrop-blur-xs"
            onClick={() => setDetailTarget(null)}
            aria-hidden="true"
          />
          <div className="relative z-10 w-full max-w-lg rounded-xl border border-slate-200 bg-white p-6 shadow-xl">
            <div className="flex items-start justify-between">
              <div>
                <h3
                  id="activity-detail-title"
                  className="text-base font-semibold text-slate-900"
                >
                  Delivery Activity {detailTarget.id}
                </h3>
                <p className="font-mono text-xs text-slate-500">
                  {detailTarget.notificationId} • {detailTarget.eventType}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setDetailTarget(null)}
                aria-label="Close detail"
                className="rounded-md p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <dl className="mt-4 grid grid-cols-2 gap-3 rounded-lg bg-slate-50 p-4 text-xs">
              <div>
                <dt className="text-slate-500">Recipient</dt>
                <dd className="font-medium text-slate-900">
                  {detailTarget.recipientEmail}
                </dd>
              </div>
              <div>
                <dt className="text-slate-500">Channel</dt>
                <dd className="font-medium text-slate-900">
                  {detailTarget.channel}
                </dd>
              </div>
              <div>
                <dt className="text-slate-500">Status</dt>
                <dd className="font-medium text-slate-900">
                  {DELIVERY_STATUS_LABELS[detailTarget.deliveryStatus]}
                </dd>
              </div>
              <div>
                <dt className="text-slate-500">Retry Count</dt>
                <dd className="font-medium text-slate-900">
                  {detailTarget.retryCount}
                </dd>
              </div>
              <div className="col-span-2">
                <dt className="text-slate-500">Last Attempt</dt>
                <dd className="font-mono text-slate-900">
                  {detailTarget.lastAttemptAt}
                </dd>
              </div>
              {detailTarget.failureReason && (
                <div className="col-span-2">
                  <dt className="text-slate-500">Failure Reason</dt>
                  <dd className="font-medium text-red-700">
                    {detailTarget.failureReason}
                  </dd>
                </div>
              )}
            </dl>
          </div>
        </div>
      )}

      <ConfirmDialog
        open={Boolean(retryTarget)}
        title="Simulate Delivery Retry"
        description={`Run a simulated delivery retry for ${retryTarget?.notificationId ?? ""} (${retryTarget?.channel ?? ""})? This will not create duplicate business events or send real emails.`}
        confirmLabel="Run Simulated Retry"
        variant="primary"
        isLoading={retry.isPending}
        onConfirm={handleConfirmRetry}
        onCancel={() => setRetryTarget(null)}
      />
    </div>
  );
}
