import type { Metadata } from "next";
import { Suspense } from "react";
import { Skeleton } from "@/components/ui/skeleton";
import { EditCommissionRuleView } from "@/features/commissions/components/edit-commission-rule-view";

export const metadata: Metadata = {
  title: "Edit Commission Rule",
  description: "Edit or create a new version of a commission rule.",
};

async function EditRuleLoader({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  return <EditCommissionRuleView ruleId={id} />;
}

export default function EditCommissionRulePage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  return (
    <Suspense fallback={<Skeleton className="h-96 w-full rounded-xl" />}>
      <EditRuleLoader params={params} />
    </Suspense>
  );
}
