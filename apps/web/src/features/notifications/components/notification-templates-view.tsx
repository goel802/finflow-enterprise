"use client";

import * as React from "react";
import Link from "next/link";
import { FileCode2, Info, Pencil, Plus, Search } from "lucide-react";
import { useNotificationTemplates } from "../hooks/use-notifications";
import { NOTIFICATION_CATEGORY_LABELS } from "../data/notifications.mock";
import { NotificationsNav } from "./notifications-nav";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardHeader } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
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

export function NotificationTemplatesView() {
  const [search, setSearch] = React.useState("");
  const { data: templates = [], isLoading, isError } = useNotificationTemplates(
    search,
  );

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-slate-900">
            Notification Templates
          </h1>
          <p className="mt-1 text-sm text-slate-500">
            Manage plain-text message templates, variable placeholders, and
            versioned copy.
          </p>
        </div>
        <Link
          href="/notifications/templates/new"
          className="inline-flex h-10 items-center justify-center gap-2 rounded-lg bg-blue-600 px-4 text-sm font-medium text-white shadow-xs hover:bg-blue-700"
        >
          <Plus className="h-4 w-4" />
          New Template
        </Link>
      </div>

      <NotificationsNav />

      <div className="flex items-start gap-2.5 rounded-lg border border-blue-200 bg-blue-50/70 px-4 py-3 text-xs text-blue-900">
        <Info className="mt-0.5 h-4 w-4 shrink-0 text-blue-600" />
        <span>
          <strong>Safe Text Interpolation:</strong> Templates use plain-text{" "}
          <code>{"{{variable}}"}</code> placeholders without arbitrary HTML or
          script execution.
        </span>
      </div>

      <Card>
        <CardHeader className="border-b border-slate-100 pb-4">
          <div className="relative w-full sm:max-w-sm">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
            <Input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search templates by name, category, or subject..."
              className="pl-9"
              aria-label="Search templates"
            />
          </div>
        </CardHeader>

        <CardContent className="p-0">
          {isLoading ? (
            <div className="space-y-3 p-6">
              {Array.from({ length: 4 }).map((_, i) => (
                <Skeleton key={i} className="h-12 w-full" />
              ))}
            </div>
          ) : isError ? (
            <div className="p-6 text-center text-sm text-red-600">
              Failed to load templates.
            </div>
          ) : templates.length === 0 ? (
            <div className="p-6">
              <EmptyState
                icon={FileCode2}
                title="No templates found"
                description="Create a new notification template or clear your search query."
              />
            </div>
          ) : (
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Template Name</TableHead>
                  <TableHead>Category</TableHead>
                  <TableHead>Variables</TableHead>
                  <TableHead>Version</TableHead>
                  <TableHead>Status</TableHead>
                  <TableHead>Updated</TableHead>
                  <TableHead className="text-right">Actions</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {templates.map((tpl) => (
                  <TableRow key={tpl.id}>
                    <TableCell>
                      <div className="font-medium text-slate-900">
                        {tpl.name}
                      </div>
                      <div className="text-xs text-slate-500">
                        {tpl.subject}
                      </div>
                    </TableCell>
                    <TableCell>
                      <Badge variant="default">
                        {NOTIFICATION_CATEGORY_LABELS[tpl.category]}
                      </Badge>
                    </TableCell>
                    <TableCell>
                      <div className="flex flex-wrap gap-1">
                        {tpl.variables.map((v) => (
                          <span
                            key={v}
                            className="rounded bg-slate-100 px-1.5 py-0.5 font-mono text-[10px] text-slate-700"
                          >
                            {`{{${v}}}`}
                          </span>
                        ))}
                      </div>
                    </TableCell>
                    <TableCell className="font-mono text-xs text-slate-700">
                      v{tpl.version}
                    </TableCell>
                    <TableCell>
                      <Badge variant={tpl.isActive ? "success" : "default"}>
                        {tpl.isActive ? "Active" : "Inactive"}
                      </Badge>
                    </TableCell>
                    <TableCell className="text-xs text-slate-500">
                      <div>{formatDate(tpl.updatedAt)}</div>
                      <div>by {tpl.updatedBy}</div>
                    </TableCell>
                    <TableCell className="text-right">
                      <Link
                        href={`/notifications/templates/${tpl.id}/edit`}
                        className="inline-flex items-center gap-1 text-xs font-medium text-blue-600 hover:underline"
                      >
                        <Pencil className="h-3.5 w-3.5" />
                        Edit
                      </Link>
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
