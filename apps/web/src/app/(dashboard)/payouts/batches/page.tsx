import type { Metadata } from "next";
import { Suspense } from "react";
import { Skeleton } from "@/components/ui/skeleton";
import { PayoutBatchesView } from "@/features/payouts/components/payout-batches-view";

export const metadata: Metadata = {
  title: "Payout Batches",
  description: "Partner payout batches and disbursement schedules.",
};

export default function PayoutBatchesPage() {
  return (
    <Suspense fallback={<Skeleton className="h-96 w-full rounded-xl" />}>
      <PayoutBatchesView />
    </Suspense>
  );
}
