import type { Metadata } from "next";
import { Suspense } from "react";
import { Skeleton } from "@/components/ui/skeleton";
import { CommissionPayoutReportView } from "@/features/reports/components/commission-payout-report-view";

export const metadata: Metadata = {
  title: "Payout Reports",
  description: "Partner payout operations and unpaid commission liabilities.",
};

export default function PayoutReportsPage() {
  return (
    <Suspense fallback={<Skeleton className="h-96 w-full rounded-xl" />}>
      <CommissionPayoutReportView focus="payouts" />
    </Suspense>
  );
}
