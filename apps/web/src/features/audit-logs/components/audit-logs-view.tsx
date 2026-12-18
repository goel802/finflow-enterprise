"use client";

import * as React from "react";
import { Download, Eye, Info, Lock, Search, X } from "lucide-react";
import { useAuditLogs } from "../hooks/use-audit-logs";
import type {
  AuditActionCategory,
  AuditLogEntry,
} from "../types/audit-logs.types";
import { SettingsNav } from "@/features/settings/components/settings-nav";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader } from "@/components/ui/card";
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

const CATEGORY_BADGE: Record<
  AuditActionCategory,
  "primary" | "navy" | "warning" | "default" | "danger"
> = {
  user: "primary",
  role: "navy",
  permission: "warning",
  settings: "default",
  security: "danger",
};

function escapeCsv(value: string): string {
  if (/[",\n\r]/.test(value)) {
    return `"${value.replace(/"/g, '""')}"`;
  }
  return value;
}

export function AuditLogsView() {
  const [search, setSearch] = React.useState("");
  const [category, setCategory] = React.useState<AuditActionCategory | "all">(
    "all",
  );
  const [dateFrom, setDateFrom] = React.useState("");
  const [dateTo, setDateTo] = React.useState("");
  const [page, setPage] = React.useState(1);
  const [selectedEntry, setSelectedEntry] =
    React.useState<AuditLogEntry | null>(null);

  const { data: result, isLoading, isError } = useAuditLogs({
    search,
    category,
    dateFrom,
    dateTo,
    page,
    pageSize: 8,
  });

  const items = result?.items ?? [];
  const totalPages = result?.totalPages ?? 1;

  const handleExportCsv = () => {
    const headers = [
      "Event ID",
      "Timestamp",
      "Actor",
      "Category",
      "Action",
      "Target",
      "Summary",
    ];
    const rows = items.map((e) => [
      e.id,
      e.timestamp,
      `${e.actorName} (${e.actorEmail})`,
      e.category,
      e.action,
      `${e.targetType}: ${e.targetLabel}`,
      e.summary,
    ]);
    const csv = [headers, ...rows]
      .map((r) => r.map((c) => escapeCsv(String(c))).join(","))
      .join("\n");
    const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = "finflow-audit-logs.csv";
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-slate-900">
            Audit Logs
          </h1>
          <p className="mt-1 text-sm text-slate-500">
            Read-only governance trail for user, role, permission, and settings
            events.
          </p>
        </div>
        <Button
          type="button"
          variant="outline"
          onClick={handleExportCsv}
          disabled={items.length === 0}
        >
          <Download className="h-4 w-4" />
          Export CSV
        </Button>
      </div>

      <SettingsNav />

      <div className="flex items-start gap-2.5 rounded-lg border border-blue-200 bg-blue-50/70 px-4 py-3 text-xs text-blue-900">
        <Info className="mt-0.5 h-4 w-4 shrink-0 text-blue-600" />
        <span>
          <strong>Immutable Read-Only Mock Trail:</strong> Audit events cannot be
          edited or deleted. Events recorded during this session reflect
          simulated frontend operations.
        </span>
      </div>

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
                placeholder="Search actor, action, target, or summary..."
                className="pl-9"
                aria-label="Search audit logs"
              />
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <Select
                value={category}
                onChange={(e) => {
                  setCategory(e.target.value as AuditActionCategory | "all");
                  setPage(1);
                }}
                aria-label="Filter by category"
                className="w-40"
              >
                <option value="all">All Categories</option>
                <option value="user">User</option>
                <option value="role">Role</option>
                <option value="permission">Permission</option>
                <option value="settings">Settings</option>
                <option value="security">Security</option>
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
              Failed to load audit logs.
            </div>
          ) : items.length === 0 ? (
            <div className="p-6">
              <EmptyState
                icon={Lock}
                title="No audit events match your filters"
                description="Clear the search or date range filters to inspect all events."
              />
            </div>
          ) : (
            <>
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Timestamp</TableHead>
                    <TableHead>Actor</TableHead>
                    <TableHead>Category</TableHead>
                    <TableHead>Action & Summary</TableHead>
                    <TableHead>Target</TableHead>
                    <TableHead className="text-right">Details</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {items.map((entry) => (
                    <TableRow key={entry.id}>
                      <TableCell className="text-xs text-slate-500">
                        <div>{formatDate(entry.timestamp)}</div>
                        <div className="font-mono text-[10px]">
                          {entry.id}
                        </div>
                      </TableCell>
                      <TableCell>
                        <div className="font-medium text-slate-900">
                          {entry.actorName}
                        </div>
                        <div className="text-xs text-slate-500">
                          {entry.actorEmail}
                        </div>
                      </TableCell>
                      <TableCell>
                        <Badge variant={CATEGORY_BADGE[entry.category]}>
                          {entry.category}
                        </Badge>
                      </TableCell>
                      <TableCell>
                        <div className="font-mono text-xs font-medium text-slate-800">
                          {entry.action}
                        </div>
                        <div className="text-xs text-slate-500">
                          {entry.summary}
                        </div>
                      </TableCell>
                      <TableCell className="text-xs text-slate-700">
                        {entry.targetLabel}
                      </TableCell>
                      <TableCell className="text-right">
                        <Button
                          type="button"
                          size="sm"
                          variant="ghost"
                          onClick={() => setSelectedEntry(entry)}
                        >
                          <Eye className="h-3.5 w-3.5" />
                          Inspect
                        </Button>
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>

              <div className="flex items-center justify-between border-t border-slate-100 px-6 py-4 text-xs text-slate-500">
                <span>
                  Page {result?.page ?? 1} of {totalPages} ({result?.total ?? 0}{" "}
                  events)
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

      {selectedEntry && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="audit-detail-title"
        >
          <div
            className="fixed inset-0 bg-slate-950/50 backdrop-blur-xs"
            onClick={() => setSelectedEntry(null)}
            aria-hidden="true"
          />
          <div className="relative z-10 w-full max-w-lg rounded-xl border border-slate-200 bg-white p-6 shadow-xl">
            <div className="flex items-start justify-between">
              <div>
                <h3
                  id="audit-detail-title"
                  className="text-base font-semibold text-slate-900"
                >
                  Audit Event {selectedEntry.id}
                </h3>
                <p className="font-mono text-xs text-slate-500">
                  {selectedEntry.action}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setSelectedEntry(null)}
                aria-label="Close detail"
                className="rounded-md p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <dl className="mt-4 space-y-2.5 text-sm">
              <div>
                <dt className="text-xs text-slate-500">Actor</dt>
                <dd className="font-medium text-slate-900">
                  {selectedEntry.actorName} ({selectedEntry.actorEmail})
                </dd>
              </div>
              <div>
                <dt className="text-xs text-slate-500">Timestamp & IP</dt>
                <dd className="text-slate-700">
                  {selectedEntry.timestamp} • {selectedEntry.ipAddress}
                </dd>
              </div>
              <div>
                <dt className="text-xs text-slate-500">Summary</dt>
                <dd className="text-slate-700">{selectedEntry.summary}</dd>
              </div>
              <div>
                <dt className="text-xs text-slate-500">Metadata</dt>
                <dd className="mt-1 rounded-lg bg-slate-50 p-3 font-mono text-xs text-slate-700">
                  {JSON.stringify(selectedEntry.metadata, null, 2)}
                </dd>
              </div>
            </dl>
          </div>
        </div>
      )}
    </div>
  );
}
