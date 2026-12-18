import { calculateInvoiceTotals } from "../utils/invoice.utils";
import type {
  FinanceApproverRole,
  Invoice,
  InvoiceHistoryAction,
  InvoiceHistoryEntry,
  InvoicePaymentMethod,
  InvoicePaymentRecord,
  InvoiceStatus,
  InvoiceTemplate,
  RecurringInvoiceSchedule,
} from "../types/invoice.types";

export const INVOICE_STATUS_LABELS: Record<InvoiceStatus, string> = {
  draft: "Draft",
  pending_approval: "Pending Approval",
  approved: "Approved",
  issued: "Issued",
  partially_paid: "Partially Paid",
  paid: "Paid",
  overdue: "Overdue",
  rejected: "Rejected",
  cancelled: "Cancelled",
  void: "Void",
};

export const INVOICE_PAYMENT_METHOD_LABELS: Record<InvoicePaymentMethod, string> = {
  ach: "ACH Transfer",
  wire: "Wire Transfer",
  card: "Corporate Card",
  check: "Check",
  mock_settlement: "Mock Settlement",
};

export const APPROVER_ROLE_LABELS: Record<FinanceApproverRole, string> = {
  billing_analyst: "Billing Analyst",
  finance_manager: "Finance Manager",
};

export const INVOICE_HISTORY_LABELS: Record<InvoiceHistoryAction, string> = {
  draft_created: "Draft Created",
  invoice_updated: "Invoice Updated",
  submitted_for_approval: "Submitted for Approval",
  approved: "Approved",
  rejected: "Rejected",
  issued: "Issued",
  payment_recorded: "Payment Recorded",
  payment_reversed: "Payment Reversed",
  invoice_cancelled: "Invoice Cancelled",
  invoice_voided: "Invoice Voided",
};

const CUSTOMER_SEED = [
  {
    id: "CUS-1001",
    name: "Northstar Logistics Inc.",
    email: "c.montgomery@northstarlogistics.com",
    contact: "Claire Montgomery",
    address: "400 N Michigan Ave, Suite 1800, Chicago, IL 60611",
  },
  {
    id: "CUS-1002",
    name: "Meridian Health Systems",
    email: "apendleton@meridianhealth.org",
    contact: "Arthur Pendleton",
    address: "225 Franklin St, Floor 14, Boston, MA 02110",
  },
  {
    id: "CUS-1003",
    name: "Kestrel Cloud Solutions",
    email: "nadia@kestrelcloud.io",
    contact: "Nadia Kowalski",
    address: "548 Market St, San Francisco, CA 94104",
  },
  {
    id: "CUS-1004",
    name: "Alder & Finch Capital",
    email: "jmercer@alderfinch.com",
    contact: "Julian Mercer",
    address: "350 Park Ave, Suite 2200, New York, NY 10022",
  },
  {
    id: "CUS-1006",
    name: "NordicGrid Energy AS",
    email: "h.solberg@nordicgrid.eu",
    contact: "Henrik Solberg",
    address: "Aker Brygge 14, Oslo 0250, Norway",
  },
];

const STATUS_PATTERN: InvoiceStatus[] = [
  "paid",
  "paid",
  "partially_paid",
  "issued",
  "pending_approval",
  "approved",
  "draft",
  "issued", // will derive as overdue when dueDate < 2026-12-18
];

export const MOCK_INVOICES: Invoice[] = Array.from({ length: 26 }, (_, index) => {
  const cust = CUSTOMER_SEED[index % CUSTOMER_SEED.length];
  const rawStatus = STATUS_PATTERN[index % STATUS_PATTERN.length];

  const totals = calculateInvoiceTotals([
    {
      id: `li-${index}-1`,
      description: "Enterprise Platform Subscription (Annual Seat License)",
      quantity: 1 + (index % 3),
      unitPrice: 8500 + index * 450,
      discountType: index % 4 === 0 ? "percentage" : "none",
      discountValue: index % 4 === 0 ? 5 : 0,
      taxRatePercent: 8,
    },
    {
      id: `li-${index}-2`,
      description: "Dedicated Partner Attribution & Settlement Add-On",
      quantity: 1,
      unitPrice: 2400 + (index % 5) * 300,
      discountType: "none",
      discountValue: 0,
      taxRatePercent: 8,
    },
  ]);

  const paidAmount =
    rawStatus === "paid"
      ? totals.invoiceTotal
      : rawStatus === "partially_paid"
        ? Math.round((totals.invoiceTotal * 0.5) * 100) / 100
        : 0;
  const outstandingAmount =
    Math.round((totals.invoiceTotal - paidAmount) * 100) / 100;

  const isPastDue = rawStatus === "issued" && index % 8 === 7;
  const invoiceDate = `2026-11-${String(Math.min(28, 10 + (index % 18))).padStart(2, "0")}`;
  const dueDate = isPastDue
    ? "2026-12-05"
    : `2026-12-${String(Math.min(28, 20 + (index % 8))).padStart(2, "0")}`;

  const id = `INV-REC-${6001 + index}`;
  const isDraftOrPending =
    rawStatus === "draft" || rawStatus === "pending_approval";

  return {
    id,
    draftNumber: `DRF-2026-${401 + index}`,
    invoiceNumber: isDraftOrPending ? undefined : `INV-2026-${8801 + index}`,
    customerId: cust.id,
    customerName: cust.name,
    customerEmail: cust.email,
    contactPerson: cust.contact,
    billingAddress: cust.address,
    invoiceDate,
    dueDate,
    paymentTerms: "Net 30",
    purchaseOrderNumber: `PO-2026-${310 + index}`,
    currency: "USD",
    lineItems: totals.lineItems,
    subtotal: totals.subtotal,
    discountTotal: totals.discountTotal,
    taxTotal: totals.taxTotal,
    invoiceTotal: totals.invoiceTotal,
    paidAmount,
    outstandingAmount,
    status: rawStatus,
    notes: "Illustrative mock invoice record for Phase 2E.",
    paymentInstructions: "ACH / Wire to FinFlow Mock Treasury (Demo Routing).",
    createdBy: "Marcus Holloway (Billing Analyst)",
    submittedAt:
      rawStatus !== "draft" ? `${invoiceDate}T11:00:00Z` : undefined,
    approvedBy:
      rawStatus !== "draft" && rawStatus !== "pending_approval"
        ? "Elena Vance (Finance Manager)"
        : undefined,
    approvedAt:
      rawStatus !== "draft" && rawStatus !== "pending_approval"
        ? `${invoiceDate}T15:30:00Z`
        : undefined,
    issuedAt: isDraftOrPending ? undefined : `${invoiceDate}T16:00:00Z`,
    createdAt: `${invoiceDate}T09:00:00Z`,
    updatedAt: `${invoiceDate}T16:00:00Z`,
  };
});

export const MOCK_INVOICE_PAYMENTS: InvoicePaymentRecord[] = MOCK_INVOICES.filter(
  (inv) => inv.paidAmount > 0
).map((inv, idx) => ({
  id: `IPAY-${9001 + idx}`,
  invoiceId: inv.id,
  amount: inv.paidAmount,
  paymentDate: "2026-12-12",
  paymentMethod: idx % 2 === 0 ? "ach" : "wire",
  transactionReference: `SIM-TX-${70001 + idx}`,
  status: "confirmed",
  recordedBy: "Elena Vance (Finance Manager)",
  notes: "Confirmed simulated payment.",
}));

export const MOCK_INVOICE_TEMPLATES: InvoiceTemplate[] = [
  {
    id: "TPL-ENT-ANNUAL",
    name: "Enterprise Annual License",
    description:
      "Standard annual platform subscription with configurable seat count and Net 30 terms.",
    paymentTerms: "Net 30",
    currency: "USD",
    paymentInstructions:
      "Remit via ACH or Wire referencing the Invoice Number.",
    notes: "Thank you for partnering with FinFlow Enterprise.",
    defaultLineItems: [
      {
        description: "FinFlow Enterprise Platform License (Annual)",
        quantity: 1,
        unitPrice: 24000,
        discountType: "none",
        discountValue: 0,
        taxRatePercent: 8,
      },
      {
        description: "Dedicated Implementation & Onboarding Package",
        quantity: 1,
        unitPrice: 4500,
        discountType: "percentage",
        discountValue: 10,
        taxRatePercent: 8,
      },
    ],
  },
  {
    id: "TPL-USAGE-MONTHLY",
    name: "Monthly Usage & Overage",
    description:
      "Monthly recurring billing template for API volume and partner settlement overages.",
    paymentTerms: "Net 15",
    currency: "USD",
    paymentInstructions: "ACH debit scheduled on due date.",
    notes: "Usage metrics reflect simulated billing period.",
    defaultLineItems: [
      {
        description: "Monthly Platform Base Fee",
        quantity: 1,
        unitPrice: 2500,
        discountType: "none",
        discountValue: 0,
        taxRatePercent: 5,
      },
    ],
  },
  {
    id: "TPL-CONSULTING",
    name: "Advisory & Custom Integration",
    description:
      "Time-and-materials or milestone billing for enterprise integrations.",
    paymentTerms: "Net 45",
    currency: "EUR",
    paymentInstructions: "SEPA transfer to FinFlow Mock Treasury EU.",
    notes: "Configurable tax rate applies per jurisdiction.",
    defaultLineItems: [
      {
        description: "Enterprise Architecture & ERP Integration (Hours)",
        quantity: 40,
        unitPrice: 225,
        discountType: "none",
        discountValue: 0,
        taxRatePercent: 0,
      },
    ],
  },
];

export const MOCK_RECURRING_SCHEDULES: RecurringInvoiceSchedule[] = [
  {
    id: "REC-SCH-101",
    name: "Northstar Logistics Monthly Platform Fee",
    customerId: "CUS-1001",
    customerName: "Northstar Logistics Inc.",
    frequency: "monthly",
    startDate: "2026-01-01",
    nextInvoiceDate: "2027-01-01",
    status: "active",
    currency: "USD",
    estimatedTotal: 9720,
    lineItemsCount: 2,
  },
  {
    id: "REC-SCH-102",
    name: "Meridian Health Quarterly Settlement Suite",
    customerId: "CUS-1002",
    customerName: "Meridian Health Systems",
    frequency: "quarterly",
    startDate: "2026-04-01",
    nextInvoiceDate: "2027-01-01",
    status: "active",
    currency: "USD",
    estimatedTotal: 28500,
    lineItemsCount: 2,
  },
  {
    id: "REC-SCH-103",
    name: "Kestrel Cloud Annual Renewal",
    customerId: "CUS-1003",
    customerName: "Kestrel Cloud Solutions",
    frequency: "annual",
    startDate: "2026-03-15",
    endDate: "2028-03-15",
    nextInvoiceDate: "2027-03-15",
    status: "paused",
    currency: "USD",
    estimatedTotal: 78000,
    lineItemsCount: 1,
  },
];

export const MOCK_INVOICE_HISTORY: InvoiceHistoryEntry[] = [
  {
    id: "ihist-1",
    action: "draft_created",
    actor: "Marcus Holloway (Billing Analyst)",
    timestamp: "2026-12-10T09:00:00Z",
    affectedRecordId: "INV-REC-6001",
    description: "Created draft DRF-2026-401 for Northstar Logistics Inc.",
  },
  {
    id: "ihist-2",
    action: "approved",
    actor: "Elena Vance (Finance Manager)",
    timestamp: "2026-12-10T15:30:00Z",
    affectedRecordId: "INV-REC-6001",
    description: "Approved invoice for issuance.",
  },
  {
    id: "ihist-3",
    action: "issued",
    actor: "Elena Vance (Finance Manager)",
    timestamp: "2026-12-10T16:00:00Z",
    affectedRecordId: "INV-REC-6001",
    description: "Issued official invoice number INV-2026-8801.",
  },
  {
    id: "ihist-4",
    action: "payment_recorded",
    actor: "Elena Vance (Finance Manager)",
    timestamp: "2026-12-12T10:15:00Z",
    affectedRecordId: "INV-REC-6001",
    description: "Recorded confirmed simulated ACH payment SIM-TX-70001.",
  },
];

export const MOCK_MONTHLY_INVOICE_TREND = [
  { month: "Jul", invoiced: 142000, paid: 128000 },
  { month: "Aug", invoiced: 158000, paid: 141000 },
  { month: "Sep", invoiced: 171000, paid: 154000 },
  { month: "Oct", invoiced: 186000, paid: 169000 },
  { month: "Nov", invoiced: 204000, paid: 181000 },
  { month: "Dec", invoiced: 229000, paid: 192000 },
];
