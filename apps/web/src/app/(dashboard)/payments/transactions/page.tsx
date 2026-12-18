import type { Metadata } from "next";
import { Suspense } from "react";
import { Skeleton } from "@/components/ui/skeleton";
import { PaymentTransactionsView } from "@/features/payments/components/payment-transactions-view";

export const metadata: Metadata = {
  title: "Payment Transactions",
  description: "Incoming customer payment transactions and allocations.",
};

export default function PaymentTransactionsPage() {
  return (
    <Suspense fallback={<Skeleton className="h-96 w-full rounded-xl" />}>
      <PaymentTransactionsView />
    </Suspense>
  );
}
