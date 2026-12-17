import type { Metadata } from "next";
import { Suspense } from "react";
import { Skeleton } from "@/components/ui/skeleton";
import { PartnerCommissionsView } from "@/features/partners/components/partner-commissions-view";

export const metadata: Metadata = {
  title: "Partner Commissions",
  description: "Configure partner-specific commission rules and history.",
};

async function PartnerCommissionsLoader({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  return <PartnerCommissionsView partnerId={id} />;
}

export default function PartnerCommissionsPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  return (
    <Suspense fallback={<Skeleton className="h-96 w-full rounded-xl" />}>
      <PartnerCommissionsLoader params={params} />
    </Suspense>
  );
}
