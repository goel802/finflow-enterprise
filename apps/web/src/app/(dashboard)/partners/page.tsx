import type { Metadata } from "next";
import { Suspense } from "react";
import { Skeleton } from "@/components/ui/skeleton";
import { PartnersListView } from "@/features/partners/components/partners-list-view";

export const metadata: Metadata = {
  title: "Partners",
  description: "Manage partner onboarding, verification, and commissions.",
};

function PartnersFallback() {
  return (
    <div className="space-y-6">
      <Skeleton className="h-14 w-full rounded-xl" />
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {Array.from({ length: 4 }).map((_, index) => (
          <Skeleton key={index} className="h-32 w-full rounded-xl" />
        ))}
      </div>
      <Skeleton className="h-96 w-full rounded-xl" />
    </div>
  );
}

export default function PartnersPage() {
  return (
    <Suspense fallback={<PartnersFallback />}>
      <PartnersListView />
    </Suspense>
  );
}
