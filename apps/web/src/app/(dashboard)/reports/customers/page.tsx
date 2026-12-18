import type { Metadata } from "next";
import { Suspense } from "react";
import { Skeleton } from "@/components/ui/skeleton";
import { CustomerReportView } from "@/features/reports/components/partner-customer-report-view";

export const metadata: Metadata = {
  title: "Customer Reports",
  description: "Customer cohort billing, collections, and outstanding balances.",
};

export default function CustomerReportsPage() {
  return (
    <Suspense fallback={<Skeleton className="h-96 w-full rounded-xl" />}>
      <CustomerReportView />
    </Suspense>
  );
}
