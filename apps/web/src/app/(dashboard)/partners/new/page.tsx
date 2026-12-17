import type { Metadata } from "next";
import { Suspense } from "react";
import { Skeleton } from "@/components/ui/skeleton";
import { PartnerOnboardingWizard } from "@/features/partners/components/partner-onboarding-wizard";

export const metadata: Metadata = {
  title: "Onboard Partner",
  description: "Register a new channel, referral, or strategic partner.",
};

export default function NewPartnerPage() {
  return (
    <Suspense fallback={<Skeleton className="h-96 w-full rounded-xl" />}>
      <PartnerOnboardingWizard />
    </Suspense>
  );
}
