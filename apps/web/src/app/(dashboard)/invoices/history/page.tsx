import type { Metadata } from "next";
import { Suspense } from "react";
import { Skeleton } from "@/components/ui/skeleton";
import { InvoiceHistoryView } from "@/features/invoices/components/invoice-history-view";

export const metadata: Metadata = {
  title: "Invoice History",
  description: "Audit trail of invoice lifecycle and payment events.",
};

export default function InvoiceHistoryPage() {
  return (
    <Suspense fallback={<Skeleton className="h-96 w-full rounded-xl" />}>
      <InvoiceHistoryView />
    </Suspense>
  );
}
