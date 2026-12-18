import type { Metadata } from "next";
import { Suspense } from "react";
import { Skeleton } from "@/components/ui/skeleton";
import { PaymentReconciliationView } from "@/features/payments/components/payment-reconciliation-view";

export const metadata: Metadata = {
  title: "Payment Reconciliation",
  description: "Auto-match and manually reconcile incoming customer collections.",
};

export default function PaymentReconciliationPage() {
  return (
    <Suspense fallback={<Skeleton className="h-96 w-full rounded-xl" />}>
      <PaymentReconciliationView />
    </Suspense>
  );
}
