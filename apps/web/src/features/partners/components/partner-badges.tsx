import { Badge } from "@/components/ui/badge";
import {
  OPERATIONAL_STATUS_LABELS,
  PARTNER_TYPE_LABELS,
  VERIFICATION_STATUS_LABELS,
} from "../data/partners.mock";
import type {
  DocumentReviewStatus,
  OperationalStatus,
  PartnerType,
  VerificationStatus,
} from "../types/partner.types";

const VERIFICATION_VARIANT: Record<
  VerificationStatus,
  "default" | "warning" | "success" | "danger" | "primary"
> = {
  not_submitted: "default",
  pending_review: "warning",
  approved: "success",
  rejected: "danger",
  additional_info_required: "primary",
};

const OPERATIONAL_VARIANT: Record<
  OperationalStatus,
  "success" | "danger" | "default"
> = {
  active: "success",
  suspended: "danger",
  inactive: "default",
};

const TYPE_VARIANT: Record<
  PartnerType,
  "primary" | "navy" | "default" | "outline"
> = {
  strategic: "primary",
  channel: "navy",
  referral: "default",
  reseller: "outline",
};

export function VerificationStatusBadge({
  status,
}: {
  status: VerificationStatus;
}) {
  return (
    <Badge variant={VERIFICATION_VARIANT[status]}>
      {VERIFICATION_STATUS_LABELS[status]}
    </Badge>
  );
}

export function DocumentReviewBadge({
  status,
}: {
  status: DocumentReviewStatus;
}) {
  return (
    <Badge variant={VERIFICATION_VARIANT[status]}>
      {VERIFICATION_STATUS_LABELS[status]}
    </Badge>
  );
}

export function OperationalStatusBadge({
  status,
}: {
  status: OperationalStatus;
}) {
  return (
    <Badge variant={OPERATIONAL_VARIANT[status]}>
      {OPERATIONAL_STATUS_LABELS[status]}
    </Badge>
  );
}

export function PartnerTypeBadge({ type }: { type: PartnerType }) {
  return <Badge variant={TYPE_VARIANT[type]}>{PARTNER_TYPE_LABELS[type]}</Badge>;
}
