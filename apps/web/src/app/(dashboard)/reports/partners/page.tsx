import type { Metadata } from "next";
import { Suspense } from "react";
import { Skeleton } from "@/components/ui/skeleton";
import { PartnerReportView } from "@/features/reports/components/partner-customer-report-view";

export const metadata: Metadata = {
  title: "Partner Reports",
  description: "Partner growth, attributed revenue, and commission payouts.",
};

export default function PartnerReportsPage() {
  return (
    <Suspense fallback={<Skeleton className="h-96 w-full rounded-xl" />}>
      <PartnerReportView />
    </Suspense>
  );
}
