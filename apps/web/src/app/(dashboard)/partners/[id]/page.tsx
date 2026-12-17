import type { Metadata } from "next";
import { Suspense } from "react";
import { Skeleton } from "@/components/ui/skeleton";
import { PartnerDetailView } from "@/features/partners/components/partner-detail-view";

export const metadata: Metadata = {
  title: "Partner Details",
  description: "Partner profile, masked banking, documents, commissions, and payouts.",
};

async function PartnerDetailLoader({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  return <PartnerDetailView partnerId={id} />;
}

export default function PartnerDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  return (
    <Suspense fallback={<Skeleton className="h-96 w-full rounded-xl" />}>
      <PartnerDetailLoader params={params} />
    </Suspense>
  );
}
