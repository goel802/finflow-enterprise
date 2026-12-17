import type { Metadata } from "next";
import { Suspense } from "react";
import { Skeleton } from "@/components/ui/skeleton";
import { CommissionCalculationsView } from "@/features/commissions/components/commission-calculations-view";

export const metadata: Metadata = {
  title: "Commission Calculations",
  description: "View and filter partner commission calculations.",
};

export default function CommissionCalculationsPage() {
  return (
    <Suspense fallback={<Skeleton className="h-96 w-full rounded-xl" />}>
      <CommissionCalculationsView />
    </Suspense>
  );
}
