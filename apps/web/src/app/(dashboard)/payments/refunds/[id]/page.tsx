import type { Metadata } from "next";
import { Suspense } from "react";
import { Skeleton } from "@/components/ui/skeleton";
import { RefundDetailView } from "@/features/payments/components/refund-detail-view";

export const metadata: Metadata = {
  title: "Refund Details",
  description: "Review and process customer refund requests.",
};

async function RefundDetailLoader({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  return <RefundDetailView refundId={id} />;
}

export default function RefundDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  return (
    <Suspense fallback={<Skeleton className="h-96 w-full rounded-xl" />}>
      <RefundDetailLoader params={params} />
    </Suspense>
  );
}
