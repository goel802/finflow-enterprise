import type { Metadata } from "next";
import { Suspense } from "react";
import { Skeleton } from "@/components/ui/skeleton";
import { ScheduledReportsView } from "@/features/reports/components/scheduled-reports-view";

export const metadata: Metadata = {
  title: "Scheduled Reports",
  description: "Manage simulated recurring report schedules.",
};

export default function ScheduledReportsPage() {
  return (
    <Suspense fallback={<Skeleton className="h-96 w-full rounded-xl" />}>
      <ScheduledReportsView />
    </Suspense>
  );
}
