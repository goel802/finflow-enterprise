import type { Metadata } from "next";
import { Suspense } from "react";
import { Skeleton } from "@/components/ui/skeleton";
import { FinancialReportView } from "@/features/reports/components/financial-report-view";

export const metadata: Metadata = {
  title: "Revenue Reports",
  description: "Enterprise revenue analytics and partner tier breakdown.",
};

export default function RevenueReportsPage() {
  return (
    <Suspense fallback={<Skeleton className="h-96 w-full rounded-xl" />}>
      <FinancialReportView mode="revenue" />
    </Suspense>
  );
}
