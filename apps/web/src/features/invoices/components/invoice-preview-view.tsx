"use client";

import Link from "next/link";
import { ArrowLeft, Layers, Printer } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { formatCurrency } from "@/lib/utils";
import { useInvoiceDetail } from "../hooks/use-invoices";
import { InvoiceStatusBadge } from "./invoice-badges";

export function InvoicePreviewView({ invoiceId }: { invoiceId: string }) {
  const { data, isLoading, isError, error } = useInvoiceDetail(invoiceId);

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

  const { invoice, payments } = data;

  return (
    <div className="space-y-6">
      {/* Toolbar hidden during print / PDF export */}
      <div className="flex flex-wrap items-center justify-between gap-3 print:hidden">
        <Link
          href={`/invoices/${invoice.id}`}
          className="inline-flex items-center gap-1.5 text-sm font-medium text-slate-600 hover:text-slate-900"
        >
          <ArrowLeft className="h-4 w-4" aria-hidden="true" />
          Back to Invoice Details
        </Link>

        <Button onClick={() => window.print()}>
          <Printer className="h-4 w-4" aria-hidden="true" />
          Print / Save as PDF
        </Button>
      </div>

      {/* Printable Invoice Document */}
      <div className="mx-auto max-w-4xl rounded-xl border border-slate-200 bg-white p-8 shadow-sm print:border-0 print:p-0 print:shadow-none">
        <div className="flex flex-col justify-between gap-6 border-b border-slate-200 pb-6 sm:flex-row">
          <div>
            <div className="flex items-center gap-2.5">
              <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-[#0B1324] text-white">
                <Layers className="h-5 w-5" aria-hidden="true" />
              </div>
              <div>
                <p className="text-lg font-bold text-slate-900">
                  FinFlow Enterprise
                </p>
                <p className="text-xs text-slate-500">
                  Illustrative Billing Document (Mock Preview)
                </p>
              </div>
            </div>
            <p className="mt-3 text-xs text-slate-500">
              Acme Global Corp &middot; 100 Enterprise Way, Chicago, IL 60601
            </p>
          </div>

          <div className="text-left sm:text-right">
            <p className="text-xs font-semibold tracking-wider text-slate-400 uppercase">
              {invoice.invoiceNumber ? "Invoice" : "Draft"}
            </p>
            <p className="mt-1 font-mono text-xl font-bold text-slate-900">
              {invoice.invoiceNumber ?? invoice.draftNumber}
            </p>
            <div className="mt-2">
              <InvoiceStatusBadge status={invoice.status} />
            </div>
          </div>
        </div>

        {/* Bill To & Dates */}
        <div className="grid grid-cols-1 gap-6 border-b border-slate-200 py-6 sm:grid-cols-2">
          <div>
            <p className="text-xs font-semibold tracking-wider text-slate-400 uppercase">
              Bill To
            </p>
            <p className="mt-1.5 text-sm font-semibold text-slate-900">
              {invoice.customerName}
            </p>
            <p className="text-xs text-slate-600">{invoice.contactPerson}</p>
            <p className="text-xs text-slate-600">{invoice.customerEmail}</p>
            <p className="mt-1 text-xs text-slate-500">
              {invoice.billingAddress}
            </p>
          </div>

          <dl className="space-y-1.5 text-sm sm:text-right">
            <div className="flex justify-between sm:justify-end sm:gap-6">
              <dt className="text-slate-500">Invoice Date:</dt>
              <dd className="font-medium text-slate-900">{invoice.invoiceDate}</dd>
            </div>
            <div className="flex justify-between sm:justify-end sm:gap-6">
              <dt className="text-slate-500">Due Date:</dt>
              <dd className="font-medium text-slate-900">{invoice.dueDate}</dd>
            </div>
            <div className="flex justify-between sm:justify-end sm:gap-6">
              <dt className="text-slate-500">Payment Terms:</dt>
              <dd className="font-medium text-slate-900">{invoice.paymentTerms}</dd>
            </div>
            {invoice.purchaseOrderNumber ? (
              <div className="flex justify-between sm:justify-end sm:gap-6">
                <dt className="text-slate-500">PO Number:</dt>
                <dd className="font-mono text-xs text-slate-900">
                  {invoice.purchaseOrderNumber}
                </dd>
              </div>
            ) : null}
          </dl>
        </div>

        {/* Line Items */}
        <div className="overflow-x-auto py-6">
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b border-slate-200 text-left text-xs font-semibold text-slate-500 uppercase">
                <th className="py-2">Description</th>
                <th className="py-2 text-right">Qty</th>
                <th className="py-2 text-right">Unit Price</th>
                <th className="py-2 text-right">Discount</th>
                <th className="py-2 text-right">Tax</th>
                <th className="py-2 text-right">Total</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {invoice.lineItems.map((li) => (
                <tr key={li.id}>
                  <td className="py-3 font-medium text-slate-900">
                    {li.description}
                  </td>
                  <td className="py-3 text-right tabular-nums">{li.quantity}</td>
                  <td className="py-3 text-right tabular-nums">
                    {formatCurrency(li.unitPrice, { currency: invoice.currency })}
                  </td>
                  <td className="py-3 text-right text-slate-500 tabular-nums">
                    {formatCurrency(li.lineDiscount, { currency: invoice.currency })}
                  </td>
                  <td className="py-3 text-right text-slate-500 tabular-nums">
                    {formatCurrency(li.lineTax, { currency: invoice.currency })}
                  </td>
                  <td className="py-3 text-right font-semibold tabular-nums">
                    {formatCurrency(li.lineTotal, { currency: invoice.currency })}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        {/* Totals */}
        <div className="flex justify-end border-t border-slate-200 pt-6">
          <dl className="w-full max-w-xs space-y-2 text-sm">
            <div className="flex justify-between">
              <dt className="text-slate-500">Subtotal</dt>
              <dd className="tabular-nums">
                {formatCurrency(invoice.subtotal, { currency: invoice.currency })}
              </dd>
            </div>
            <div className="flex justify-between">
              <dt className="text-slate-500">Discounts</dt>
              <dd className="tabular-nums">
                -{formatCurrency(invoice.discountTotal, { currency: invoice.currency })}
              </dd>
            </div>
            <div className="flex justify-between">
              <dt className="text-slate-500">Tax</dt>
              <dd className="tabular-nums">
                {formatCurrency(invoice.taxTotal, { currency: invoice.currency })}
              </dd>
            </div>
            <div className="flex justify-between border-t border-slate-200 pt-2 font-semibold text-slate-900">
              <dt>Total</dt>
              <dd className="tabular-nums">
                {formatCurrency(invoice.invoiceTotal, { currency: invoice.currency })}
              </dd>
            </div>
            <div className="flex justify-between text-emerald-700">
              <dt>Paid</dt>
              <dd className="tabular-nums">
                {formatCurrency(invoice.paidAmount, { currency: invoice.currency })}
              </dd>
            </div>
            <div className="flex justify-between border-t border-slate-200 pt-2 text-base font-bold text-blue-700">
              <dt>Outstanding Balance</dt>
              <dd className="tabular-nums">
                {formatCurrency(invoice.outstandingAmount, { currency: invoice.currency })}
              </dd>
            </div>
          </dl>
        </div>

        {/* Payment History & Instructions */}
        <div className="mt-8 grid grid-cols-1 gap-6 border-t border-slate-200 pt-6 sm:grid-cols-2">
          <div>
            <p className="text-xs font-semibold tracking-wider text-slate-400 uppercase">
              Payment Instructions
            </p>
            <p className="mt-1 text-xs text-slate-600">
              {invoice.paymentInstructions || "Standard Net terms apply."}
            </p>
            {invoice.notes ? (
              <>
                <p className="mt-3 text-xs font-semibold tracking-wider text-slate-400 uppercase">
                  Notes
                </p>
                <p className="mt-1 text-xs text-slate-600">{invoice.notes}</p>
              </>
            ) : null}
          </div>

          <div>
            <p className="text-xs font-semibold tracking-wider text-slate-400 uppercase">
              Recorded Payments ({payments.length})
            </p>
            {payments.length === 0 ? (
              <p className="mt-1 text-xs text-slate-500">
                No payments recorded yet.
              </p>
            ) : (
              <ul className="mt-1.5 space-y-1 text-xs text-slate-600">
                {payments.map((p) => (
                  <li key={p.id} className="flex justify-between">
                    <span>
                      {p.paymentDate} &middot; {p.transactionReference}
                    </span>
                    <span className="font-semibold tabular-nums">
                      {formatCurrency(p.amount, { currency: invoice.currency })}
                    </span>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
