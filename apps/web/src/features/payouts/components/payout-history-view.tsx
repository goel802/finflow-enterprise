"use client";

import { useState } from "react";
import Link from "next/link";
import { History } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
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
import { PAYOUT_EVENT_LABELS } from "../data/payouts.mock";
import { usePayoutHistory } from "../hooks/use-payouts";
import { PayoutSubnav } from "./payout-subnav";
import type { PayoutHistoryEventType } from "../types/payout.types";

export function PayoutHistoryView() {
  const [eventFilter, setEventFilter] = useState<
    PayoutHistoryEventType | "all"
  >("all");
  const { data = [], isLoading } = usePayoutHistory(eventFilter);

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <div className="flex items-center gap-2.5">
            <h1 className="text-2xl font-semibold tracking-tight text-slate-900">
              Payout Audit History
            </h1>
            <Badge variant="outline">Mock Audit Trail</Badge>
          </div>
          <p className="mt-1 text-sm text-slate-500">
            Session-level log of batch creation, approvals, simulated processing, retries, and reconciliation.
          </p>
        </div>

        <Select
          aria-label="Filter payout audit events"
          value={eventFilter}
          onChange={(e) =>
            setEventFilter(e.target.value as PayoutHistoryEventType | "all")
          }
        >
          <option value="all">All Events</option>
          {Object.entries(PAYOUT_EVENT_LABELS).map(([val, lbl]) => (
            <option key={val} value={val}>
              {lbl}
            </option>
          ))}
        </Select>
      </div>

      <PayoutSubnav />

      <Card>
        <CardHeader>
          <CardTitle>Audit Events ({data.length})</CardTitle>
        </CardHeader>
        <CardContent className="px-0 pb-2">
          {isLoading ? (
            <div className="space-y-3 px-6 pb-4">
              {Array.from({ length: 6 }).map((_, i) => (
                <Skeleton key={i} className="h-11 w-full" />
              ))}
            </div>
          ) : data.length === 0 ? (
            <div className="px-6 pb-4">
              <EmptyState
                icon={History}
                title="No payout events match this filter"
                description="Select another event type to inspect payout history."
              />
            </div>
          ) : (
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Event</TableHead>
                  <TableHead>Record</TableHead>
                  <TableHead>Actor</TableHead>
                  <TableHead>Description</TableHead>
                  <TableHead className="text-right">Timestamp</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {data.map((entry) => {
                  const href =
                    entry.recordType === "batch"
                      ? `/payouts/batches/${entry.recordId}`
                      : `/payouts/${entry.recordId}`;
                  return (
                    <TableRow key={entry.id}>
                      <TableCell>
                        <Badge variant="outline">
                          {PAYOUT_EVENT_LABELS[entry.event]}
                        </Badge>
                      </TableCell>
                      <TableCell className="font-mono text-xs font-semibold">
                        <Link href={href} className="text-blue-600 hover:underline">
                          {entry.recordId}
                        </Link>
                      </TableCell>
                      <TableCell className="text-slate-700">
                        {entry.actor}
                      </TableCell>
                      <TableCell className="text-slate-600">
                        {entry.description}
                      </TableCell>
                      <TableCell className="text-right text-slate-500">
                        {formatDate(entry.timestamp)}
                      </TableCell>
                    </TableRow>
                  );
                })}
              </TableBody>
            </Table>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
