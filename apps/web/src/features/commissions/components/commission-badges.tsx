import { Badge } from "@/components/ui/badge";
import {
  CALCULATION_STATUS_LABELS,
  COMMISSION_PAYOUT_LABELS,
  PARTNER_TIER_LABELS,
  RULE_STATUS_LABELS,
} from "../data/commissions.mock";
import type {
  CalculationStatus,
  CommissionPartnerTier,
  CommissionPayoutStatus,
  CommissionRuleStatus,
} from "../types/commission.types";

const RULE_VARIANT: Record<
  CommissionRuleStatus,
  "default" | "primary" | "success" | "warning" | "outline"
> = {
  draft: "default",
  scheduled: "primary",
  active: "success",
  expired: "warning",
  inactive: "outline",
};

const CALC_VARIANT: Record<
  CalculationStatus,
  "primary" | "warning" | "success" | "danger" | "outline"
> = {
  calculated: "primary",
  pending_review: "warning",
  approved: "success",
  rejected: "danger",
  reversed: "outline",
};

const PAYOUT_VARIANT: Record<
  CommissionPayoutStatus,
  "default" | "primary" | "success"
> = {
  unpaid: "default",
  queued: "primary",
  paid: "success",
};

export function RuleStatusBadge({ status }: { status: CommissionRuleStatus }) {
  return <Badge variant={RULE_VARIANT[status]}>{RULE_STATUS_LABELS[status]}</Badge>;
}

export function CalculationStatusBadge({
  status,
}: {
  status: CalculationStatus;
}) {
  return (
    <Badge variant={CALC_VARIANT[status]}>
      {CALCULATION_STATUS_LABELS[status]}
    </Badge>
  );
}

export function CommissionPayoutBadge({
  status,
}: {
  status: CommissionPayoutStatus;
}) {
  return (
    <Badge variant={PAYOUT_VARIANT[status]}>
      {COMMISSION_PAYOUT_LABELS[status]}
    </Badge>
  );
}

export function PartnerTierBadge({ tier }: { tier: CommissionPartnerTier }) {
  return <Badge variant="navy">{PARTNER_TIER_LABELS[tier]}</Badge>;
}
