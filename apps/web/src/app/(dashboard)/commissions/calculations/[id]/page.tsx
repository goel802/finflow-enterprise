import type { Metadata } from "next";
import { Suspense } from "react";
import { Skeleton } from "@/components/ui/skeleton";
import { CalculationDetailView } from "@/features/commissions/components/calculation-detail-view";

export const metadata: Metadata = {
  title: "Calculation Breakdown",
  description: "Detailed commission calculation breakdown and audit history.",
};

async function CalculationDetailLoader({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  return <CalculationDetailView calculationId={id} />;
}

export default function CalculationDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  return (
    <Suspense fallback={<Skeleton className="h-96 w-full rounded-xl" />}>
      <CalculationDetailLoader params={params} />
    </Suspense>
  );
}
