import type { Metadata } from "next";
import { Suspense } from "react";
import { Skeleton } from "@/components/ui/skeleton";
import { PaymentReconciliationDetailView } from "@/features/payments/components/payment-reconciliation-detail-view";

export const metadata: Metadata = {
  title: "Reconciliation Details",
  description: "Manual bank statement matching and reconciliation history.",
};

async function ReconciliationDetailLoader({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  return <PaymentReconciliationDetailView reconciliationId={id} />;
}

export default function PaymentReconciliationDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  return (
    <Suspense fallback={<Skeleton className="h-96 w-full rounded-xl" />}>
      <ReconciliationDetailLoader params={params} />
    </Suspense>
  );
}
