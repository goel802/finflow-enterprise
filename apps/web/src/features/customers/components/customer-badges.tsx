import { Badge } from "@/components/ui/badge";
import {
  CUSTOMER_STATUS_LABELS,
  CUSTOMER_TYPE_LABELS,
} from "../data/customers.mock";
import type { CustomerStatus, CustomerType } from "../types/customer.types";

const STATUS_VARIANT: Record<
  CustomerStatus,
  "success" | "default" | "warning" | "outline"
> = {
  active: "success",
  inactive: "default",
  pending: "warning",
  archived: "outline",
};

const TYPE_VARIANT: Record<
  CustomerType,
  "primary" | "navy" | "default" | "outline"
> = {
  enterprise: "primary",
  mid_market: "navy",
  smb: "default",
  partner_referred: "outline",
};

export function CustomerStatusBadge({ status }: { status: CustomerStatus }) {
  return (
    <Badge variant={STATUS_VARIANT[status]}>
      {CUSTOMER_STATUS_LABELS[status]}
    </Badge>
  );
}

export function CustomerTypeBadge({ type }: { type: CustomerType }) {
  return (
    <Badge variant={TYPE_VARIANT[type]}>
      {CUSTOMER_TYPE_LABELS[type]}
    </Badge>
  );
}
