import type { Metadata } from "next";
import { Suspense } from "react";
import { Skeleton } from "@/components/ui/skeleton";
import { SavedReportsView } from "@/features/reports/components/saved-reports-view";

export const metadata: Metadata = {
  title: "Saved Reports",
  description: "Manage saved custom reports.",
};

export default function SavedReportsPage() {
  return (
    <Suspense fallback={<Skeleton className="h-96 w-full rounded-xl" />}>
      <SavedReportsView />
    </Suspense>
  );
}
