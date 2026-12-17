import type { Metadata } from "next";
import { Suspense } from "react";
import { Skeleton } from "@/components/ui/skeleton";
import { CommissionRulesListView } from "@/features/commissions/components/commission-rules-list-view";

export const metadata: Metadata = {
  title: "Commission Rules",
  description: "Manage percentage and fixed commission rules.",
};

export default function CommissionRulesPage() {
  return (
    <Suspense fallback={<Skeleton className="h-96 w-full rounded-xl" />}>
      <CommissionRulesListView />
    </Suspense>
  );
}
