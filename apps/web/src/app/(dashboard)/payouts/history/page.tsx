import type { Metadata } from "next";
import { Suspense } from "react";
import { Skeleton } from "@/components/ui/skeleton";
import { PayoutHistoryView } from "@/features/payouts/components/payout-history-view";

export const metadata: Metadata = {
  title: "Payout History",
  description: "Mock audit trail of payout batch and disbursement events.",
};

export default function PayoutHistoryPage() {
  return (
    <Suspense fallback={<Skeleton className="h-96 w-full rounded-xl" />}>
      <PayoutHistoryView />
    </Suspense>
  );
}
