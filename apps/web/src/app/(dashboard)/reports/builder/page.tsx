import type { Metadata } from "next";
import { Suspense } from "react";
import { Skeleton } from "@/components/ui/skeleton";
import { CustomReportBuilderView } from "@/features/reports/components/custom-report-builder-view";

export const metadata: Metadata = {
  title: "Custom Report Builder",
  description: "Build and preview custom financial and operational reports.",
};

export default function ReportBuilderPage() {
  return (
    <Suspense fallback={<Skeleton className="h-96 w-full rounded-xl" />}>
      <CustomReportBuilderView />
    </Suspense>
  );
}
