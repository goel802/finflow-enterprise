import type { Metadata } from "next";
import { Suspense } from "react";
import { Skeleton } from "@/components/ui/skeleton";
import { PaymentDashboardView } from "@/features/payments/components/payment-dashboard-view";

export const metadata: Metadata = {
  title: "Payments",
  description: "Enterprise customer collections, allocations, and reconciliation.",
};

export default function PaymentsPage() {
  return (
    <Suspense fallback={<Skeleton className="h-96 w-full rounded-xl" />}>
      <PaymentDashboardView />
    </Suspense>
  );
}
