import { Badge } from "@/components/ui/badge";
import {
  PAYMENT_METHOD_LABELS,
  PAYOUT_STATUS_LABELS,
  RECONCILIATION_STATUS_LABELS,
} from "../data/payouts.mock";
import type {
  PaymentMethod,
  PayoutStatus,
  ReconciliationStatus,
} from "../types/payout.types";

const PAYOUT_VARIANT: Record<
  PayoutStatus,
  "default" | "warning" | "primary" | "success" | "danger" | "outline"
> = {
  draft: "default",
  pending_approval: "warning",
  approved: "primary",
  processing: "primary",
  paid: "success",
  rejected: "danger",
  failed: "danger",
  cancelled: "outline",
  reversed: "outline",
};

const RECON_VARIANT: Record<
  ReconciliationStatus,
  "success" | "danger" | "warning" | "default"
> = {
  matched: "success",
  unmatched: "danger",
  amount_mismatch: "warning",
  pending: "default",
};

export function PayoutStatusBadge({ status }: { status: PayoutStatus }) {
  return (
    <Badge variant={PAYOUT_VARIANT[status]}>
      {PAYOUT_STATUS_LABELS[status]}
    </Badge>
  );
}

export function ReconciliationStatusBadge({
  status,
}: {
  status: ReconciliationStatus;
}) {
  return (
    <Badge variant={RECON_VARIANT[status]}>
      {RECONCILIATION_STATUS_LABELS[status]}
    </Badge>
  );
}

export function PaymentMethodBadge({ method }: { method: PaymentMethod }) {
  return <Badge variant="outline">{PAYMENT_METHOD_LABELS[method]}</Badge>;
}
