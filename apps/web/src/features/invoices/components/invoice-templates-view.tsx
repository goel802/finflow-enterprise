"use client";

import { useState } from "react";
import Link from "next/link";
import { Eye, FileSpreadsheet, Plus } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button, buttonVariants } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardFooter,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { formatCurrency } from "@/lib/utils";
import { useInvoiceTemplates } from "../hooks/use-invoices";
import { InvoiceSubnav } from "./invoice-subnav";
import type { InvoiceTemplate } from "../types/invoice.types";

export function InvoiceTemplatesView() {
  const { data: templates = [], isLoading } = useInvoiceTemplates();
  const [previewTemplate, setPreviewTemplate] =
    useState<InvoiceTemplate | null>(null);

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight text-slate-900">
          Invoice Templates
        </h1>
        <p className="mt-1 text-sm text-slate-500">
          Preview standardized billing templates and prefill new draft invoices.
        </p>
      </div>

      <InvoiceSubnav />

      {isLoading ? (
        <div className="grid grid-cols-1 gap-6 md:grid-cols-3">
          {Array.from({ length: 3 }).map((_, i) => (
            <Skeleton key={i} className="h-56 w-full rounded-xl" />
          ))}
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-6 md:grid-cols-3">
          {templates.map((tpl) => (
            <Card key={tpl.id} className="flex flex-col">
              <CardHeader>
                <div>
                  <div className="flex items-center gap-2">
                    <FileSpreadsheet className="h-4 w-4 text-blue-600" aria-hidden="true" />
                    <CardTitle>{tpl.name}</CardTitle>
                  </div>
                  <CardDescription className="mt-1">
                    {tpl.description}
                  </CardDescription>
                </div>
              </CardHeader>
              <CardContent className="flex-1 space-y-2 text-xs text-slate-600">
                <div className="flex gap-2">
                  <Badge variant="outline">{tpl.currency}</Badge>
                  <Badge variant="outline">{tpl.paymentTerms}</Badge>
                  <Badge variant="outline">
                    {tpl.defaultLineItems.length} default item(s)
                  </Badge>
                </div>
              </CardContent>
              <CardFooter className="justify-between gap-2">
                <Button
                  variant="outline"
                  size="sm"
                  onClick={() => setPreviewTemplate(tpl)}
                >
                  <Eye className="h-3.5 w-3.5" aria-hidden="true" />
                  Preview
                </Button>
                <Link
                  href={`/invoices/new?template=${tpl.id}`}
                  className={buttonVariants({ variant: "primary", size: "sm" })}
                >
                  <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                  Use Template
                </Link>
              </CardFooter>
            </Card>
          ))}
        </div>
      )}

      {previewTemplate ? (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
        >
          <div
            className="fixed inset-0 bg-slate-950/50 backdrop-blur-xs"
            onClick={() => setPreviewTemplate(null)}
            aria-hidden="true"
          />
          <div className="relative z-10 w-full max-w-lg rounded-xl border border-slate-200 bg-white p-6 shadow-xl">
            <h3 className="text-base font-semibold text-slate-900">
              {previewTemplate.name}
            </h3>
            <p className="mt-1 text-xs text-slate-500">
              {previewTemplate.paymentTerms} &middot; {previewTemplate.currency}
            </p>
            <ul className="mt-4 divide-y divide-slate-100 text-sm">
              {previewTemplate.defaultLineItems.map((li, idx) => (
                <li key={idx} className="flex justify-between py-2">
                  <span>
                    {li.description} (x{li.quantity})
                  </span>
                  <span className="font-semibold tabular-nums">
                    {formatCurrency(li.unitPrice, {
                      currency: previewTemplate.currency,
                    })}
                  </span>
                </li>
              ))}
            </ul>
            <p className="mt-3 text-xs text-slate-500">
              Instructions: {previewTemplate.paymentInstructions}
            </p>
            <div className="mt-5 flex justify-end gap-2">
              <Button
                variant="outline"
                size="sm"
                onClick={() => setPreviewTemplate(null)}
              >
                Close
              </Button>
              <Link
                href={`/invoices/new?template=${previewTemplate.id}`}
                className={buttonVariants({ variant: "primary", size: "sm" })}
              >
                Use Template
              </Link>
            </div>
          </div>
        </div>
      ) : null}
    </div>
  );
}
