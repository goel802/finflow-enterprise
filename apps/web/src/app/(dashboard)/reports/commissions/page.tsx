import type { Metadata } from "next";
import { Suspense } from "react";
import { Skeleton } from "@/components/ui/skeleton";
import { CommissionPayoutReportView } from "@/features/reports/components/commission-payout-report-view";

export const metadata: Metadata = {
  title: "Commission Reports",
  description: "Commission accruals by partner and rule without double counting.",
};

export default function CommissionReportsPage() {
  return (
    <Suspense fallback={<Skeleton className="h-96 w-full rounded-xl" />}>
      <CommissionPayoutReportView focus="commissions" />
    </Suspense>
  );
}
