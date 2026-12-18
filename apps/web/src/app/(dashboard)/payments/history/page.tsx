import type { Metadata } from "next";
import { Suspense } from "react";
import { Skeleton } from "@/components/ui/skeleton";
import { PaymentHistoryView } from "@/features/payments/components/payment-history-view";

export const metadata: Metadata = {
  title: "Payment History",
  description: "Mock audit trail of payment, refund, and reconciliation events.",
};

export default function PaymentHistoryPage() {
  return (
    <Suspense fallback={<Skeleton className="h-96 w-full rounded-xl" />}>
      <PaymentHistoryView />
    </Suspense>
  );
}
