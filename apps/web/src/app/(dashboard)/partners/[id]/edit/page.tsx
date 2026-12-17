import type { Metadata } from "next";
import { Suspense } from "react";
import { Skeleton } from "@/components/ui/skeleton";
import { EditPartnerView } from "@/features/partners/components/edit-partner-view";

export const metadata: Metadata = {
  title: "Edit Partner",
  description: "Update partner profile and corporate details.",
};

async function EditPartnerLoader({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  return <EditPartnerView partnerId={id} />;
}

export default function EditPartnerPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  return (
    <Suspense fallback={<Skeleton className="h-96 w-full rounded-xl" />}>
      <EditPartnerLoader params={params} />
    </Suspense>
  );
}
