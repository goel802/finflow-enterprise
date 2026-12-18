import type { Metadata } from "next";
import { Suspense } from "react";
import { Skeleton } from "@/components/ui/skeleton";
import { CreatePayoutBatchView } from "@/features/payouts/components/create-payout-batch-view";

export const metadata: Metadata = {
  title: "Create Payout Batch",
  description: "Multi-step partner payout batch creation workflow.",
};

export default function NewPayoutBatchPage() {
  return (
    <Suspense fallback={<Skeleton className="h-96 w-full rounded-xl" />}>
      <CreatePayoutBatchView />
    </Suspense>
  );
}
