import { Suspense } from "react";
import { NotificationTemplateFormView } from "@/features/notifications/components/notification-template-form-view";
import { Skeleton } from "@/components/ui/skeleton";

async function EditTemplateContent({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  return <NotificationTemplateFormView mode="edit" templateId={id} />;
}

export default function EditNotificationTemplatePage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  return (
    <Suspense fallback={<Skeleton className="h-96 w-full" />}>
      <EditTemplateContent params={params} />
    </Suspense>
  );
}
