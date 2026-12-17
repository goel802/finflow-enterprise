import type { Metadata } from "next";
import { Suspense } from "react";
import { Skeleton } from "@/components/ui/skeleton";
import { EditCustomerView } from "@/features/customers/components/edit-customer-view";

export const metadata: Metadata = {
  title: "Edit Customer",
  description: "Edit customer profile details.",
};

interface EditCustomerPageProps {
  params: Promise<{ id: string }>;
}

async function EditCustomerLoader({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  return <EditCustomerView customerId={id} />;
}

export default function EditCustomerPage({
  params,
}: EditCustomerPageProps) {
  return (
    <Suspense fallback={<Skeleton className="h-96 w-full rounded-xl" />}>
      <EditCustomerLoader params={params} />
    </Suspense>
  );
}
