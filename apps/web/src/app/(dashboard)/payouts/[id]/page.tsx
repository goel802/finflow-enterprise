import type { Metadata } from "next";
import { Suspense } from "react";
import { Skeleton } from "@/components/ui/skeleton";
import { PayoutDetailView } from "@/features/payouts/components/payout-detail-view";

export const metadata: Metadata = {
  title: "Payout Record Details",
  description: "Payout financial breakdown, masked banking, and audit history.",
};

async function PayoutDetailLoader({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  return <PayoutDetailView payoutId={id} />;
}

export default function PayoutDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  return (
    <Suspense fallback={<Skeleton className="h-96 w-full rounded-xl" />}>
      <PayoutDetailLoader params={params} />
    </Suspense>
  );
}
