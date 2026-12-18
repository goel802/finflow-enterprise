"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { ArrowLeft } from "lucide-react";
import { MOCK_INVOICE_TEMPLATES } from "../data/invoices.mock";
import { useCreateDraftInvoice } from "../hooks/use-invoices";
import { InvoiceForm } from "./invoice-form";
import type { InvoiceFormValues } from "../schemas/invoice.schema";

export function CreateInvoiceView() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const templateId = searchParams.get("template") ?? "";
  const template = MOCK_INVOICE_TEMPLATES.find((t) => t.id === templateId);

  const createMutation = useCreateDraftInvoice();
  const [feedback, setFeedback] = useState<{
    error: string | null;
    success: string | null;
  }>({ error: null, success: null });

  const templateDefaults: Partial<InvoiceFormValues> | undefined = template
    ? {
        templateId: template.id,
        paymentTerms: template.paymentTerms,
        currency: template.currency,
        paymentInstructions: template.paymentInstructions,
        notes: template.notes,
        lineItems: template.defaultLineItems,
      }
    : undefined;

  function handleSubmit(values: InvoiceFormValues) {
    setFeedback({ error: null, success: null });
    createMutation.mutate(values, {
      onSuccess: (created) => {
        setFeedback({
          error: null,
          success: `Draft ${created.draftNumber} created in session mock store. Redirecting...`,
        });
        setTimeout(() => {
          router.push(`/invoices/${created.id}`);
        }, 500);
      },
      onError: (err) => {
        setFeedback({
          error:
            err instanceof Error ? err.message : "Failed to create draft.",
          success: null,
        });
      },
    });
  }

  return (
    <div className="space-y-6">
      <div>
        <Link
          href="/invoices/records"
          className="mb-2 inline-flex items-center gap-1.5 text-xs font-medium text-slate-500 hover:text-slate-900"
        >
          <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
          Back to Invoices
        </Link>
        <h1 className="text-2xl font-semibold tracking-tight text-slate-900">
          Create Invoice
        </h1>
        <p className="mt-1 text-sm text-slate-500">
          {template
            ? `Prefilled from template: ${template.name}`
            : "Create a draft invoice. Official invoice numbers are generated upon issuance."}
        </p>
      </div>

      <InvoiceForm
        mode="create"
        defaultValues={templateDefaults}
        isSubmitting={createMutation.isPending}
        submitError={feedback.error}
        submitSuccess={feedback.success}
        onSubmit={handleSubmit}
        onCancel={() => router.push("/invoices/records")}
      />
    </div>
  );
}
