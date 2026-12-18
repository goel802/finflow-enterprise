import type { Metadata } from "next";
import { Suspense } from "react";
import { Skeleton } from "@/components/ui/skeleton";
import { RecordPaymentView } from "@/features/payments/components/record-payment-view";

export const metadata: Metadata = {
  title: "Record Payment",
  description: "Record a simulated customer payment against an open invoice.",
};

export default function RecordPaymentPage() {
  return (
    <Suspense fallback={<Skeleton className="h-96 w-full rounded-xl" />}>
      <RecordPaymentView />
    </Suspense>
  );
}
