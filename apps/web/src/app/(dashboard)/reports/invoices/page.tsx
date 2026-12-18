import type { Metadata } from "next";
import { Suspense } from "react";
import { Skeleton } from "@/components/ui/skeleton";
import { InvoiceReportView } from "@/features/reports/components/invoice-report-view";

export const metadata: Metadata = {
  title: "Invoice Reports",
  description: "Invoice lifecycle metrics and receivables aging buckets.",
};

export default function InvoiceReportsPage() {
  return (
    <Suspense fallback={<Skeleton className="h-96 w-full rounded-xl" />}>
      <InvoiceReportView />
    </Suspense>
  );
}
