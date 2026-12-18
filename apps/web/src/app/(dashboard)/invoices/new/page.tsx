import type { Metadata } from "next";
import { Suspense } from "react";
import { Skeleton } from "@/components/ui/skeleton";
import { CreateInvoiceView } from "@/features/invoices/components/create-invoice-view";

export const metadata: Metadata = {
  title: "Create Invoice",
  description: "Create a new draft customer invoice.",
};

export default function NewInvoicePage() {
  return (
    <Suspense fallback={<Skeleton className="h-96 w-full rounded-xl" />}>
      <CreateInvoiceView />
    </Suspense>
  );
}
