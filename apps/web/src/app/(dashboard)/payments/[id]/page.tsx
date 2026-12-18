import type { Metadata } from "next";
import { Suspense } from "react";
import { Skeleton } from "@/components/ui/skeleton";
import { PaymentDetailView } from "@/features/payments/components/payment-detail-view";

export const metadata: Metadata = {
  title: "Payment Details",
  description: "Payment transaction details, allocations, and refund requests.",
};

async function PaymentDetailLoader({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  return <PaymentDetailView paymentId={id} />;
}

export default function PaymentDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  return (
    <Suspense fallback={<Skeleton className="h-96 w-full rounded-xl" />}>
      <PaymentDetailLoader params={params} />
    </Suspense>
  );
}
