import type { Metadata } from "next";
import { Suspense } from "react";
import { Skeleton } from "@/components/ui/skeleton";
import { PayoutBatchDetailView } from "@/features/payouts/components/payout-batch-detail-view";

export const metadata: Metadata = {
  title: "Batch Details",
  description: "Payout batch partner breakdown and simulated processing.",
};

async function BatchDetailLoader({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  return <PayoutBatchDetailView batchId={id} />;
}

export default function PayoutBatchDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  return (
    <Suspense fallback={<Skeleton className="h-96 w-full rounded-xl" />}>
      <BatchDetailLoader params={params} />
    </Suspense>
  );
}
