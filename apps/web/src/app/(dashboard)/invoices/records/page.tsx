import type { Metadata } from "next";
import { Suspense } from "react";
import { Skeleton } from "@/components/ui/skeleton";
import { InvoicesListView } from "@/features/invoices/components/invoices-list-view";

export const metadata: Metadata = {
  title: "Invoice Directory",
  description: "Search, filter, and manage enterprise invoices.",
};

export default function InvoiceRecordsPage() {
  return (
    <Suspense fallback={<Skeleton className="h-96 w-full rounded-xl" />}>
      <InvoicesListView />
    </Suspense>
  );
}
