import type { Metadata } from "next";
import { Suspense } from "react";
import { Skeleton } from "@/components/ui/skeleton";
import { InvoiceTemplatesView } from "@/features/invoices/components/invoice-templates-view";

export const metadata: Metadata = {
  title: "Invoice Templates",
  description: "Preview and apply standardized invoice templates.",
};

export default function InvoiceTemplatesPage() {
  return (
    <Suspense fallback={<Skeleton className="h-96 w-full rounded-xl" />}>
      <InvoiceTemplatesView />
    </Suspense>
  );
}
