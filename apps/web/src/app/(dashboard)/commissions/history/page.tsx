import type { Metadata } from "next";
import { Suspense } from "react";
import { Skeleton } from "@/components/ui/skeleton";
import { CommissionHistoryView } from "@/features/commissions/components/commission-history-view";

export const metadata: Metadata = {
  title: "Commission History",
  description: "Audit trail of commission rules and calculations.",
};

export default function CommissionHistoryPage() {
  return (
    <Suspense fallback={<Skeleton className="h-96 w-full rounded-xl" />}>
      <CommissionHistoryView />
    </Suspense>
  );
}
