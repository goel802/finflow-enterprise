import type { Metadata } from "next";
import { Suspense } from "react";
import { Skeleton } from "@/components/ui/skeleton";
import { CommissionDashboardView } from "@/features/commissions/components/commission-dashboard-view";

export const metadata: Metadata = {
  title: "Commissions",
  description: "Enterprise commission overview, trends, and partner accruals.",
};

export default function CommissionsPage() {
  return (
    <Suspense fallback={<Skeleton className="h-96 w-full rounded-xl" />}>
      <CommissionDashboardView />
    </Suspense>
  );
}
