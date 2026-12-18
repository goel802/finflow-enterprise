import { Badge } from "@/components/ui/badge";
import {
  ALLOCATION_STATUS_LABELS,
  PAYMENT_METHOD_LABELS,
  PAYMENT_STATUS_LABELS,
  RECONCILIATION_STATUS_LABELS,
  REFUND_STATUS_LABELS,
} from "../data/payments.mock";
import type {
  AllocationStatus,
  PaymentMethodType,
  PaymentReconciliationStatus,
  PaymentStatus,
  RefundStatus,
} from "../types/payment.types";

const PAYMENT_VARIANT: Record<
  PaymentStatus,
  "default" | "warning" | "success" | "danger" | "outline"
> = {
  initiated: "default",
  pending: "warning",
  successful: "success",
  failed: "danger",
  reversed: "outline",
};

const ALLOC_VARIANT: Record<
  AllocationStatus,
  "default" | "warning" | "success"
> = {
  unallocated: "default",
  partially_allocated: "warning",
  fully_allocated: "success",
};

const REFUND_VARIANT: Record<
  RefundStatus,
  "default" | "warning" | "primary" | "success" | "danger" | "outline"
> = {
  requested: "default",
  pending_approval: "warning",
  approved: "primary",
  processing: "primary",
  successful: "success",
  failed: "danger",
  rejected: "danger",
  cancelled: "outline",
};

const RECON_VARIANT: Record<
  PaymentReconciliationStatus,
  "success" | "danger" | "warning" | "default"
> = {
  matched: "success",
  unmatched: "danger",
  amount_mismatch: "warning",
  duplicate: "danger",
  pending_review: "default",
};

export function PaymentStatusBadge({ status }: { status: PaymentStatus }) {
  return (
    <Badge variant={PAYMENT_VARIANT[status]}>
      {PAYMENT_STATUS_LABELS[status]}
    </Badge>
  );
}

export function AllocationStatusBadge({ status }: { status: AllocationStatus }) {
  return (
    <Badge variant={ALLOC_VARIANT[status]}>
      {ALLOCATION_STATUS_LABELS[status]}
    </Badge>
  );
}

export function RefundStatusBadge({ status }: { status: RefundStatus }) {
  return (
    <Badge variant={REFUND_VARIANT[status]}>
      {REFUND_STATUS_LABELS[status]}
    </Badge>
  );
}

export function PaymentReconciliationBadge({
  status,
}: {
  status: PaymentReconciliationStatus;
}) {
  return (
    <Badge variant={RECON_VARIANT[status]}>
      {RECONCILIATION_STATUS_LABELS[status]}
    </Badge>
  );
}

export function PaymentMethodLabelBadge({
  method,
}: {
  method: PaymentMethodType;
}) {
  return <Badge variant="outline">{PAYMENT_METHOD_LABELS[method]}</Badge>;
}
