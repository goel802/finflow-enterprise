"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Pause, Play, Repeat } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { formatCurrency } from "@/lib/utils";
import {
  useRecurringInvoices,
  useSimulateRecurringGeneration,
  useToggleRecurringInvoice,
} from "../hooks/use-invoices";
import { InvoiceSubnav } from "./invoice-subnav";

export function InvoiceRecurringView() {
  const router = useRouter();
  const { data: schedules = [], isLoading } = useRecurringInvoices();
  const toggleMutation = useToggleRecurringInvoice();
  const generateMutation = useSimulateRecurringGeneration();
  const [notice, setNotice] = useState<string | null>(null);

  return (
    <div className="space-y-6">
      <div>
        <div className="flex items-center gap-2.5">
          <h1 className="text-2xl font-semibold tracking-tight text-slate-900">
            Recurring Invoices
          </h1>
          <Badge variant="outline">Simulated Schedules</Badge>
        </div>
        <p className="mt-1 text-sm text-slate-500">
          Manage recurring billing schedules. Generation is simulated on demand with no background cron jobs.
        </p>
      </div>

      <InvoiceSubnav />

      {notice ? (
        <div className="rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-900">
          {notice}
        </div>
      ) : null}

      <Card>
        <CardContent className="px-0 pb-2 pt-2">
          {isLoading ? (
            <div className="space-y-3 px-6 py-4">
              {Array.from({ length: 3 }).map((_, i) => (
                <Skeleton key={i} className="h-12 w-full" />
              ))}
            </div>
          ) : (
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Schedule</TableHead>
                  <TableHead>Customer</TableHead>
                  <TableHead>Frequency</TableHead>
                  <TableHead>Next Invoice Date</TableHead>
                  <TableHead className="text-right">Est. Total</TableHead>
                  <TableHead>Status</TableHead>
                  <TableHead className="text-right">Actions</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {schedules.map((s) => (
                  <TableRow key={s.id}>
                    <TableCell className="font-medium text-slate-900">
                      {s.name}
                      <p className="font-mono text-[11px] text-slate-400">{s.id}</p>
                    </TableCell>
                    <TableCell>{s.customerName}</TableCell>
                    <TableCell className="capitalize">{s.frequency}</TableCell>
                    <TableCell className="text-slate-600">
                      {s.nextInvoiceDate}
                    </TableCell>
                    <TableCell className="text-right font-semibold tabular-nums">
                      {formatCurrency(s.estimatedTotal, { currency: s.currency })}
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
                      <div className="inline-flex items-center gap-1.5">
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
                          size="sm"
                          disabled={generateMutation.isPending}
                          onClick={() =>
                            generateMutation.mutate(s.id, {
                              onSuccess: (created) => {
                                setNotice(
                                  `Generated simulated draft ${created.draftNumber}.`
                                );
                                router.push(`/invoices/${created.id}`);
                              },
                            })
                          }
                        >
                          <Repeat className="h-3.5 w-3.5" aria-hidden="true" />
                          Generate Draft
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
    </div>
  );
}
