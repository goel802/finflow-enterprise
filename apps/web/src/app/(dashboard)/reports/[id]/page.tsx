import type { Metadata } from "next";
import { Suspense } from "react";
import { Skeleton } from "@/components/ui/skeleton";
import { SavedReportDetailView } from "@/features/reports/components/saved-report-detail-view";

export const metadata: Metadata = {
  title: "Report Viewer",
  description: "View and export saved custom report.",
};

async function SavedReportLoader({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  return <SavedReportDetailView reportId={id} />;
}

export default function SavedReportDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  return (
    <Suspense fallback={<Skeleton className="h-96 w-full rounded-xl" />}>
      <SavedReportLoader params={params} />
    </Suspense>
  );
}
