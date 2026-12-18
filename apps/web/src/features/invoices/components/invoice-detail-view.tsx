"use client";

import { useState } from "react";
import Link from "next/link";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import {
  AlertCircle,
  ArrowLeft,
  Ban,
  CreditCard,
  FileCheck,
  Pencil,
  Printer,
  RotateCcw,
  Search,
  Send,
} from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button, buttonVariants } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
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
import { Textarea } from "@/components/ui/textarea";
import { formatCurrency, formatDate } from "@/lib/utils";
import { INVOICE_PAYMENT_METHOD_LABELS } from "../data/invoices.mock";
import {
  useInvoiceDetail,
  useIssueInvoice,
  useRecordInvoicePayment,
  useReverseInvoicePayment,
  useSubmitInvoiceForApproval,
  useVoidInvoice,
} from "../hooks/use-invoices";
import {
  recordPaymentSchema,
  type RecordPaymentFormValues,
} from "../schemas/invoice.schema";
import {
  InvoicePaymentStatusBadge,
  InvoiceStatusBadge,
} from "./invoice-badges";

export function InvoiceDetailView({ invoiceId }: { invoiceId: string }) {
  const { data, isLoading, isError, error } = useInvoiceDetail(invoiceId);
  const submitMutation = useSubmitInvoiceForApproval(invoiceId);
  const issueMutation = useIssueInvoice(invoiceId);
  const voidMutation = useVoidInvoice(invoiceId);
  const recordPaymentMutation = useRecordInvoicePayment(invoiceId);
  const reversePaymentMutation = useReverseInvoicePayment(invoiceId);

  const [paymentSearch, setPaymentSearch] = useState("");
  const [paymentConfirmed, setPaymentConfirmed] = useState(false);
  const [voidOpen, setVoidOpen] = useState(false);
  const [voidReason, setVoidReason] = useState("");
  const [reverseTargetId, setReverseTargetId] = useState<string | null>(null);
  const [reverseReason, setReverseReason] = useState("");
  const [actionError, setActionError] = useState<string | null>(null);

  const {
    register,
    reset,
    handleSubmit,
    formState: { errors },
  } = useForm<RecordPaymentFormValues>({
    resolver: zodResolver(recordPaymentSchema),
    defaultValues: {
      amount: 0,
      paymentDate: "2026-12-18",
      paymentMethod: "ach",
      transactionReference: "",
      notes: "",
    },
  });

  if (isLoading) return <Skeleton className="h-96 w-full rounded-xl" />;

  if (isError || !data) {
    return (
      <Card className="border-red-200 bg-red-50/50">
        <CardContent className="p-6 text-sm text-red-800">
          {error instanceof Error ? error.message : "Invoice not found."}
        </CardContent>
      </Card>
    );
  }

  const { invoice, payments, history } = data;
  const canRecordPayment =
    (invoice.status === "issued" ||
      invoice.status === "partially_paid" ||
      invoice.status === "overdue") &&
    invoice.outstandingAmount > 0;
  const canVoid =
    invoice.status === "issued" ||
    invoice.status === "partially_paid" ||
    invoice.status === "overdue" ||
    invoice.status === "paid";

  const filteredPayments = payments.filter((p) => {
    if (!paymentSearch.trim()) return true;
    const q = paymentSearch.trim().toLowerCase();
    return (
      p.transactionReference.toLowerCase().includes(q) ||
      p.id.toLowerCase().includes(q)
    );
  });

  function onRecordPayment(values: RecordPaymentFormValues) {
    setActionError(null);
    recordPaymentMutation.mutate(
      {
        values,
        actorName: "Elena Vance (Finance Manager)",
        confirmed: paymentConfirmed,
      },
      {
        onSuccess: () => {
          reset();
          setPaymentConfirmed(false);
        },
        onError: (err) => {
          setActionError(
            err instanceof Error ? err.message : "Payment failed."
          );
        },
      }
    );
  }

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col gap-4 lg:flex-row lg:items-start lg:justify-between">
        <div>
          <Link
            href="/invoices/records"
            className="mb-2 inline-flex items-center gap-1.5 text-xs font-medium text-slate-500 hover:text-slate-900"
          >
            <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
            Back to Invoices
          </Link>
          <div className="flex flex-wrap items-center gap-2.5">
            <h1 className="text-2xl font-semibold tracking-tight text-slate-900">
              {invoice.invoiceNumber ?? invoice.draftNumber}
            </h1>
            <span className="rounded bg-slate-100 px-2 py-0.5 font-mono text-xs text-slate-600">
              {invoice.id}
            </span>
            <InvoiceStatusBadge status={invoice.status} />
          </div>
          <p className="mt-1 text-sm text-slate-500">
            {invoice.customerName} ({invoice.customerId}) &middot; Due{" "}
            {invoice.dueDate}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <Link
            href={`/invoices/${invoice.id}/preview`}
            className={buttonVariants({ variant: "outline", size: "sm" })}
          >
            <Printer className="h-4 w-4" aria-hidden="true" />
            Preview / Print
          </Link>

          {invoice.status === "draft" ? (
            <>
              <Link
                href={`/invoices/${invoice.id}/edit`}
                className={buttonVariants({ variant: "outline", size: "sm" })}
              >
                <Pencil className="h-4 w-4" aria-hidden="true" />
                Edit Draft
              </Link>
              <Button
                size="sm"
                disabled={submitMutation.isPending}
                onClick={() =>
                  submitMutation.mutate("Marcus Holloway (Billing Analyst)")
                }
              >
                <Send className="h-4 w-4" aria-hidden="true" />
                Submit for Approval
              </Button>
            </>
          ) : null}

          {invoice.status === "approved" ? (
            <Button
              size="sm"
              disabled={issueMutation.isPending}
              onClick={() => issueMutation.mutate("Elena Vance (Finance Manager)")}
            >
              <FileCheck className="h-4 w-4" aria-hidden="true" />
              Issue Invoice
            </Button>
          ) : null}

          {canVoid ? (
            <Button
              variant="danger"
              size="sm"
              onClick={() => {
                setActionError(null);
                setVoidReason("");
                setVoidOpen(true);
              }}
            >
              <Ban className="h-4 w-4" aria-hidden="true" />
              Void
            </Button>
          ) : null}
        </div>
      </div>

      {actionError ? (
        <div
          role="alert"
          className="flex items-center gap-2.5 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-800"
        >
          <AlertCircle className="h-4 w-4 shrink-0 text-red-600" aria-hidden="true" />
          <p>{actionError}</p>
        </div>
      ) : null}

      {/* Summary & Customer Info */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle>Customer &amp; Billing Details</CardTitle>
          </CardHeader>
          <CardContent>
            <dl className="divide-y divide-slate-100 text-sm">
              <div className="flex justify-between py-2">
                <dt className="text-slate-500">Customer</dt>
                <dd className="font-medium text-slate-900">
                  {invoice.customerName}
                </dd>
              </div>
              <div className="flex justify-between py-2">
                <dt className="text-slate-500">Contact Person</dt>
                <dd>{invoice.contactPerson}</dd>
              </div>
              <div className="flex justify-between py-2">
                <dt className="text-slate-500">Email</dt>
                <dd>{invoice.customerEmail}</dd>
              </div>
              <div className="flex justify-between gap-4 py-2">
                <dt className="text-slate-500">Billing Address</dt>
                <dd className="text-right">{invoice.billingAddress}</dd>
              </div>
              <div className="flex justify-between py-2">
                <dt className="text-slate-500">Payment Terms / PO</dt>
                <dd>
                  {invoice.paymentTerms}
                  {invoice.purchaseOrderNumber
                    ? ` · ${invoice.purchaseOrderNumber}`
                    : ""}
                </dd>
              </div>
            </dl>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>Balance Summary</CardTitle>
          </CardHeader>
          <CardContent>
            <dl className="divide-y divide-slate-100 text-sm">
              <div className="flex justify-between py-2">
                <dt className="text-slate-500">Subtotal</dt>
                <dd className="tabular-nums">
                  {formatCurrency(invoice.subtotal, { currency: invoice.currency })}
                </dd>
              </div>
              <div className="flex justify-between py-2">
                <dt className="text-slate-500">Discounts</dt>
                <dd className="tabular-nums">
                  -{formatCurrency(invoice.discountTotal, { currency: invoice.currency })}
                </dd>
              </div>
              <div className="flex justify-between py-2">
                <dt className="text-slate-500">Tax</dt>
                <dd className="tabular-nums">
                  {formatCurrency(invoice.taxTotal, { currency: invoice.currency })}
                </dd>
              </div>
              <div className="flex justify-between py-2">
                <dt className="font-semibold text-slate-900">Invoice Total</dt>
                <dd className="font-semibold tabular-nums">
                  {formatCurrency(invoice.invoiceTotal, { currency: invoice.currency })}
                </dd>
              </div>
              <div className="flex justify-between py-2">
                <dt className="text-slate-500">Paid Amount</dt>
                <dd className="font-medium text-emerald-600 tabular-nums">
                  {formatCurrency(invoice.paidAmount, { currency: invoice.currency })}
                </dd>
              </div>
              <div className="flex justify-between py-2">
                <dt className="font-semibold text-slate-900">
                  Outstanding Balance
                </dt>
                <dd className="text-lg font-semibold text-blue-700 tabular-nums">
                  {formatCurrency(invoice.outstandingAmount, { currency: invoice.currency })}
                </dd>
              </div>
            </dl>
          </CardContent>
        </Card>
      </div>

      {/* Line Items */}
      <Card>
        <CardHeader>
          <CardTitle>Line Items</CardTitle>
        </CardHeader>
        <CardContent className="px-0 pb-2">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Description</TableHead>
                <TableHead className="text-right">Qty</TableHead>
                <TableHead className="text-right">Unit Price</TableHead>
                <TableHead className="text-right">Discount</TableHead>
                <TableHead className="text-right">Tax</TableHead>
                <TableHead className="text-right">Total</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {invoice.lineItems.map((li) => (
                <TableRow key={li.id}>
                  <TableCell className="font-medium text-slate-900">
                    {li.description}
                  </TableCell>
                  <TableCell className="text-right tabular-nums">
                    {li.quantity}
                  </TableCell>
                  <TableCell className="text-right tabular-nums">
                    {formatCurrency(li.unitPrice, { currency: invoice.currency })}
                  </TableCell>
                  <TableCell className="text-right text-slate-500 tabular-nums">
                    {formatCurrency(li.lineDiscount, { currency: invoice.currency })}
                  </TableCell>
                  <TableCell className="text-right text-slate-500 tabular-nums">
                    {formatCurrency(li.lineTax, { currency: invoice.currency })} ({li.taxRatePercent}%)
                  </TableCell>
                  <TableCell className="text-right font-semibold tabular-nums">
                    {formatCurrency(li.lineTotal, { currency: invoice.currency })}
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </CardContent>
      </Card>

      {/* Payment Tracking */}
      <div className="grid grid-cols-1 gap-6 xl:grid-cols-12">
        <Card className="xl:col-span-5">
          <CardHeader>
            <div className="flex items-center gap-2">
              <CreditCard className="h-4 w-4 text-blue-600" aria-hidden="true" />
              <CardTitle>Record Simulated Payment</CardTitle>
            </div>
            <CardDescription>
              Payment records are immutable; reversals create separate negative entries.
            </CardDescription>
          </CardHeader>
          <CardContent>
            {!canRecordPayment ? (
              <p className="text-sm text-slate-500">
                Payments can only be recorded on Issued, Partially Paid, or Overdue invoices with an outstanding balance.
              </p>
            ) : (
              <form
                onSubmit={handleSubmit(onRecordPayment)}
                noValidate
                className="space-y-3"
              >
                <div className="space-y-1">
                  <Label htmlFor="pay-amount" required>
                    Amount ({invoice.currency})
                  </Label>
                  <Input
                    id="pay-amount"
                    type="number"
                    step="0.01"
                    {...register("amount", { valueAsNumber: true })}
                  />
                  {errors.amount ? (
                    <p role="alert" className="text-xs text-red-600">
                      {errors.amount.message}
                    </p>
                  ) : null}
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <div className="space-y-1">
                    <Label htmlFor="pay-date" required>
                      Date
                    </Label>
                    <Input id="pay-date" type="date" {...register("paymentDate")} />
                  </div>
                  <div className="space-y-1">
                    <Label htmlFor="pay-method" required>
                      Method
                    </Label>
                    <Select id="pay-method" className="w-full" {...register("paymentMethod")}>
                      {Object.entries(INVOICE_PAYMENT_METHOD_LABELS).map(
                        ([val, lbl]) => (
                          <option key={val} value={val}>
                            {lbl}
                          </option>
                        )
                      )}
                    </Select>
                  </div>
                </div>

                <div className="space-y-1">
                  <Label htmlFor="pay-ref" required>
                    Transaction Reference
                  </Label>
                  <Input
                    id="pay-ref"
                    placeholder="e.g. SIM-TX-99401"
                    {...register("transactionReference")}
                  />
                  {errors.transactionReference ? (
                    <p role="alert" className="text-xs text-red-600">
                      {errors.transactionReference.message}
                    </p>
                  ) : null}
                </div>

                <label className="flex items-start gap-2 pt-1 text-xs text-slate-600">
                  <input
                    type="checkbox"
                    checked={paymentConfirmed}
                    onChange={(e) => setPaymentConfirmed(e.target.checked)}
                    className="mt-0.5 h-4 w-4 rounded border-slate-300"
                  />
                  <span>
                    I confirm this simulated payment settlement has been verified.
                  </span>
                </label>

                <Button
                  type="submit"
                  className="w-full"
                  disabled={recordPaymentMutation.isPending}
                >
                  {recordPaymentMutation.isPending
                    ? "Recording..."
                    : "Record Confirmed Payment"}
                </Button>
              </form>
            )}
          </CardContent>
        </Card>

        <Card className="xl:col-span-7">
          <CardHeader>
            <div>
              <CardTitle>Payment History ({payments.length})</CardTitle>
              <CardDescription>Search by payment reference or ID</CardDescription>
            </div>
            <div className="relative w-full sm:w-56">
              <Search
                aria-hidden="true"
                className="pointer-events-none absolute top-2.5 left-3 h-4 w-4 text-slate-400"
              />
              <Input
                type="search"
                aria-label="Search payment reference"
                placeholder="Search reference..."
                value={paymentSearch}
                onChange={(e) => setPaymentSearch(e.target.value)}
                className="pl-9"
              />
            </div>
          </CardHeader>
          <CardContent className="px-0 pb-2">
            {filteredPayments.length === 0 ? (
              <p className="px-6 py-6 text-sm text-slate-500">
                No payment records found for this invoice.
              </p>
            ) : (
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Reference</TableHead>
                    <TableHead>Method</TableHead>
                    <TableHead>Date</TableHead>
                    <TableHead>Status</TableHead>
                    <TableHead className="text-right">Amount</TableHead>
                    <TableHead className="text-right">Action</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {filteredPayments.map((p) => (
                    <TableRow key={p.id}>
                      <TableCell className="font-mono text-xs font-semibold">
                        {p.transactionReference}
                        <p className="text-[11px] font-normal text-slate-400">
                          {p.id}
                        </p>
                      </TableCell>
                      <TableCell>
                        {INVOICE_PAYMENT_METHOD_LABELS[p.paymentMethod]}
                      </TableCell>
                      <TableCell className="text-slate-500">
                        {p.paymentDate}
                      </TableCell>
                      <TableCell>
                        <InvoicePaymentStatusBadge status={p.status} />
                      </TableCell>
                      <TableCell className="text-right font-semibold tabular-nums">
                        {formatCurrency(p.amount, { currency: invoice.currency })}
                      </TableCell>
                      <TableCell className="text-right">
                        {p.status === "confirmed" && p.amount > 0 ? (
                          <Button
                            variant="ghost"
                            size="sm"
                            onClick={() => {
                              setReverseReason("");
                              setReverseTargetId(p.id);
                            }}
                            aria-label={`Reverse payment ${p.id}`}
                          >
                            <RotateCcw className="h-3.5 w-3.5 text-red-600" aria-hidden="true" />
                          </Button>
                        ) : null}
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            )}
          </CardContent>
        </Card>
      </div>

      {/* Audit History */}
      <Card>
        <CardHeader>
          <CardTitle>Invoice Audit History</CardTitle>
        </CardHeader>
        <CardContent>
          {history.length === 0 ? (
            <p className="text-sm text-slate-500">
              No additional audit events recorded in this session.
            </p>
          ) : (
            <ul className="divide-y divide-slate-100">
              {history.map((h) => (
                <li key={h.id} className="py-2.5 first:pt-0 last:pb-0">
                  <div className="flex items-center justify-between">
                    <Badge variant="outline">{h.action.replace(/_/g, " ")}</Badge>
                    <span className="text-xs text-slate-400">
                      {formatDate(h.timestamp)}
                    </span>
                  </div>
                  <p className="mt-1 text-sm text-slate-700">{h.description}</p>
                  <p className="mt-0.5 text-xs text-slate-400">Actor: {h.actor}</p>
                </li>
              ))}
            </ul>
          )}
        </CardContent>
      </Card>

      {/* Void Modal */}
      {voidOpen ? (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
        >
          <div
            className="fixed inset-0 bg-slate-950/50 backdrop-blur-xs"
            onClick={() => setVoidOpen(false)}
            aria-hidden="true"
          />
          <div className="relative z-10 w-full max-w-md rounded-xl border border-slate-200 bg-white p-6 shadow-xl">
            <h3 className="text-base font-semibold text-slate-900">
              Void Invoice {invoice.invoiceNumber ?? invoice.draftNumber}
            </h3>
            <p className="mt-1 text-sm text-slate-500">
              Voiding preserves the original invoice record and audit trail. Provide a mandatory reason.
            </p>
            <div className="mt-4 space-y-2">
              <Label htmlFor="void-reason" required>
                Void Reason
              </Label>
              <Textarea
                id="void-reason"
                value={voidReason}
                onChange={(e) => setVoidReason(e.target.value)}
                placeholder="Reason for voiding this invoice..."
              />
            </div>
            <div className="mt-5 flex justify-end gap-2">
              <Button variant="outline" onClick={() => setVoidOpen(false)}>
                Cancel
              </Button>
              <Button
                variant="danger"
                disabled={voidMutation.isPending}
                onClick={() => {
                  if (!voidReason.trim()) {
                    setActionError("A void reason is required.");
                    return;
                  }
                  voidMutation.mutate(
                    {
                      actorName: "Elena Vance (Finance Manager)",
                      reason: voidReason,
                    },
                    {
                      onSuccess: () => setVoidOpen(false),
                      onError: (err) => {
                        setActionError(
                          err instanceof Error ? err.message : "Void failed."
                        );
                        setVoidOpen(false);
                      },
                    }
                  );
                }}
              >
                Confirm Void
              </Button>
            </div>
          </div>
        </div>
      ) : null}

      {/* Reverse Payment Modal */}
      {reverseTargetId ? (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
        >
          <div
            className="fixed inset-0 bg-slate-950/50 backdrop-blur-xs"
            onClick={() => setReverseTargetId(null)}
            aria-hidden="true"
          />
          <div className="relative z-10 w-full max-w-md rounded-xl border border-slate-200 bg-white p-6 shadow-xl">
            <h3 className="text-base font-semibold text-slate-900">
              Reverse Payment {reverseTargetId}
            </h3>
            <p className="mt-1 text-sm text-slate-500">
              Creates a separate negative reversal record and recalculates the invoice balance.
            </p>
            <div className="mt-4 space-y-2">
              <Label htmlFor="rev-pay-reason" required>
                Reversal Reason
              </Label>
              <Textarea
                id="rev-pay-reason"
                value={reverseReason}
                onChange={(e) => setReverseReason(e.target.value)}
                placeholder="e.g. ACH return / duplicate entry..."
              />
            </div>
            <div className="mt-5 flex justify-end gap-2">
              <Button variant="outline" onClick={() => setReverseTargetId(null)}>
                Cancel
              </Button>
              <Button
                variant="danger"
                disabled={reversePaymentMutation.isPending}
                onClick={() => {
                  if (!reverseReason.trim()) {
                    setActionError("A reversal reason is required.");
                    return;
                  }
                  reversePaymentMutation.mutate(
                    {
                      paymentId: reverseTargetId,
                      actorName: "Elena Vance (Finance Manager)",
                      reason: reverseReason,
                    },
                    {
                      onSuccess: () => setReverseTargetId(null),
                      onError: (err) => {
                        setActionError(
                          err instanceof Error ? err.message : "Reversal failed."
                        );
                        setReverseTargetId(null);
                      },
                    }
                  );
                }}
              >
                Confirm Reversal
              </Button>
            </div>
          </div>
        </div>
      ) : null}
    </div>
  );
}
