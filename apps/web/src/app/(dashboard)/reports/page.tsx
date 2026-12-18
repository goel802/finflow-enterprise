import type { Metadata } from "next";
import { Suspense } from "react";
import { Skeleton } from "@/components/ui/skeleton";
import { ExecutiveAnalyticsView } from "@/features/reports/components/executive-analytics-view";

export const metadata: Metadata = {
  title: "Reports & Analytics",
  description: "Enterprise financial, partner, customer, and operational analytics.",
};

export default function ReportsPage() {
  return (
    <Suspense fallback={<Skeleton className="h-96 w-full rounded-xl" />}>
      <ExecutiveAnalyticsView />
    </Suspense>
  );
}
