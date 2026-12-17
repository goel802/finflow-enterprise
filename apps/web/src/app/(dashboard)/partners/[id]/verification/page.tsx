import type { Metadata } from "next";
import { Suspense } from "react";
import { Skeleton } from "@/components/ui/skeleton";
import { PartnerVerificationView } from "@/features/partners/components/partner-verification-view";

export const metadata: Metadata = {
  title: "Partner Verification",
  description: "KYB compliance document review and verification workflow.",
};

async function PartnerVerificationLoader({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  return <PartnerVerificationView partnerId={id} />;
}

export default function PartnerVerificationPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  return (
    <Suspense fallback={<Skeleton className="h-96 w-full rounded-xl" />}>
      <PartnerVerificationLoader params={params} />
    </Suspense>
  );
}
