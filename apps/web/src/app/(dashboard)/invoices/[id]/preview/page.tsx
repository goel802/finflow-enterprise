import type { Metadata } from "next";
import { Suspense } from "react";
import { Skeleton } from "@/components/ui/skeleton";
import { InvoicePreviewView } from "@/features/invoices/components/invoice-preview-view";

export const metadata: Metadata = {
  title: "Invoice Preview",
  description: "Printable enterprise invoice document preview.",
};

async function InvoicePreviewLoader({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  return <InvoicePreviewView invoiceId={id} />;
}

export default function InvoicePreviewPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  return (
    <Suspense fallback={<Skeleton className="h-96 w-full rounded-xl" />}>
      <InvoicePreviewLoader params={params} />
    </Suspense>
  );
}
