"use client";

import { useState } from "react";
import Link from "next/link";
import { Copy, Eye, FileSpreadsheet, Plus, Search, Trash2 } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button, buttonVariants } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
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
import {
  useDeleteSavedReport,
  useDuplicateSavedReport,
  useSavedReports,
} from "../hooks/use-reports";
import { ReportSubnav } from "./report-subnav";
import type { SavedReport } from "../types/report.types";

export function SavedReportsView() {
  const [search, setSearch] = useState("");
  const [deleteTarget, setDeleteTarget] = useState<SavedReport | null>(null);

  const { data: reports = [], isLoading } = useSavedReports(search);
  const duplicateMutation = useDuplicateSavedReport();
  const deleteMutation = useDeleteSavedReport();

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-slate-900">
            Saved Reports
          </h1>
          <p className="mt-1 text-sm text-slate-500">
            View, duplicate, or manage saved custom report configurations (session mock store).
          </p>
        </div>

        <Link
          href="/reports/builder"
          className={buttonVariants({ variant: "primary" })}
        >
          <Plus className="h-4 w-4" aria-hidden="true" />
          New Custom Report
        </Link>
      </div>

      <ReportSubnav />

      <Card>
        <div className="border-b border-slate-200 p-4">
          <div className="relative w-full sm:max-w-sm">
            <Search
              aria-hidden="true"
              className="pointer-events-none absolute top-2.5 left-3 h-4 w-4 text-slate-400"
            />
            <Input
              type="search"
              aria-label="Search saved reports"
              placeholder="Search report name or category..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              className="pl-9"
            />
          </div>
        </div>

        <CardContent className="px-0 pb-2">
          {isLoading ? (
            <div className="space-y-3 p-6">
              {Array.from({ length: 4 }).map((_, i) => (
                <Skeleton key={i} className="h-12 w-full" />
              ))}
            </div>
          ) : reports.length === 0 ? (
            <div className="p-6">
              <EmptyState
                icon={FileSpreadsheet}
                title="No saved reports found"
                description="Create a custom report in the Report Builder."
              />
            </div>
          ) : (
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Report ID</TableHead>
                  <TableHead>Report Name</TableHead>
                  <TableHead>Category</TableHead>
                  <TableHead>Owner</TableHead>
                  <TableHead>Visibility</TableHead>
                  <TableHead>Last Modified</TableHead>
                  <TableHead className="text-right">Actions</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {reports.map((r) => (
                  <TableRow key={r.id}>
                    <TableCell className="font-mono text-xs font-semibold">
                      <Link
                        href={`/reports/${r.id}`}
                        className="text-blue-600 hover:underline"
                      >
                        {r.id}
                      </Link>
                    </TableCell>
                    <TableCell>
                      <Link
                        href={`/reports/${r.id}`}
                        className="font-medium text-slate-900 hover:text-blue-600"
                      >
                        {r.name}
                      </Link>
                      <p className="text-xs text-slate-500">{r.description}</p>
                    </TableCell>
                    <TableCell className="capitalize">{r.category}</TableCell>
                    <TableCell className="text-slate-600">{r.owner}</TableCell>
                    <TableCell>
                      <Badge variant="outline" className="capitalize">
                        {r.visibility}
                      </Badge>
                    </TableCell>
                    <TableCell className="text-slate-500">
                      {r.lastModified}
                    </TableCell>
                    <TableCell className="text-right">
                      <div className="inline-flex items-center gap-1">
                        <Link
                          href={`/reports/${r.id}`}
                          aria-label={`View ${r.name}`}
                          className="inline-flex h-8 w-8 items-center justify-center rounded-md text-slate-500 hover:bg-slate-100 hover:text-slate-900"
                        >
                          <Eye className="h-4 w-4" aria-hidden="true" />
                        </Link>
                        <Button
                          variant="ghost"
                          size="icon"
                          onClick={() => duplicateMutation.mutate(r.id)}
                          aria-label={`Duplicate ${r.name}`}
                        >
                          <Copy className="h-4 w-4" aria-hidden="true" />
                        </Button>
                        <Button
                          variant="ghost"
                          size="icon"
                          onClick={() => setDeleteTarget(r)}
                          aria-label={`Delete ${r.name}`}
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
        title="Delete saved report?"
        description={
          deleteTarget
            ? `Delete "${deleteTarget.name}" (${deleteTarget.id}) from session saved reports?`
            : ""
        }
        confirmLabel="Delete Report"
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
