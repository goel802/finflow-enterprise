import type { Metadata } from "next";
import { Suspense } from "react";
import { Skeleton } from "@/components/ui/skeleton";
import { CommissionRuleDetailView } from "@/features/commissions/components/commission-rule-detail-view";

export const metadata: Metadata = {
  title: "Commission Rule Details",
  description: "View commission rule parameters, versions, and calculations.",
};

async function RuleDetailLoader({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  return <CommissionRuleDetailView ruleId={id} />;
}

export default function CommissionRuleDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  return (
    <Suspense fallback={<Skeleton className="h-96 w-full rounded-xl" />}>
      <RuleDetailLoader params={params} />
    </Suspense>
  );
}
