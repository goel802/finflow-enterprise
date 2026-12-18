import type { Metadata } from "next";
import { Suspense } from "react";
import { Skeleton } from "@/components/ui/skeleton";
import { PaymentReportView } from "@/features/reports/components/partner-customer-report-view";

export const metadata: Metadata = {
  title: "Payment Reports",
  description: "Customer collection trends and payment method distribution.",
};

export default function PaymentReportsPage() {
  return (
    <Suspense fallback={<Skeleton className="h-96 w-full rounded-xl" />}>
      <PaymentReportView />
    </Suspense>
  );
}
