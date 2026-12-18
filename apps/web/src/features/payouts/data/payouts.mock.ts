import type {
  EligibleCommissionCandidate,
  FinanceRole,
  PaymentMethod,
  PayoutBatch,
  PayoutHistoryEntry,
  PayoutHistoryEventType,
  PayoutRecord,
  PayoutStatus,
  ReconciliationItem,
  ReconciliationStatus,
} from "../types/payout.types";

export const PAYOUT_STATUS_LABELS: Record<PayoutStatus, string> = {
  draft: "Draft",
  pending_approval: "Pending Approval",
  approved: "Approved",
  processing: "Processing",
  paid: "Paid",
  rejected: "Rejected",
  failed: "Failed",
  cancelled: "Cancelled",
  reversed: "Reversed",
};

export const PAYMENT_METHOD_LABELS: Record<PaymentMethod, string> = {
  ach: "ACH Transfer",
  wire: "Domestic Wire",
  sepa: "SEPA Credit",
  mock_transfer: "Mock Simulation",
};

export const RECONCILIATION_STATUS_LABELS: Record<
  ReconciliationStatus,
  string
> = {
  matched: "Matched",
  unmatched: "Unmatched",
  amount_mismatch: "Amount Mismatch",
  pending: "Pending",
};

export const FINANCE_ROLE_LABELS: Record<FinanceRole, string> = {
  finance_executive: "Finance Executive",
  finance_manager: "Finance Manager",
};

export const PAYOUT_EVENT_LABELS: Record<PayoutHistoryEventType, string> = {
  batch_created: "Batch Created",
  commission_allocated: "Commission Allocated",
  batch_submitted: "Batch Submitted",
  batch_approved: "Batch Approved",
  batch_rejected: "Batch Rejected",
  processing_initiated: "Processing Initiated",
  payment_failed: "Payment Failed",
  payment_retried: "Payment Retried",
  payment_confirmed: "Payment Confirmed",
  payout_reconciled: "Payout Reconciled",
  payout_reversed: "Payout Reversed",
};

const PARTNERS_SEED = [
  { id: "PRT-2001", name: "Vanguard Advisory Group", mask: "•••• •••• 4101", method: "ach" as PaymentMethod },
  { id: "PRT-2002", name: "Apex Channel Partners", mask: "•••• •••• 4102", method: "sepa" as PaymentMethod },
  { id: "PRT-2003", name: "Summit FinTech Collective", mask: "•••• •••• 4103", method: "ach" as PaymentMethod },
  { id: "PRT-2005", name: "Catalyst B2B Solutions", mask: "•••• •••• 4105", method: "wire" as PaymentMethod },
  { id: "PRT-2015", name: "Beacon Cloud Resellers", mask: "•••• •••• 4115", method: "ach" as PaymentMethod },
];

const RECORD_STATUS_CYCLE: PayoutStatus[] = [
  "paid",
  "paid",
  "pending_approval",
  "approved",
  "processing",
  "failed",
  "paid",
  "paid",
];

export const MOCK_PAYOUT_RECORDS: PayoutRecord[] = Array.from(
  { length: 26 },
  (_, index) => {
    const partner = PARTNERS_SEED[index % PARTNERS_SEED.length];
    const gross = 6400 + index * 1150;
    const deductions = Math.round(gross * 500 / 10000);
    const net = Math.round((gross - deductions) * 100) / 100;
    const status =
      index === 25 ? "reversed" : RECORD_STATUS_CYCLE[index % RECORD_STATUS_CYCLE.length];
    const reconciliationStatus: ReconciliationStatus =
      status === "paid"
        ? "matched"
        : status === "failed"
          ? "unmatched"
          : status === "processing"
            ? index % 2 === 0
              ? "amount_mismatch"
              : "pending"
            : "pending";

    const day = String(Math.max(1, 26 - index)).padStart(2, "0");

    return {
      id: `PAY-${7001 + index}`,
      partnerId: partner.id,
      partnerName: partner.name,
      maskedBankAccount: partner.mask,
      batchId: `BATCH-2026-${101 + (index % 5)}`,
      commissionIds: [`CALC-${5001 + index}`],
      grossCommission: status === "reversed" ? -gross : gross,
      deductions: status === "reversed" ? -deductions : deductions,
      netPayout: status === "reversed" ? -net : net,
      paymentMethod: partner.method,
      paymentReference: `REF-SIM-${9001 + index}`,
      idempotencyKey: `idem-pay-${7001 + index}`,
      payoutDate: `2026-12-${day}T12:00:00Z`,
      status,
      reconciliationStatus,
      reversalOfPayoutId: index === 25 ? "PAY-7002" : undefined,
      failureReason:
        status === "failed"
          ? "Simulated bank routing timeout during mock transfer."
          : undefined,
      retryCount: status === "failed" ? 1 : 0,
    };
  }
);

export const MOCK_ELIGIBLE_CANDIDATES: EligibleCommissionCandidate[] = [
  {
    commissionId: "CALC-5010",
    transactionId: "TXN-2026-8810",
    partnerId: "PRT-2001",
    partnerName: "Vanguard Advisory Group",
    partnerOperationalStatus: "active",
    partnerVerificationStatus: "approved",
    maskedBankAccount: "•••• •••• 4101",
    commissionStatus: "approved",
    commissionPayoutStatus: "unpaid",
    grossAmount: 5190,
    calculatedDate: "2026-12-12",
  },
  {
    commissionId: "CALC-5011",
    transactionId: "TXN-2026-8811",
    partnerId: "PRT-2002",
    partnerName: "Apex Channel Partners",
    partnerOperationalStatus: "active",
    partnerVerificationStatus: "approved",
    maskedBankAccount: "•••• •••• 4102",
    commissionStatus: "approved",
    commissionPayoutStatus: "unpaid",
    grossAmount: 5580,
    calculatedDate: "2026-12-13",
  },
  {
    commissionId: "CALC-5012",
    transactionId: "TXN-2026-8812",
    partnerId: "PRT-2003",
    partnerName: "Summit FinTech Collective",
    partnerOperationalStatus: "active",
    partnerVerificationStatus: "approved",
    maskedBankAccount: "•••• •••• 4103",
    commissionStatus: "approved",
    commissionPayoutStatus: "unpaid",
    grossAmount: 5830,
    calculatedDate: "2026-12-14",
  },
  {
    commissionId: "CALC-5013",
    transactionId: "TXN-2026-8813",
    partnerId: "PRT-2005",
    partnerName: "Catalyst B2B Solutions",
    partnerOperationalStatus: "active",
    partnerVerificationStatus: "approved",
    maskedBankAccount: "•••• •••• 4105",
    commissionStatus: "approved",
    commissionPayoutStatus: "unpaid",
    grossAmount: 1250,
    calculatedDate: "2026-12-14",
  },
  {
    commissionId: "CALC-5014",
    transactionId: "TXN-2026-8814",
    partnerId: "PRT-2015",
    partnerName: "Beacon Cloud Resellers",
    partnerOperationalStatus: "active",
    partnerVerificationStatus: "approved",
    maskedBankAccount: "•••• •••• 4115",
    commissionStatus: "approved",
    commissionPayoutStatus: "unpaid",
    grossAmount: 5950,
    calculatedDate: "2026-12-15",
  },
  // Intentionally ineligible candidates so validation rules are visibly demonstrated
  {
    commissionId: "CALC-5015",
    transactionId: "TXN-2026-8815",
    partnerId: "PRT-2004",
    partnerName: "Horizon Growth Network",
    partnerOperationalStatus: "inactive",
    partnerVerificationStatus: "pending_review",
    maskedBankAccount: "•••• •••• 4104",
    commissionStatus: "approved",
    commissionPayoutStatus: "unpaid",
    grossAmount: 4200,
    calculatedDate: "2026-12-15",
  },
  {
    commissionId: "CALC-5016",
    transactionId: "TXN-2026-8816",
    partnerId: "PRT-2001",
    partnerName: "Vanguard Advisory Group",
    partnerOperationalStatus: "active",
    partnerVerificationStatus: "approved",
    maskedBankAccount: "•••• •••• 4101",
    commissionStatus: "pending_review",
    commissionPayoutStatus: "unpaid",
    grossAmount: 3600,
    calculatedDate: "2026-12-16",
  },
];

export const MOCK_PAYOUT_BATCHES: PayoutBatch[] = [
  {
    id: "BATCH-2026-101",
    periodLabel: "December 2026 – Cycle A",
    status: "pending_approval",
    commissionIds: ["CALC-5001", "CALC-5002"],
    partnerCount: 2,
    commissionCount: 2,
    grossAmount: 18500,
    deductions: 925,
    netAmount: 17575,
    submittedBy: "Marcus Holloway (Finance Executive)",
    submittedAt: "2026-12-15T14:00:00Z",
    idempotencyKey: "idem-batch-101",
    partnerBreakdown: [
      {
        partnerId: "PRT-2001",
        partnerName: "Vanguard Advisory Group",
        maskedBankAccount: "•••• •••• 4101",
        commissionCount: 1,
        commissionIds: ["CALC-5001"],
        grossAmount: 10500,
        deductions: 525,
        netAmount: 9975,
      },
      {
        partnerId: "PRT-2002",
        partnerName: "Apex Channel Partners",
        maskedBankAccount: "•••• •••• 4102",
        commissionCount: 1,
        commissionIds: ["CALC-5002"],
        grossAmount: 8000,
        deductions: 400,
        netAmount: 7600,
      },
    ],
    notes: "Standard mid-month partner disbursement.",
  },
  {
    id: "BATCH-2026-102",
    periodLabel: "December 2026 – Cycle B",
    status: "approved",
    commissionIds: ["CALC-5003", "CALC-5004"],
    partnerCount: 2,
    commissionCount: 2,
    grossAmount: 14200,
    deductions: 710,
    netAmount: 13490,
    submittedBy: "Marcus Holloway (Finance Executive)",
    submittedAt: "2026-12-14T10:30:00Z",
    reviewedBy: "Elena Vance (Finance Manager)",
    reviewedAt: "2026-12-14T16:15:00Z",
    idempotencyKey: "idem-batch-102",
    partnerBreakdown: [
      {
        partnerId: "PRT-2003",
        partnerName: "Summit FinTech Collective",
        maskedBankAccount: "•••• •••• 4103",
        commissionCount: 1,
        commissionIds: ["CALC-5003"],
        grossAmount: 8200,
        deductions: 410,
        netAmount: 7790,
      },
      {
        partnerId: "PRT-2005",
        partnerName: "Catalyst B2B Solutions",
        maskedBankAccount: "•••• •••• 4105",
        commissionCount: 1,
        commissionIds: ["CALC-5004"],
        grossAmount: 6000,
        deductions: 300,
        netAmount: 5700,
      },
    ],
  },
  {
    id: "BATCH-2026-103",
    periodLabel: "November 2026 – Final",
    status: "paid",
    commissionIds: ["CALC-5005"],
    partnerCount: 1,
    commissionCount: 1,
    grossAmount: 24000,
    deductions: 1200,
    netAmount: 22800,
    submittedBy: "Marcus Holloway (Finance Executive)",
    submittedAt: "2026-11-28T09:00:00Z",
    reviewedBy: "Elena Vance (Finance Manager)",
    reviewedAt: "2026-11-28T15:00:00Z",
    idempotencyKey: "idem-batch-103",
    partnerBreakdown: [
      {
        partnerId: "PRT-2001",
        partnerName: "Vanguard Advisory Group",
        maskedBankAccount: "•••• •••• 4101",
        commissionCount: 1,
        commissionIds: ["CALC-5005"],
        grossAmount: 24000,
        deductions: 1200,
        netAmount: 22800,
      },
    ],
  },
];

export const MOCK_RECONCILIATION_ITEMS: ReconciliationItem[] = [
  {
    id: "REC-8001",
    paymentReference: "REF-SIM-9001",
    payoutId: "PAY-7001",
    partnerId: "PRT-2001",
    partnerName: "Vanguard Advisory Group",
    expectedAmount: 6080,
    actualAmount: 6080,
    transactionDate: "2026-12-16",
    status: "matched",
    notes: "Simulated settlement confirmed.",
  },
  {
    id: "REC-8002",
    paymentReference: "REF-SIM-9005",
    payoutId: "PAY-7005",
    partnerId: "PRT-2015",
    partnerName: "Beacon Cloud Resellers",
    expectedAmount: 10450,
    actualAmount: 10425,
    transactionDate: "2026-12-15",
    status: "amount_mismatch",
    notes: "Correspondent bank fee variance of $25.00 detected in mock feed.",
  },
  {
    id: "REC-8003",
    paymentReference: "REF-SIM-9006",
    payoutId: "PAY-7006",
    partnerId: "PRT-2001",
    partnerName: "Vanguard Advisory Group",
    expectedAmount: 11542.5,
    actualAmount: null,
    transactionDate: "2026-12-14",
    status: "unmatched",
    notes: "Failed payout; awaiting guarded retry.",
  },
  {
    id: "REC-8004",
    paymentReference: "REF-SIM-9003",
    payoutId: "PAY-7003",
    partnerId: "PRT-2003",
    partnerName: "Summit FinTech Collective",
    expectedAmount: 8265,
    actualAmount: null,
    transactionDate: "2026-12-15",
    status: "pending",
    notes: "Awaiting simulated clearing confirmation.",
  },
];

export const MOCK_PAYOUT_HISTORY: PayoutHistoryEntry[] = [
  {
    id: "phist-1",
    event: "batch_created",
    actor: "Marcus Holloway (Finance Executive)",
    timestamp: "2026-12-15T13:45:00Z",
    recordId: "BATCH-2026-101",
    recordType: "batch",
    description: "Created December 2026 – Cycle A draft batch with 2 approved commissions.",
  },
  {
    id: "phist-2",
    event: "batch_submitted",
    actor: "Marcus Holloway (Finance Executive)",
    timestamp: "2026-12-15T14:00:00Z",
    recordId: "BATCH-2026-101",
    recordType: "batch",
    description: "Submitted BATCH-2026-101 ($17,575.00 net) for Finance Manager approval.",
  },
  {
    id: "phist-3",
    event: "batch_approved",
    actor: "Elena Vance (Finance Manager)",
    timestamp: "2026-12-14T16:15:00Z",
    recordId: "BATCH-2026-102",
    recordType: "batch",
    description: "Approved BATCH-2026-102 ($13,490.00 net) for simulated disbursement.",
  },
  {
    id: "phist-4",
    event: "payment_failed",
    actor: "Mock Disbursement Engine",
    timestamp: "2026-12-14T18:20:00Z",
    recordId: "PAY-7006",
    recordType: "payout",
    description: "PAY-7006 failed due to simulated bank routing timeout.",
  },
  {
    id: "phist-5",
    event: "payout_reconciled",
    actor: "Elena Vance (Finance Manager)",
    timestamp: "2026-12-16T09:30:00Z",
    recordId: "PAY-7001",
    recordType: "reconciliation",
    description: "Matched REF-SIM-9001 ($6,080.00) and finalized Paid status.",
  },
  {
    id: "phist-6",
    event: "payout_reversed",
    actor: "Elena Vance (Finance Manager)",
    timestamp: "2026-12-16T11:45:00Z",
    recordId: "PAY-7026",
    recordType: "payout",
    description: "Recorded non-destructive reversal for PAY-7002.",
  },
];

export const MOCK_PAYOUT_MONTHLY_TREND = [
  { month: "Jul", paid: 54000, pending: 9200, failed: 1800 },
  { month: "Aug", paid: 61200, pending: 10400, failed: 1200 },
  { month: "Sep", paid: 67800, pending: 11900, failed: 950 },
  { month: "Oct", paid: 72400, pending: 13200, failed: 2100 },
  { month: "Nov", paid: 79100, pending: 14800, failed: 1400 },
  { month: "Dec", paid: 86500, pending: 17575, failed: 2450 },
];
