import type { Metadata } from "next";
import { Suspense } from "react";
import { Skeleton } from "@/components/ui/skeleton";
import { PaymentMethodsView } from "@/features/payments/components/payment-methods-view";

export const metadata: Metadata = {
  title: "Payment Methods",
  description: "Configure supported customer payment channels.",
};

export default function PaymentMethodsPage() {
  return (
    <Suspense fallback={<Skeleton className="h-96 w-full rounded-xl" />}>
      <PaymentMethodsView />
    </Suspense>
  );
}
