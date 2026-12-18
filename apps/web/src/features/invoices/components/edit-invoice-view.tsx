"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { AlertCircle, ArrowLeft } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { useInvoiceDetail, useUpdateDraftInvoice } from "../hooks/use-invoices";
import { InvoiceForm } from "./invoice-form";
import type { InvoiceFormValues } from "../schemas/invoice.schema";

export function EditInvoiceView({ invoiceId }: { invoiceId: string }) {
  const router = useRouter();
  const { data, isLoading, isError, error } = useInvoiceDetail(invoiceId);
  const updateMutation = useUpdateDraftInvoice(invoiceId);
  const [feedback, setFeedback] = useState<{
    error: string | null;
    success: string | null;
  }>({ error: null, success: null });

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

  const { invoice } = data;

  if (invoice.status !== "draft") {
    return (
      <Card className="border-amber-200 bg-amber-50/60">
        <CardContent className="flex flex-col items-start justify-between gap-4 p-6 sm:flex-row sm:items-center">
          <div className="flex items-start gap-3">
            <AlertCircle className="mt-0.5 h-5 w-5 text-amber-600" aria-hidden="true" />
            <div>
              <p className="text-sm font-semibold text-amber-950">
                Issued or submitted invoices cannot be edited directly
              </p>
              <p className="text-xs text-amber-800">
                {invoice.invoiceNumber ?? invoice.draftNumber} is currently in &ldquo;{invoice.status}&rdquo; status. Use a controlled void or payment reversal workflow instead.
              </p>
            </div>
          </div>
          <Button
            variant="outline"
            size="sm"
            onClick={() => router.push(`/invoices/${invoice.id}`)}
          >
            View Invoice
          </Button>
        </CardContent>
      </Card>
    );
  }

  function handleSubmit(values: InvoiceFormValues) {
    setFeedback({ error: null, success: null });
    updateMutation.mutate(values, {
      onSuccess: (updated) => {
        setFeedback({
          error: null,
          success: `Draft ${updated.draftNumber} updated in session mock store. Redirecting...`,
        });
        setTimeout(() => {
          router.push(`/invoices/${updated.id}`);
        }, 500);
      },
      onError: (err) => {
        setFeedback({
          error: err instanceof Error ? err.message : "Failed to update draft.",
          success: null,
        });
      },
    });
  }

  return (
    <div className="space-y-6">
      <div>
        <Link
          href={`/invoices/${invoice.id}`}
          className="mb-2 inline-flex items-center gap-1.5 text-xs font-medium text-slate-500 hover:text-slate-900"
        >
          <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
          Back to {invoice.draftNumber}
        </Link>
        <h1 className="text-2xl font-semibold tracking-tight text-slate-900">
          Edit Draft Invoice
        </h1>
        <p className="mt-1 text-sm text-slate-500">
          {invoice.draftNumber} &middot; {invoice.customerName}
        </p>
      </div>

      <InvoiceForm
        mode="edit"
        defaultValues={{
          customerId: invoice.customerId,
          customerName: invoice.customerName,
          customerEmail: invoice.customerEmail,
          contactPerson: invoice.contactPerson,
          billingAddress: invoice.billingAddress,
          invoiceDate: invoice.invoiceDate,
          dueDate: invoice.dueDate,
          paymentTerms: invoice.paymentTerms,
          purchaseOrderNumber: invoice.purchaseOrderNumber ?? "",
          currency: invoice.currency,
          notes: invoice.notes ?? "",
          paymentInstructions: invoice.paymentInstructions ?? "",
          templateId: invoice.templateId ?? "",
          lineItems: invoice.lineItems.map((li) => ({
            description: li.description,
            quantity: li.quantity,
            unitPrice: li.unitPrice,
            discountType: li.discountType,
            discountValue: li.discountValue,
            taxRatePercent: li.taxRatePercent,
          })),
        }}
        isSubmitting={updateMutation.isPending}
        submitError={feedback.error}
        submitSuccess={feedback.success}
        onSubmit={handleSubmit}
        onCancel={() => router.push(`/invoices/${invoice.id}`)}
      />
    </div>
  );
}
