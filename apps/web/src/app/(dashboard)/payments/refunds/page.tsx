import type { Metadata } from "next";
import { Suspense } from "react";
import { Skeleton } from "@/components/ui/skeleton";
import { RefundsListView } from "@/features/payments/components/refunds-list-view";

export const metadata: Metadata = {
  title: "Refunds",
  description: "Manage customer refund requests and approvals.",
};

export default function PaymentRefundsPage() {
  return (
    <Suspense fallback={<Skeleton className="h-96 w-full rounded-xl" />}>
      <RefundsListView />
    </Suspense>
  );
}
