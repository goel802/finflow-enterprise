import type {
  DiscountType,
  Invoice,
  InvoiceLineItem,
  InvoicePaymentRecord,
  InvoiceStatus,
} from "../types/invoice.types";

/**
 * Integer-cent conversion to avoid floating-point drift in mock calculations.
 * Authoritative financial calculations must run on the Express/PostgreSQL backend
 * using fixed-point DECIMAL or BigInt minor units.
 */
export function toCents(amount: number): number {
  if (!Number.isFinite(amount)) {
    throw new Error("Invalid monetary amount.");
  }
  return Math.round(amount * 100);
}

export function fromCents(cents: number): number {
  return Math.round(cents) / 100;
}

export function roundCurrency(amount: number): number {
  return fromCents(toCents(amount));
}

export interface LineItemInput {
  id?: string;
  description: string;
  quantity: number;
  unitPrice: number;
  discountType: DiscountType;
  discountValue: number;
  taxRatePercent: number;
}

export function calculateLineItem(input: LineItemInput, index = 0): InvoiceLineItem {
  const {
    id = `line-${index + 1}`,
    description,
    quantity,
    unitPrice,
    discountType,
    discountValue,
    taxRatePercent,
  } = input;

  if (!Number.isFinite(quantity) || quantity <= 0) {
    throw new Error("Line item quantity must be greater than zero.");
  }
  if (!Number.isFinite(unitPrice) || unitPrice < 0) {
    throw new Error("Line item unit price cannot be negative.");
  }
  if (!Number.isFinite(discountValue) || discountValue < 0) {
    throw new Error("Line item discount cannot be negative.");
  }
  if (!Number.isFinite(taxRatePercent) || taxRatePercent < 0 || taxRatePercent > 100) {
    throw new Error("Tax rate must be between 0% and 100%.");
  }

  const unitCents = toCents(unitPrice);
  const subtotalCents = Math.round(quantity * unitCents);

  let discountCents = 0;
  if (discountType === "percentage") {
    if (discountValue > 100) {
      throw new Error("Percentage discount cannot exceed 100%.");
    }
    discountCents = Math.round((subtotalCents * Math.round(discountValue * 100)) / 10000);
  } else if (discountType === "fixed") {
    discountCents = toCents(discountValue);
  }

  if (discountCents > subtotalCents) {
    throw new Error("Line item discount cannot exceed line subtotal.");
  }

  const taxableCents = subtotalCents - discountCents;
  const taxCents = Math.round((taxableCents * Math.round(taxRatePercent * 100)) / 10000);
  const totalCents = taxableCents + taxCents;

  return {
    id,
    description,
    quantity,
    unitPrice: fromCents(unitCents),
    discountType,
    discountValue,
    taxRatePercent,
    lineSubtotal: fromCents(subtotalCents),
    lineDiscount: fromCents(discountCents),
    lineTax: fromCents(taxCents),
    lineTotal: fromCents(totalCents),
  };
}

export interface InvoiceTotals {
  lineItems: InvoiceLineItem[];
  subtotal: number;
  discountTotal: number;
  taxTotal: number;
  invoiceTotal: number;
}

export function calculateInvoiceTotals(inputs: LineItemInput[]): InvoiceTotals {
  if (inputs.length === 0) {
    throw new Error("Invoice must contain at least one line item.");
  }

  const lineItems = inputs.map((item, idx) => calculateLineItem(item, idx));

  let subtotalCents = 0;
  let discountCents = 0;
  let taxCents = 0;
  let totalCents = 0;

  for (const li of lineItems) {
    subtotalCents += toCents(li.lineSubtotal);
    discountCents += toCents(li.lineDiscount);
    taxCents += toCents(li.lineTax);
    totalCents += toCents(li.lineTotal);
  }

  return {
    lineItems,
    subtotal: fromCents(subtotalCents),
    discountTotal: fromCents(discountCents),
    taxTotal: fromCents(taxCents),
    invoiceTotal: fromCents(totalCents),
  };
}

export function calculatePaymentSummary(
  invoiceTotal: number,
  payments: InvoicePaymentRecord[]
): { paidAmount: number; outstandingAmount: number } {
  const totalCents = toCents(invoiceTotal);
  let paidCents = 0;

  for (const p of payments) {
    if (p.status === "confirmed" || p.status === "reversed") {
      paidCents += toCents(p.amount);
    }
  }

  const clampedPaidCents = Math.max(0, paidCents);
  const outstandingCents = Math.max(0, totalCents - clampedPaidCents);

  return {
    paidAmount: fromCents(clampedPaidCents),
    outstandingAmount: fromCents(outstandingCents),
  };
}

/**
 * Derives Overdue status from dueDate and outstanding balance without mutating
 * paid, draft, rejected, cancelled, or void invoices.
 */
export function deriveEffectiveInvoiceStatus(
  invoice: Pick<Invoice, "status" | "dueDate" | "outstandingAmount">,
  referenceDateIso = "2026-12-18"
): InvoiceStatus {
  if (invoice.outstandingAmount <= 0 && (invoice.status === "issued" || invoice.status === "partially_paid" || invoice.status === "paid" || invoice.status === "overdue")) {
    return "paid";
  }

  if (
    (invoice.status === "issued" || invoice.status === "partially_paid") &&
    invoice.outstandingAmount > 0 &&
    invoice.dueDate < referenceDateIso
  ) {
    return "overdue";
  }

  return invoice.status;
}

const ALLOWED_TRANSITIONS: Record<InvoiceStatus, InvoiceStatus[]> = {
  draft: ["pending_approval", "cancelled"],
  pending_approval: ["approved", "rejected", "cancelled"],
  approved: ["issued", "cancelled"],
  rejected: ["draft", "cancelled"],
  issued: ["partially_paid", "paid", "overdue", "cancelled", "void"],
  partially_paid: ["paid", "overdue", "void"],
  overdue: ["partially_paid", "paid", "void"],
  paid: ["void"],
  cancelled: [],
  void: [],
};

export function validateInvoiceTransition(
  currentStatus: InvoiceStatus,
  nextStatus: InvoiceStatus
): { valid: boolean; reason?: string } {
  if (currentStatus === "paid" && nextStatus === "cancelled") {
    return {
      valid: false,
      reason: "Paid invoices cannot be cancelled; use a void or reversal workflow instead.",
    };
  }
  const allowed = ALLOWED_TRANSITIONS[currentStatus] ?? [];
  if (!allowed.includes(nextStatus)) {
    return {
      valid: false,
      reason: `Cannot transition invoice from "${currentStatus}" to "${nextStatus}".`,
    };
  }
  return { valid: true };
}
