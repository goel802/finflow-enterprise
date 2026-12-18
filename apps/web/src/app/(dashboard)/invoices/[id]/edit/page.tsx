import type { Metadata } from "next";
import { Suspense } from "react";
import { Skeleton } from "@/components/ui/skeleton";
import { EditInvoiceView } from "@/features/invoices/components/edit-invoice-view";

export const metadata: Metadata = {
  title: "Edit Draft Invoice",
  description: "Edit draft invoice details and line items.",
};

async function EditInvoiceLoader({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  return <EditInvoiceView invoiceId={id} />;
}

export default function EditInvoicePage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  return (
    <Suspense fallback={<Skeleton className="h-96 w-full rounded-xl" />}>
      <EditInvoiceLoader params={params} />
    </Suspense>
  );
}
