import type { Metadata } from "next";
import { Suspense } from "react";
import { Skeleton } from "@/components/ui/skeleton";
import { InvoiceDashboardView } from "@/features/invoices/components/invoice-dashboard-view";

export const metadata: Metadata = {
  title: "Invoices",
  description: "Enterprise invoice billing dashboard and analytics.",
};

export default function InvoicesPage() {
  return (
    <Suspense fallback={<Skeleton className="h-96 w-full rounded-xl" />}>
      <InvoiceDashboardView />
    </Suspense>
  );
}
