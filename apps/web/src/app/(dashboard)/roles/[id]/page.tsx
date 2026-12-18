import { Suspense } from "react";
import { RoleDetailView } from "@/features/roles/components/role-detail-view";
import { Skeleton } from "@/components/ui/skeleton";

async function RoleDetailContent({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  return <RoleDetailView roleId={id} />;
}

export default function RoleDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  return (
    <Suspense fallback={<Skeleton className="h-96 w-full" />}>
      <RoleDetailContent params={params} />
    </Suspense>
  );
}
