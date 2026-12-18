import type { Metadata } from "next";
import { Suspense } from "react";
import { Skeleton } from "@/components/ui/skeleton";
import { PayoutReconciliationView } from "@/features/payouts/components/payout-reconciliation-view";

export const metadata: Metadata = {
  title: "Payout Reconciliation",
  description: "Match simulated settlement references with payout records.",
};

export default function PayoutReconciliationPage() {
  return (
    <Suspense fallback={<Skeleton className="h-96 w-full rounded-xl" />}>
      <PayoutReconciliationView />
    </Suspense>
  );
}
