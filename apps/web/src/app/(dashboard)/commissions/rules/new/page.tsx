import type { Metadata } from "next";
import { Suspense } from "react";
import { Skeleton } from "@/components/ui/skeleton";
import { CreateCommissionRuleView } from "@/features/commissions/components/create-commission-rule-view";

export const metadata: Metadata = {
  title: "Create Commission Rule",
  description: "Create a new partner commission rule.",
};

export default function NewCommissionRulePage() {
  return (
    <Suspense fallback={<Skeleton className="h-96 w-full rounded-xl" />}>
      <CreateCommissionRuleView />
    </Suspense>
  );
}
