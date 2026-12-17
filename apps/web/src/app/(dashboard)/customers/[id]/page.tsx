import type { Metadata } from "next";
import { Suspense } from "react";
import { Skeleton } from "@/components/ui/skeleton";
import { CustomerDetailView } from "@/features/customers/components/customer-detail-view";

export const metadata: Metadata = {
  title: "Customer Details",
  description: "View customer profile, activity timeline, notes, and documents.",
};

interface CustomerDetailPageProps {
  params: Promise<{ id: string }>;
}

async function CustomerDetailLoader({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  return <CustomerDetailView customerId={id} />;
}

export default function CustomerDetailPage({
  params,
}: CustomerDetailPageProps) {
  return (
    <Suspense fallback={<Skeleton className="h-96 w-full rounded-xl" />}>
      <CustomerDetailLoader params={params} />
    </Suspense>
  );
}
