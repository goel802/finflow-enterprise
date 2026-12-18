import type {
  AllocationStatus,
  BankStatementEntry,
  PaymentAllocation,
  PaymentHistoryEntry,
  PaymentHistoryEventType,
  PaymentMethodConfig,
  PaymentMethodType,
  PaymentReconciliationRecord,
  PaymentReconciliationStatus,
  PaymentStatus,
  PaymentTransaction,
  RefundRecord,
  RefundStatus,
} from "../types/payment.types";

export const PAYMENT_METHOD_LABELS: Record<PaymentMethodType, string> = {
  bank_transfer: "Bank Transfer",
  upi: "UPI",
  credit_card: "Credit Card",
  debit_card: "Debit Card",
  cheque: "Cheque",
  cash: "Cash",
  other: "Other",
};

export const PAYMENT_STATUS_LABELS: Record<PaymentStatus, string> = {
  initiated: "Initiated",
  pending: "Pending",
  successful: "Successful",
  failed: "Failed",
  reversed: "Reversed",
};

export const ALLOCATION_STATUS_LABELS: Record<AllocationStatus, string> = {
  unallocated: "Unallocated",
  partially_allocated: "Partially Allocated",
  fully_allocated: "Fully Allocated",
};

export const REFUND_STATUS_LABELS: Record<RefundStatus, string> = {
  requested: "Requested",
  pending_approval: "Pending Approval",
  approved: "Approved",
  processing: "Processing",
  successful: "Successful",
  failed: "Failed",
  rejected: "Rejected",
  cancelled: "Cancelled",
};

export const RECONCILIATION_STATUS_LABELS: Record<
  PaymentReconciliationStatus,
  string
> = {
  matched: "Matched",
  unmatched: "Unmatched",
  amount_mismatch: "Amount Mismatch",
  duplicate: "Duplicate",
  pending_review: "Pending Review",
};

export const PAYMENT_EVENT_LABELS: Record<PaymentHistoryEventType, string> = {
  payment_initiated: "Payment Initiated",
  payment_confirmed: "Payment Confirmed",
  payment_failed: "Payment Failed",
  payment_retried: "Payment Retried",
  payment_allocated: "Payment Allocated",
  refund_requested: "Refund Requested",
  refund_approved: "Refund Approved",
  refund_rejected: "Refund Rejected",
  refund_processed: "Refund Processed",
  refund_failed: "Refund Failed",
  payment_reconciled: "Payment Reconciled",
  payment_reversed: "Payment Reversed",
};

const CUSTOMERS_SEED = [
  { id: "CUS-1001", name: "Northstar Logistics Inc." },
  { id: "CUS-1002", name: "Meridian Health Systems" },
  { id: "CUS-1003", name: "Kestrel Cloud Solutions" },
  { id: "CUS-1004", name: "Alder & Finch Capital" },
  { id: "CUS-1006", name: "NordicGrid Energy AS" },
];

const METHODS_CYCLE: PaymentMethodType[] = [
  "bank_transfer",
  "credit_card",
  "upi",
  "debit_card",
  "cheque",
  "bank_transfer",
];

const STATUS_CYCLE: PaymentStatus[] = [
  "successful",
  "successful",
  "successful",
  "pending",
  "failed",
  "successful",
];

export const MOCK_PAYMENT_TRANSACTIONS: PaymentTransaction[] = Array.from(
  { length: 30 },
  (_, index) => {
    const cust = CUSTOMERS_SEED[index % CUSTOMERS_SEED.length];
    const method = METHODS_CYCLE[index % METHODS_CYCLE.length];
    const status = STATUS_CYCLE[index % STATUS_CYCLE.length];
    const grossAmount = 4200 + index * 950;
    const refundAmount = index === 1 || index === 7 ? 1200 : 0;
    const netAmount = grossAmount - refundAmount;

    const allocationStatus: AllocationStatus =
      status === "successful"
        ? index % 5 === 0
          ? "partially_allocated"
          : "fully_allocated"
        : "unallocated";

    const allocatedAmount =
      allocationStatus === "fully_allocated"
        ? netAmount
        : allocationStatus === "partially_allocated"
          ? Math.round(netAmount * 0.6 * 100) / 100
          : 0;
    const unallocatedAmount = Math.round((netAmount - allocatedAmount) * 100) / 100;

    const reconciliationStatus: PaymentReconciliationStatus =
      status === "successful"
        ? index % 7 === 0
          ? "amount_mismatch"
          : "matched"
        : status === "failed"
          ? "unmatched"
          : "pending_review";

    const day = String(Math.max(1, 28 - (index % 26))).padStart(2, "0");

    return {
      id: `PAY-TX-${8001 + index}`,
      invoiceId: `INV-REC-${6001 + (index % 20)}`,
      customerId: cust.id,
      customerName: cust.name,
      paymentMethod: method,
      grossAmount,
      refundAmount,
      netAmount,
      currency: "USD",
      transactionDate: `2026-12-${day}`,
      paymentReference: `SIM-COL-${51001 + index}`,
      idempotencyKey: `idem-col-${8001 + index}`,
      paymentStatus: status,
      allocationStatus,
      reconciliationStatus,
      allocatedAmount,
      unallocatedAmount,
      retryCount: status === "failed" ? 1 : 0,
      failureReason:
        status === "failed"
          ? "Simulated settlement gateway timeout."
          : undefined,
      createdBy: "Elena Vance (Finance Manager)",
    };
  }
);

export const MOCK_PAYMENT_ALLOCATIONS: PaymentAllocation[] =
  MOCK_PAYMENT_TRANSACTIONS.filter((t) => t.allocatedAmount > 0).map(
    (t, idx) => ({
      id: `ALLOC-${4001 + idx}`,
      paymentId: t.id,
      invoiceId: t.invoiceId,
      allocatedAmount: t.allocatedAmount,
      allocationDate: t.transactionDate,
      status: t.allocationStatus,
      allocatedBy: "Elena Vance (Finance Manager)",
    })
  );

export const MOCK_REFUND_RECORDS: RefundRecord[] = [
  {
    id: "REF-3001",
    originalPaymentId: "PAY-TX-8002",
    invoiceId: "INV-REC-6002",
    customerId: "CUS-1002",
    customerName: "Meridian Health Systems",
    refundAmount: 1200,
    currency: "USD",
    refundReason: "Overbilled seat count adjustment.",
    requestedDate: "2026-12-14",
    requestedBy: "Marcus Holloway (Payments Operator)",
    approvedBy: "Elena Vance (Finance Manager)",
    refundReference: "SIM-RFD-9001",
    idempotencyKey: "idem-ref-3001",
    status: "successful",
  },
  {
    id: "REF-3002",
    originalPaymentId: "PAY-TX-8008",
    invoiceId: "INV-REC-6008",
    customerId: "CUS-1003",
    customerName: "Kestrel Cloud Solutions",
    refundAmount: 1200,
    currency: "USD",
    refundReason: "Duplicate invoice settlement adjustment.",
    requestedDate: "2026-12-16",
    requestedBy: "Marcus Holloway (Payments Operator)",
    refundReference: "SIM-RFD-9002",
    idempotencyKey: "idem-ref-3002",
    status: "pending_approval",
  },
  {
    id: "REF-3003",
    originalPaymentId: "PAY-TX-8003",
    invoiceId: "INV-REC-6003",
    customerId: "CUS-1003",
    customerName: "Kestrel Cloud Solutions",
    refundAmount: 850,
    currency: "USD",
    refundReason: "Service credit settlement.",
    requestedDate: "2026-12-15",
    requestedBy: "Marcus Holloway (Payments Operator)",
    approvedBy: "Elena Vance (Finance Manager)",
    refundReference: "SIM-RFD-9003",
    idempotencyKey: "idem-ref-3003",
    status: "approved",
  },
];

export const MOCK_BANK_STATEMENTS: BankStatementEntry[] = [
  ...MOCK_PAYMENT_TRANSACTIONS.filter(
    (t) => t.reconciliationStatus === "matched"
  ).map((t, idx) => ({
    id: `STMT-${2001 + idx}`,
    statementReference: t.paymentReference,
    amount: t.grossAmount,
    currency: t.currency,
    valueDate: t.transactionDate,
    matchedReconciliationId: `PREC-${7001 + idx}`,
  })),
  {
    id: "STMT-2090",
    statementReference: "SIM-COL-51008",
    amount: 10800,
    currency: "USD",
    valueDate: "2026-12-15",
  },
  {
    id: "STMT-2091",
    statementReference: "SIM-COL-51004",
    amount: 7050,
    currency: "USD",
    valueDate: "2026-12-16",
  },
];

export const MOCK_RECONCILIATION_RECORDS: PaymentReconciliationRecord[] =
  MOCK_PAYMENT_TRANSACTIONS.slice(0, 12).map((t, idx) => ({
    id: `PREC-${7001 + idx}`,
    paymentId: t.id,
    paymentReference: t.paymentReference,
    customerName: t.customerName,
    expectedAmount: t.grossAmount,
    statementAmount:
      t.reconciliationStatus === "matched"
        ? t.grossAmount
        : t.reconciliationStatus === "amount_mismatch"
          ? t.grossAmount - 50
          : null,
    statementEntryId:
      t.reconciliationStatus === "matched" ? `STMT-${2001 + idx}` : undefined,
    currency: t.currency,
    transactionDate: t.transactionDate,
    status: t.reconciliationStatus,
    notes:
      t.reconciliationStatus === "matched"
        ? "Auto-matched against simulated bank statement."
        : t.reconciliationStatus === "amount_mismatch"
          ? "Bank statement amount differs by $50.00."
          : "Awaiting simulated bank statement match.",
  }));

export const MOCK_PAYMENT_METHODS: PaymentMethodConfig[] = [
  {
    id: "PM-1",
    type: "bank_transfer",
    displayName: "Bank Transfer (ACH / Wire / SEPA)",
    enabled: true,
    settlementWindow: "1–3 business days",
    feeModelLabel: "Mock flat $0.50 ACH / $15 Wire",
    supportedCurrencies: ["USD", "EUR", "GBP"],
    requiresReference: true,
    description: "Enterprise bank-to-bank settlement without storing credentials.",
  },
  {
    id: "PM-2",
    type: "upi",
    displayName: "UPI",
    enabled: true,
    settlementWindow: "Instant (simulated)",
    feeModelLabel: "0% simulated fee",
    supportedCurrencies: ["USD"],
    requiresReference: true,
    description: "Reference-based UPI collection; never stores UPI PINs or VPAs.",
  },
  {
    id: "PM-3",
    type: "credit_card",
    displayName: "Credit Card",
    enabled: true,
    settlementWindow: "2 business days",
    feeModelLabel: "2.9% + $0.30 (illustrative)",
    supportedCurrencies: ["USD", "EUR", "GBP"],
    requiresReference: true,
    description: "Tokenized gateway reference only; never stores PAN or CVV.",
  },
  {
    id: "PM-4",
    type: "debit_card",
    displayName: "Debit Card",
    enabled: true,
    settlementWindow: "2 business days",
    feeModelLabel: "1.5% (illustrative)",
    supportedCurrencies: ["USD", "EUR"],
    requiresReference: true,
    description: "Tokenized debit settlement reference only; no card numbers stored.",
  },
  {
    id: "PM-5",
    type: "cheque",
    displayName: "Cheque",
    enabled: true,
    settlementWindow: "3–5 business days",
    feeModelLabel: "$0.00",
    supportedCurrencies: ["USD"],
    requiresReference: true,
    description: "Physical cheque clearing tracked by cheque reference number.",
  },
  {
    id: "PM-6",
    type: "cash",
    displayName: "Cash",
    enabled: false,
    settlementWindow: "Same day",
    feeModelLabel: "$0.00",
    supportedCurrencies: ["USD"],
    requiresReference: false,
    description: "Disabled by default for enterprise B2B compliance.",
  },
  {
    id: "PM-7",
    type: "other",
    displayName: "Other",
    enabled: true,
    settlementWindow: "Manual",
    feeModelLabel: "Custom",
    supportedCurrencies: ["USD", "EUR", "GBP"],
    requiresReference: true,
    description: "Custom treasury or escrow settlement reference.",
  },
];

export const MOCK_PAYMENT_HISTORY: PaymentHistoryEntry[] = [
  {
    id: "ph-1",
    event: "payment_confirmed",
    actor: "Elena Vance (Finance Manager)",
    timestamp: "2026-12-16T10:00:00Z",
    relatedRecordId: "PAY-TX-8001",
    recordType: "payment",
    description: "Confirmed simulated Bank Transfer SIM-COL-51001 ($4,200.00).",
  },
  {
    id: "ph-2",
    event: "payment_allocated",
    actor: "Elena Vance (Finance Manager)",
    timestamp: "2026-12-16T10:02:00Z",
    relatedRecordId: "PAY-TX-8001",
    recordType: "payment",
    description: "Allocated $4,200.00 to INV-REC-6001.",
  },
  {
    id: "ph-3",
    event: "refund_requested",
    actor: "Marcus Holloway (Payments Operator)",
    timestamp: "2026-12-16T11:30:00Z",
    relatedRecordId: "REF-3002",
    recordType: "refund",
    description: "Requested $1,200.00 partial refund for PAY-TX-8008.",
  },
  {
    id: "ph-4",
    event: "payment_failed",
    actor: "Mock Payment Gateway",
    timestamp: "2026-12-15T14:20:00Z",
    relatedRecordId: "PAY-TX-8005",
    recordType: "payment",
    description: "Simulated settlement gateway timeout on SIM-COL-51005.",
  },
];

export const MOCK_MONTHLY_COLLECTIONS = [
  { month: "Jul", collected: 118000, refunded: 2400 },
  { month: "Aug", collected: 132000, refunded: 1800 },
  { month: "Sep", collected: 146000, refunded: 3100 },
  { month: "Oct", collected: 161000, refunded: 2200 },
  { month: "Nov", collected: 179000, refunded: 2900 },
  { month: "Dec", collected: 198000, refunded: 2400 },
];
