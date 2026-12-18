import type { Metadata } from "next";
import { Suspense } from "react";
import { Skeleton } from "@/components/ui/skeleton";
import { PayoutRecordsView } from "@/features/payouts/components/payout-records-view";

export const metadata: Metadata = {
  title: "Payout Records",
  description: "Partner payout disbursements ledger.",
};

export default function PayoutRecordsPage() {
  return (
    <Suspense fallback={<Skeleton className="h-96 w-full rounded-xl" />}>
      <PayoutRecordsView />
    </Suspense>
  );
}
