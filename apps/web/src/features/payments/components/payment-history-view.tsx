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
import { PAYMENT_EVENT_LABELS } from "../data/payments.mock";
import { usePaymentHistory } from "../hooks/use-payments";
import { PaymentSubnav } from "./payment-subnav";
import type { PaymentHistoryEventType } from "../types/payment.types";

export function PaymentHistoryView() {
  const [eventFilter, setEventFilter] = useState<
    PaymentHistoryEventType | "all"
  >("all");
  const { data = [], isLoading } = usePaymentHistory(eventFilter);

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <div className="flex items-center gap-2.5">
            <h1 className="text-2xl font-semibold tracking-tight text-slate-900">
              Payment Audit History
            </h1>
            <Badge variant="outline">Mock Audit Trail</Badge>
          </div>
          <p className="mt-1 text-sm text-slate-500">
            Session-level log of collections, retries, allocations, refunds, and reconciliation events.
          </p>
        </div>

        <Select
          aria-label="Filter payment audit events"
          value={eventFilter}
          onChange={(e) =>
            setEventFilter(e.target.value as PaymentHistoryEventType | "all")
          }
        >
          <option value="all">All Events</option>
          {Object.entries(PAYMENT_EVENT_LABELS).map(([val, lbl]) => (
            <option key={val} value={val}>
              {lbl}
            </option>
          ))}
        </Select>
      </div>

      <PaymentSubnav />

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
                title="No audit events match this filter"
                description="Select another event type to inspect payment history."
              />
            </div>
          ) : (
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Event</TableHead>
                  <TableHead>Related Record</TableHead>
                  <TableHead>Actor</TableHead>
                  <TableHead>Description</TableHead>
                  <TableHead className="text-right">Timestamp</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {data.map((entry) => {
                  const href =
                    entry.recordType === "refund"
                      ? `/payments/refunds/${entry.relatedRecordId}`
                      : `/payments/${entry.relatedRecordId}`;
                  return (
                    <TableRow key={entry.id}>
                      <TableCell>
                        <Badge variant="outline">
                          {PAYMENT_EVENT_LABELS[entry.event]}
                        </Badge>
                      </TableCell>
                      <TableCell className="font-mono text-xs font-semibold">
                        <Link href={href} className="text-blue-600 hover:underline">
                          {entry.relatedRecordId}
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
