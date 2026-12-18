import type { Metadata } from "next";
import { Suspense } from "react";
import { Skeleton } from "@/components/ui/skeleton";
import { PayoutApprovalsView } from "@/features/payouts/components/payout-approvals-view";

export const metadata: Metadata = {
  title: "Payout Approvals",
  description: "Approve or reject pending partner payout batches.",
};

export default function PayoutApprovalsPage() {
  return (
    <Suspense fallback={<Skeleton className="h-96 w-full rounded-xl" />}>
      <PayoutApprovalsView />
    </Suspense>
  );
}
