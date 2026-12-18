import { Badge } from "@/components/ui/badge";
import { INVOICE_STATUS_LABELS } from "../data/invoices.mock";
import type {
  InvoicePaymentStatus,
  InvoiceStatus,
} from "../types/invoice.types";

const INVOICE_VARIANT: Record<
  InvoiceStatus,
  "default" | "warning" | "primary" | "success" | "danger" | "outline"
> = {
  draft: "default",
  pending_approval: "warning",
  approved: "primary",
  issued: "primary",
  partially_paid: "warning",
  paid: "success",
  overdue: "danger",
  rejected: "danger",
  cancelled: "outline",
  void: "outline",
};

const PAYMENT_VARIANT: Record<
  InvoicePaymentStatus,
  "success" | "warning" | "outline"
> = {
  confirmed: "success",
  pending: "warning",
  reversed: "outline",
};

export function InvoiceStatusBadge({ status }: { status: InvoiceStatus }) {
  return (
    <Badge variant={INVOICE_VARIANT[status]}>
      {INVOICE_STATUS_LABELS[status]}
    </Badge>
  );
}

export function InvoicePaymentStatusBadge({
  status,
}: {
  status: InvoicePaymentStatus;
}) {
  return (
    <Badge variant={PAYMENT_VARIANT[status]} className="capitalize">
      {status}
    </Badge>
  );
}
