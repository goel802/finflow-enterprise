import { Suspense } from "react";
import { RoleFormView } from "@/features/roles/components/role-form-view";
import { Skeleton } from "@/components/ui/skeleton";

async function RoleEditContent({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  return <RoleFormView mode="edit" roleId={id} />;
}

export default function RoleEditPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  return (
    <Suspense fallback={<Skeleton className="h-96 w-full" />}>
      <RoleEditContent params={params} />
    </Suspense>
  );
}
