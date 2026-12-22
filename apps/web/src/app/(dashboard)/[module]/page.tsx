import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { ModulePlaceholder } from "@/components/shared/module-placeholder";
import { FLAT_NAV_ITEMS } from "@/lib/navigation";

const PLANNED_MODULES = FLAT_NAV_ITEMS.filter(
  (item) => item.status === "planned"
);

export function generateStaticParams() {
  if (PLANNED_MODULES.length === 0) {
    return [{ module: "coming-soon" }];
  }
  return PLANNED_MODULES.map((item) => ({
    module: item.href.replace(/^\//, ""),
  }));
}

interface PlannedModulePageProps {
  params: Promise<{ module: string }>;
}

export async function generateMetadata({
  params,
}: PlannedModulePageProps): Promise<Metadata> {
  const { module } = await params;
  const matched = PLANNED_MODULES.find(
    (item) => item.href === `/${module}`
  );

  return {
    title: matched ? matched.label : "Module",
  };
}

export default async function PlannedModulePage({
  params,
}: PlannedModulePageProps) {
  const { module } = await params;
  const matched = PLANNED_MODULES.find(
    (item) => item.href === `/${module}`
  );

  if (!matched) {
    notFound();
  }

  return (
    <ModulePlaceholder
      title={matched.label}
      description={
        matched.description ??
        "Planned FinFlow Enterprise module scheduled for an upcoming phase."
      }
    />
  );
}
