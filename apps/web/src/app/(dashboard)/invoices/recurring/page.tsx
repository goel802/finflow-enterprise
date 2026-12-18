import type { Metadata } from "next";
import { Suspense } from "react";
import { Skeleton } from "@/components/ui/skeleton";
import { InvoiceRecurringView } from "@/features/invoices/components/invoice-recurring-view";

export const metadata: Metadata = {
  title: "Recurring Invoices",
  description: "Manage recurring invoice schedules and simulated draft generation.",
};

export default function InvoiceRecurringPage() {
  return (
    <Suspense fallback={<Skeleton className="h-96 w-full rounded-xl" />}>
      <InvoiceRecurringView />
    </Suspense>
  );
}
