import { Suspense } from "react";
import { UserEditView } from "@/features/users/components/user-edit-view";
import { Skeleton } from "@/components/ui/skeleton";

async function UserEditContent({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  return <UserEditView userId={id} />;
}

export default function UserEditPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  return (
    <Suspense fallback={<Skeleton className="h-96 w-full" />}>
      <UserEditContent params={params} />
    </Suspense>
  );
}
