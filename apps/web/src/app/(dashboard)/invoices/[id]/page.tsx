import type { Metadata } from "next";
import { Suspense } from "react";
import { Skeleton } from "@/components/ui/skeleton";
import { InvoiceDetailView } from "@/features/invoices/components/invoice-detail-view";

export const metadata: Metadata = {
  title: "Invoice Details",
  description: "Invoice line items, lifecycle controls, and payment tracking.",
};

async function InvoiceDetailLoader({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  return <InvoiceDetailView invoiceId={id} />;
}

export default function InvoiceDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  return (
    <Suspense fallback={<Skeleton className="h-96 w-full rounded-xl" />}>
      <InvoiceDetailLoader params={params} />
    </Suspense>
  );
}
