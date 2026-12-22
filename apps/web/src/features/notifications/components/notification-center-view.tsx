"use client";

import * as React from "react";
import Link from "next/link";
import {
  Archive,
  Bell,
  Check,
  CheckCheck,
  ExternalLink,
  Info,
  Search,
  ShieldAlert,
  Trash2,
  X,
} from "lucide-react";
import {
  useArchiveNotification,
  useDeleteNotification,
  useMarkAllNotificationsRead,
  useMarkNotificationRead,
  useNotificationsList,
} from "../hooks/use-notifications";
import {
  NOTIFICATION_CATEGORY_LABELS,
  NOTIFICATION_PRIORITY_LABELS,
} from "../data/notifications.mock";
import type {
  NotificationCategory,
  NotificationPriority,
  NotificationRecord,
} from "../types/notifications.types";
import { NotificationsNav } from "./notifications-nav";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader } from "@/components/ui/card";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import { Input } from "@/components/ui/input";
import { Select } from "@/components/ui/select";
import { Skeleton } from "@/components/ui/skeleton";
import { EmptyState } from "@/components/shared/empty-state";
import { cn, formatDate } from "@/lib/utils";

const PRIORITY_BADGE: Record<
  NotificationPriority,
  "default" | "primary" | "warning" | "danger"
> = {
  low: "default",
  normal: "primary",
  high: "warning",
  critical: "danger",
};

export function NotificationCenterView() {
  const [search, setSearch] = React.useState("");
  const [category, setCategory] = React.useState<NotificationCategory | "all">(
    "all",
  );
  const [priority, setPriority] = React.useState<NotificationPriority | "all">(
    "all",
  );
  const [readStatus, setReadStatus] = React.useState<
    "all" | "unread" | "read"
  >("all");
  const [includeArchived, setIncludeArchived] = React.useState(false);
  const [dateFrom, setDateFrom] = React.useState("");
  const [dateTo, setDateTo] = React.useState("");
  const [sortBy, setSortBy] = React.useState<"createdAt" | "priority">(
    "createdAt",
  );
  const [page, setPage] = React.useState(1);

  const [selected, setSelected] = React.useState<NotificationRecord | null>(
    null,
  );
  const [deleteTarget, setDeleteTarget] =
    React.useState<NotificationRecord | null>(null);
  const [toast, setToast] = React.useState<string | null>(null);

  const { data, isLoading, isError } = useNotificationsList({
    search,
    category,
    priority,
    readStatus,
    includeArchived,
    dateFrom,
    dateTo,
    sortBy,
    sortOrder: "desc",
    page,
    pageSize: 8,
  });

  const markRead = useMarkNotificationRead();
  const markAllRead = useMarkAllNotificationsRead();
  const archive = useArchiveNotification();
  const remove = useDeleteNotification();

  const items = data?.items ?? [];
  const totalPages = data?.totalPages ?? 1;

  const handleOpenDetail = (item: NotificationRecord) => {
    setSelected(item);
    if (!item.isRead) {
      markRead.mutate(item.id);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-slate-900">
            Notification Center
          </h1>
          <p className="mt-1 text-sm text-slate-500">
            Monitor operational alerts, financial approvals, and security
            events across FinFlow Enterprise.
          </p>
        </div>
        <Button
          type="button"
          variant="outline"
          disabled={(data?.unreadCount ?? 0) === 0 || markAllRead.isPending}
          onClick={() => {
            markAllRead.mutate(undefined, {
              onSuccess: (count) =>
                setToast(`Marked ${count} notification(s) as read.`),
            });
          }}
        >
          <CheckCheck className="h-4 w-4" />
          Mark All Read
        </Button>
      </div>

      <NotificationsNav />

      <div className="flex items-start gap-2.5 rounded-lg border border-blue-200 bg-blue-50/70 px-4 py-3 text-xs text-blue-900">
        <Info className="mt-0.5 h-4 w-4 shrink-0 text-blue-600" />
        <span>
          <strong>Simulated Notification Feed:</strong> Alerts are scoped to
          your simulated user session (Elena Vance) and linked to existing mock
          records. Archiving or deleting notifications never alters underlying
          financial transactions.
        </span>
      </div>

      {toast && (
        <div
          role="status"
          className="rounded-lg border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-900"
        >
          {toast}
        </div>
      )}

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <Card>
          <CardContent className="flex items-center justify-between p-5">
            <div>
              <p className="text-xs font-medium uppercase tracking-wider text-slate-500">
                Unread Alerts
              </p>
              <p className="mt-1 text-2xl font-semibold text-blue-700">
                {data?.unreadCount ?? 0}
              </p>
            </div>
            <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-blue-50 text-blue-600">
              <Bell className="h-5 w-5" />
            </div>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="flex items-center justify-between p-5">
            <div>
              <p className="text-xs font-medium uppercase tracking-wider text-slate-500">
                Critical Unread
              </p>
              <p className="mt-1 text-2xl font-semibold text-red-700">
                {data?.criticalUnreadCount ?? 0}
              </p>
            </div>
            <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-red-50 text-red-600">
              <ShieldAlert className="h-5 w-5" />
            </div>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="flex items-center justify-between p-5">
            <div>
              <p className="text-xs font-medium uppercase tracking-wider text-slate-500">
                Filtered Matches
              </p>
              <p className="mt-1 text-2xl font-semibold text-slate-900">
                {data?.total ?? 0}
              </p>
            </div>
            <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-slate-100 text-slate-700">
              <Check className="h-5 w-5" />
            </div>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="flex items-center justify-between p-5">
            <div>
              <p className="text-xs font-medium uppercase tracking-wider text-slate-500">
                Archived
              </p>
              <p className="mt-1 text-2xl font-semibold text-slate-700">
                {data?.archivedCount ?? 0}
              </p>
            </div>
            <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-slate-100 text-slate-600">
              <Archive className="h-5 w-5" />
            </div>
          </CardContent>
        </Card>
      </div>

      <Card>
        <CardHeader className="border-b border-slate-100 pb-4">
          <div className="flex flex-col gap-3">
            <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
              <div className="relative w-full lg:max-w-sm">
                <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                <Input
                  value={search}
                  onChange={(e) => {
                    setSearch(e.target.value);
                    setPage(1);
                  }}
                  placeholder="Search title, message, or reference ID..."
                  className="pl-9"
                  aria-label="Search notifications"
                />
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <Select
                  value={category}
                  onChange={(e) => {
                    setCategory(
                      e.target.value as NotificationCategory | "all",
                    );
                    setPage(1);
                  }}
                  aria-label="Filter by category"
                  className="w-36"
                >
                  <option value="all">All Categories</option>
                  {Object.entries(NOTIFICATION_CATEGORY_LABELS).map(
                    ([k, label]) => (
                      <option key={k} value={k}>
                        {label}
                      </option>
                    ),
                  )}
                </Select>
                <Select
                  value={priority}
                  onChange={(e) => {
                    setPriority(
                      e.target.value as NotificationPriority | "all",
                    );
                    setPage(1);
                  }}
                  aria-label="Filter by priority"
                  className="w-32"
                >
                  <option value="all">All Priorities</option>
                  {Object.entries(NOTIFICATION_PRIORITY_LABELS).map(
                    ([k, label]) => (
                      <option key={k} value={k}>
                        {label}
                      </option>
                    ),
                  )}
                </Select>
                <Select
                  value={readStatus}
                  onChange={(e) => {
                    setReadStatus(
                      e.target.value as "all" | "unread" | "read",
                    );
                    setPage(1);
                  }}
                  aria-label="Filter by read status"
                  className="w-32"
                >
                  <option value="all">All Status</option>
                  <option value="unread">Unread</option>
                  <option value="read">Read</option>
                </Select>
                <Select
                  value={sortBy}
                  onChange={(e) =>
                    setSortBy(e.target.value as "createdAt" | "priority")
                  }
                  aria-label="Sort notifications"
                  className="w-36"
                >
                  <option value="createdAt">Newest First</option>
                  <option value="priority">Highest Priority</option>
                </Select>
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-slate-600">
              <div className="flex flex-wrap items-center gap-2">
                <span>Date Range:</span>
                <Input
                  type="date"
                  value={dateFrom}
                  onChange={(e) => {
                    setDateFrom(e.target.value);
                    setPage(1);
                  }}
                  className="h-8 w-36 text-xs"
                  aria-label="From date"
                />
                <Input
                  type="date"
                  value={dateTo}
                  onChange={(e) => {
                    setDateTo(e.target.value);
                    setPage(1);
                  }}
                  className="h-8 w-36 text-xs"
                  aria-label="To date"
                />
              </div>
              <label className="inline-flex items-center gap-2 cursor-pointer">
                <input
                  type="checkbox"
                  checked={includeArchived}
                  onChange={(e) => {
                    setIncludeArchived(e.target.checked);
                    setPage(1);
                  }}
                  className="h-4 w-4 rounded border-slate-300 text-blue-600"
                />
                <span>Include archived</span>
              </label>
            </div>
          </div>
        </CardHeader>

        <CardContent className="p-0">
          {isLoading ? (
            <div className="space-y-3 p-6">
              {Array.from({ length: 5 }).map((_, i) => (
                <Skeleton key={i} className="h-16 w-full" />
              ))}
            </div>
          ) : isError ? (
            <div className="p-6 text-center text-sm text-red-600">
              Failed to load notifications.
            </div>
          ) : items.length === 0 ? (
            <div className="p-6">
              <EmptyState
                icon={Bell}
                title="No notifications match your filters"
                description="Clear the search or adjust category, priority, or date filters."
                action={
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    onClick={() => {
                      setSearch("");
                      setCategory("all");
                      setPriority("all");
                      setReadStatus("all");
                      setDateFrom("");
                      setDateTo("");
                      setIncludeArchived(false);
                      setPage(1);
                    }}
                  >
                    Reset Filters
                  </Button>
                }
              />
            </div>
          ) : (
            <>
              <ul className="divide-y divide-slate-100">
                {items.map((item) => (
                  <li
                    key={item.id}
                    className={cn(
                      "flex flex-col gap-3 px-6 py-4 transition-colors sm:flex-row sm:items-start sm:justify-between",
                      !item.isRead && "bg-blue-50/40",
                    )}
                  >
                    <div
                      onClick={() => handleOpenDetail(item)}
                      className="min-w-0 flex-1 cursor-pointer"
                    >
                      <div className="flex flex-wrap items-center gap-2">
                        {!item.isRead && (
                          <span
                            className="h-2 w-2 rounded-full bg-blue-600"
                            aria-label="Unread"
                          />
                        )}
                        <span className="font-semibold text-slate-900">
                          {item.title}
                        </span>
                        <Badge variant={PRIORITY_BADGE[item.priority]}>
                          {NOTIFICATION_PRIORITY_LABELS[item.priority]}
                        </Badge>
                        <Badge variant="default">
                          {NOTIFICATION_CATEGORY_LABELS[item.category]}
                        </Badge>
                        {item.isArchived && (
                          <Badge variant="outline">Archived</Badge>
                        )}
                      </div>
                      <p className="mt-1 text-sm text-slate-600">
                        {item.message}
                      </p>
                      <div className="mt-1.5 flex flex-wrap items-center gap-3 text-xs text-slate-400">
                        <span>{formatDate(item.createdAt)}</span>
                        <span className="font-mono">{item.id}</span>
                        {item.relatedEntityId && (
                          <span className="font-mono text-slate-500">
                            Ref: {item.relatedEntityId}
                          </span>
                        )}
                      </div>
                    </div>

                    <div className="flex shrink-0 flex-wrap items-center gap-1.5">
                      <Link
                        href={item.targetRoute}
                        onClick={() => {
                          if (!item.isRead) markRead.mutate(item.id);
                        }}
                        className="inline-flex h-8 items-center gap-1 rounded-md bg-blue-50 px-2.5 text-xs font-medium text-blue-700 hover:bg-blue-100"
                      >
                        Open
                        <ExternalLink className="h-3 w-3" />
                      </Link>
                      {!item.isRead && (
                        <Button
                          type="button"
                          size="sm"
                          variant="ghost"
                          onClick={() => markRead.mutate(item.id)}
                          title="Mark as read"
                        >
                          <Check className="h-3.5 w-3.5" />
                        </Button>
                      )}
                      {!item.isArchived && (
                        <Button
                          type="button"
                          size="sm"
                          variant="ghost"
                          onClick={() =>
                            archive.mutate(item.id, {
                              onSuccess: () =>
                                setToast(`Archived ${item.id}.`),
                            })
                          }
                          title="Archive notification"
                        >
                          <Archive className="h-3.5 w-3.5" />
                        </Button>
                      )}
                      <Button
                        type="button"
                        size="sm"
                        variant="ghost"
                        onClick={() => setDeleteTarget(item)}
                        title="Delete notification"
                      >
                        <Trash2 className="h-3.5 w-3.5 text-red-600" />
                      </Button>
                    </div>
                  </li>
                ))}
              </ul>

              <div className="flex items-center justify-between border-t border-slate-100 px-6 py-4 text-xs text-slate-500">
                <span>
                  Page {data?.page ?? 1} of {totalPages} ({data?.total ?? 0}{" "}
                  notifications)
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

      {selected && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="notif-detail-title"
        >
          <div
            className="fixed inset-0 bg-slate-950/50 backdrop-blur-xs"
            onClick={() => setSelected(null)}
            aria-hidden="true"
          />
          <div className="relative z-10 w-full max-w-lg rounded-xl border border-slate-200 bg-white p-6 shadow-xl">
            <div className="flex items-start justify-between gap-3">
              <div>
                <div className="flex items-center gap-2">
                  <Badge variant={PRIORITY_BADGE[selected.priority]}>
                    {NOTIFICATION_PRIORITY_LABELS[selected.priority]}
                  </Badge>
                  <Badge variant="default">
                    {NOTIFICATION_CATEGORY_LABELS[selected.category]}
                  </Badge>
                </div>
                <h3
                  id="notif-detail-title"
                  className="mt-2 text-base font-semibold text-slate-900"
                >
                  {selected.title}
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setSelected(null)}
                aria-label="Close detail"
                className="rounded-md p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <p className="mt-3 text-sm text-slate-700">{selected.message}</p>
            <dl className="mt-4 grid grid-cols-2 gap-3 rounded-lg bg-slate-50 p-3 text-xs">
              <div>
                <dt className="text-slate-500">Notification ID</dt>
                <dd className="font-mono font-medium text-slate-900">
                  {selected.id}
                </dd>
              </div>
              <div>
                <dt className="text-slate-500">Created</dt>
                <dd className="font-medium text-slate-900">
                  {formatDate(selected.createdAt)}
                </dd>
              </div>
              <div>
                <dt className="text-slate-500">Recipient</dt>
                <dd className="font-medium text-slate-900">
                  {selected.recipientName}
                </dd>
              </div>
              <div>
                <dt className="text-slate-500">Target Module</dt>
                <dd className="font-mono text-blue-700">
                  {selected.targetRoute}
                </dd>
              </div>
            </dl>
            <div className="mt-5 flex justify-end gap-2">
              <Button
                type="button"
                variant="outline"
                onClick={() => setSelected(null)}
              >
                Close
              </Button>
              <Link
                href={selected.targetRoute}
                onClick={() => setSelected(null)}
                className="inline-flex h-10 items-center justify-center gap-2 rounded-lg bg-blue-600 px-4 text-sm font-medium text-white hover:bg-blue-700"
              >
                Go to Module
                <ExternalLink className="h-4 w-4" />
              </Link>
            </div>
          </div>
        </div>
      )}

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        title="Delete Notification"
        description={`Delete notification "${deleteTarget?.title ?? ""}" from your inbox? Underlying business records remain untouched.`}
        confirmLabel="Delete"
        variant="danger"
        isLoading={remove.isPending}
        onConfirm={() => {
          if (!deleteTarget) return;
          remove.mutate(deleteTarget.id, {
            onSuccess: () => {
              setToast(`Deleted notification ${deleteTarget.id}.`);
              setDeleteTarget(null);
            },
          });
        }}
        onCancel={() => setDeleteTarget(null)}
      />
    </div>
  );
}
