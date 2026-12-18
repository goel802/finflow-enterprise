import type { Metadata } from "next";
import { Suspense } from "react";
import { Skeleton } from "@/components/ui/skeleton";
import { FinancialReportView } from "@/features/reports/components/financial-report-view";

export const metadata: Metadata = {
  title: "Financial Reports",
  description: "Revenue, collections, refunds, commission expense, and MoM/YoY summary.",
};

export default function FinancialReportsPage() {
  return (
    <Suspense fallback={<Skeleton className="h-96 w-full rounded-xl" />}>
      <FinancialReportView mode="financial" />
    </Suspense>
  );
}
