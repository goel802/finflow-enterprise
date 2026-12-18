import type { Metadata } from "next";
import { Suspense } from "react";
import { Skeleton } from "@/components/ui/skeleton";
import { PayoutDashboardView } from "@/features/payouts/components/payout-dashboard-view";

export const metadata: Metadata = {
  title: "Payouts",
  description: "Enterprise partner payout dashboard and treasury simulation.",
};

export default function PayoutsPage() {
  return (
    <Suspense fallback={<Skeleton className="h-96 w-full rounded-xl" />}>
      <PayoutDashboardView />
    </Suspense>
  );
}
