import { Suspense } from "react";
import { UserDetailView } from "@/features/users/components/user-detail-view";
import { Skeleton } from "@/components/ui/skeleton";

async function UserDetailContent({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  return <UserDetailView userId={id} />;
}

export default function UserDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  return (
    <Suspense fallback={<Skeleton className="h-96 w-full" />}>
      <UserDetailContent params={params} />
    </Suspense>
  );
}
