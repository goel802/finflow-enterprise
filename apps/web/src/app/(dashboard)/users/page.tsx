import { Suspense } from "react";
import { UsersListView } from "@/features/users/components/users-list-view";
import { Skeleton } from "@/components/ui/skeleton";

export default function UsersPage() {
  return (
    <Suspense fallback={<Skeleton className="h-96 w-full" />}>
      <UsersListView />
    </Suspense>
  );
}
