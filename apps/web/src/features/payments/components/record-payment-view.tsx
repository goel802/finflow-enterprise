"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useForm, useWatch } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { AlertCircle, ArrowLeft, CheckCircle2, Lock } from "lucide-react";
import { Button } from "@/components/ui/button";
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
import { Textarea } from "@/components/ui/textarea";
import { useInvoices } from "@/features/invoices/hooks/use-invoices";
import { formatCurrency } from "@/lib/utils";
import { PAYMENT_METHOD_LABELS } from "../data/payments.mock";
import { useRecordManualPayment } from "../hooks/use-payments";
import {
  recordManualPaymentSchema,
  type RecordManualPaymentValues,
} from "../schemas/payment.schema";
import { PaymentSubnav } from "./payment-subnav";

export function RecordPaymentView() {
  const router = useRouter();
  const { data: invoiceData } = useInvoices({ pageSize: 50 });
  const recordMutation = useRecordManualPayment();

  const [confirmed, setConfirmed] = useState(false);
  const [feedback, setFeedback] = useState<{
    error: string | null;
    success: string | null;
  }>({ error: null, success: null });

  const eligibleInvoices = (invoiceData?.items ?? []).filter(
    (inv) =>
      (inv.status === "issued" ||
        inv.status === "partially_paid" ||
        inv.status === "overdue") &&
      inv.outstandingAmount > 0
  );

  const {
    register,
    control,
    setValue,
    handleSubmit,
    formState: { errors },
  } = useForm<RecordManualPaymentValues>({
    resolver: zodResolver(recordManualPaymentSchema),
    defaultValues: {
      invoiceId: "",
      amount: 0,
      currency: "USD",
      paymentDate: "2026-12-18",
      paymentMethod: "bank_transfer",
      transactionReference: "",
      notes: "",
      attachmentReference: "",
    },
  });

  const selectedInvoiceId = useWatch({ control, name: "invoiceId" }) ?? "";
  const selectedInvoice = eligibleInvoices.find(
    (inv) => inv.id === selectedInvoiceId
  );

  function handleInvoiceChange(id: string) {
    setValue("invoiceId", id, { shouldValidate: true });
    const inv = eligibleInvoices.find((i) => i.id === id);
    if (inv) {
      setValue("currency", inv.currency, { shouldValidate: true });
      setValue("amount", inv.outstandingAmount, { shouldValidate: true });
    }
  }

  function onSubmit(values: RecordManualPaymentValues) {
    setFeedback({ error: null, success: null });
    recordMutation.mutate(
      {
        values,
        actorName: "Elena Vance (Finance Manager)",
        confirmed,
      },
      {
        onSuccess: (created) => {
          setFeedback({
            error: null,
            success: `Simulated payment ${created.id} confirmed and allocated to ${created.invoiceId}. Redirecting...`,
          });
          setTimeout(() => {
            router.push(`/payments/${created.id}`);
          }, 600);
        },
        onError: (err) => {
          setFeedback({
            error:
              err instanceof Error
                ? err.message
                : "Failed to record payment.",
            success: null,
          });
        },
      }
    );
  }

  return (
    <div className="space-y-6">
      <div>
        <Link
          href="/payments/transactions"
          className="mb-2 inline-flex items-center gap-1.5 text-xs font-medium text-slate-500 hover:text-slate-900"
        >
          <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
          Back to Transactions
        </Link>
        <h1 className="text-2xl font-semibold tracking-tight text-slate-900">
          Record Manual Payment
        </h1>
        <p className="mt-1 text-sm text-slate-500">
          Record a simulated customer collection against an open invoice.
        </p>
      </div>

      <PaymentSubnav />

      <div className="flex items-start gap-2.5 rounded-xl border border-blue-200 bg-blue-50/70 px-4 py-3 text-xs text-blue-900">
        <Lock className="mt-0.5 h-4 w-4 shrink-0 text-blue-600" aria-hidden="true" />
        <p>
          Security policy: Never enter raw card numbers, CVVs, UPI PINs, or banking secrets. Record gateway/bank reference IDs only.
        </p>
      </div>

      {feedback.error ? (
        <div
          role="alert"
          className="flex items-start gap-2.5 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-800"
        >
          <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-red-600" aria-hidden="true" />
          <p>{feedback.error}</p>
        </div>
      ) : null}

      {feedback.success ? (
        <div
          role="status"
          className="flex items-start gap-2.5 rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-900"
        >
          <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600" aria-hidden="true" />
          <p>{feedback.success}</p>
        </div>
      ) : null}

      <form onSubmit={handleSubmit(onSubmit)} noValidate className="space-y-6">
        <Card>
          <CardHeader>
            <div>
              <CardTitle>Invoice &amp; Customer Selection</CardTitle>
              <CardDescription>
                Integrated with Invoice Service — shows live session outstanding balance.
              </CardDescription>
            </div>
          </CardHeader>
          <CardContent className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div className="space-y-1.5">
              <Label htmlFor="rec-inv" required>
                Select Open Invoice
              </Label>
              <Select
                id="rec-inv"
                className="w-full"
                value={selectedInvoiceId}
                onChange={(e) => handleInvoiceChange(e.target.value)}
              >
                <option value="">Choose an open invoice...</option>
                {eligibleInvoices.map((inv) => (
                  <option key={inv.id} value={inv.id}>
                    {inv.invoiceNumber ?? inv.draftNumber} — {inv.customerName} (
                    {formatCurrency(inv.outstandingAmount, {
                      currency: inv.currency,
                    })}{" "}
                    due)
                  </option>
                ))}
              </Select>
              {errors.invoiceId ? (
                <p role="alert" className="text-xs text-red-600">
                  {errors.invoiceId.message}
                </p>
              ) : null}
            </div>

            <div className="rounded-lg border border-slate-200 bg-slate-50/70 p-3.5 text-sm">
              {selectedInvoice ? (
                <>
                  <p className="font-semibold text-slate-900">
                    {selectedInvoice.customerName} ({selectedInvoice.customerId})
                  </p>
                  <p className="mt-0.5 text-xs text-slate-500">
                    {selectedInvoice.customerEmail}
                  </p>
                  <p className="mt-2 text-xs text-slate-600">
                    Outstanding Balance:{" "}
                    <strong className="text-blue-700 tabular-nums">
                      {formatCurrency(selectedInvoice.outstandingAmount, {
                        currency: selectedInvoice.currency,
                      })}
                    </strong>
                  </p>
                </>
              ) : (
                <p className="text-xs text-slate-500">
                  Select an invoice to view customer details and outstanding balance.
                </p>
              )}
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>Payment Details</CardTitle>
          </CardHeader>
          <CardContent className="grid grid-cols-1 gap-4 sm:grid-cols-3">
            <div className="space-y-1.5">
              <Label htmlFor="rec-amt" required>
                Payment Amount
              </Label>
              <Input
                id="rec-amt"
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

            <div className="space-y-1.5">
              <Label htmlFor="rec-cur" required>
                Currency
              </Label>
              <Select id="rec-cur" className="w-full" {...register("currency")}>
                <option value="USD">USD</option>
                <option value="EUR">EUR</option>
                <option value="GBP">GBP</option>
              </Select>
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="rec-date" required>
                Payment Date
              </Label>
              <Input id="rec-date" type="date" {...register("paymentDate")} />
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="rec-method" required>
                Payment Method
              </Label>
              <Select
                id="rec-method"
                className="w-full"
                {...register("paymentMethod")}
              >
                {Object.entries(PAYMENT_METHOD_LABELS).map(([val, lbl]) => (
                  <option key={val} value={val}>
                    {lbl}
                  </option>
                ))}
              </Select>
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="rec-ref" required>
                Transaction Reference
              </Label>
              <Input
                id="rec-ref"
                placeholder="e.g. SIM-COL-99101"
                {...register("transactionReference")}
              />
              {errors.transactionReference ? (
                <p role="alert" className="text-xs text-red-600">
                  {errors.transactionReference.message}
                </p>
              ) : null}
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="rec-att">
                Mock Attachment Reference (Optional)
              </Label>
              <Input
                id="rec-att"
                placeholder="e.g. Remittance_Advice_Demo.pdf"
                {...register("attachmentReference")}
              />
            </div>

            <div className="space-y-1.5 sm:col-span-3">
              <Label htmlFor="rec-notes">Notes</Label>
              <Textarea
                id="rec-notes"
                placeholder="Optional settlement notes..."
                {...register("notes")}
              />
            </div>

            <div className="sm:col-span-3">
              <label className="flex items-start gap-2.5 text-sm text-slate-700">
                <input
                  type="checkbox"
                  checked={confirmed}
                  onChange={(e) => setConfirmed(e.target.checked)}
                  className="mt-1 h-4 w-4 rounded border-slate-300"
                />
                <span>
                  I explicitly confirm this simulated payment settlement and understand no real bank transfer is executed.
                </span>
              </label>
            </div>
          </CardContent>
        </Card>

        <div className="flex items-center justify-end gap-2.5">
          <Button
            variant="outline"
            onClick={() => router.push("/payments/transactions")}
          >
            Cancel
          </Button>
          <Button type="submit" disabled={recordMutation.isPending}>
            {recordMutation.isPending ? "Recording..." : "Confirm & Record Payment"}
          </Button>
        </div>
      </form>
    </div>
  );
}
