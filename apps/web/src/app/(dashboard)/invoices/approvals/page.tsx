import type { Metadata } from "next";
import { Suspense } from "react";
import { Skeleton } from "@/components/ui/skeleton";
import { InvoiceApprovalsView } from "@/features/invoices/components/invoice-approvals-view";

export const metadata: Metadata = {
  title: "Invoice Approvals",
  description: "Approve or reject pending customer invoices.",
};

export default function InvoiceApprovalsPage() {
  return (
    <Suspense fallback={<Skeleton className="h-96 w-full rounded-xl" />}>
      <InvoiceApprovalsView />
    </Suspense>
  );
}
