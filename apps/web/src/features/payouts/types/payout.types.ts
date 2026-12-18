export type PayoutStatus =
  | "draft"
  | "pending_approval"
  | "approved"
  | "processing"
  | "paid"
  | "rejected"
  | "failed"
  | "cancelled"
  | "reversed";

export type PaymentMethod = "ach" | "wire" | "sepa" | "mock_transfer";

export type ReconciliationStatus =
  | "matched"
  | "unmatched"
  | "amount_mismatch"
  | "pending";

export type FinanceRole = "finance_executive" | "finance_manager";

export type PayoutDateRange = "30d" | "90d" | "ytd" | "12m";

export interface EligibleCommissionCandidate {
  commissionId: string;
  transactionId: string;
  partnerId: string;
  partnerName: string;
  partnerOperationalStatus: "active" | "suspended" | "inactive";
  partnerVerificationStatus:
    | "approved"
    | "pending_review"
    | "rejected"
    | "not_submitted"
    | "additional_info_required";
  maskedBankAccount: string;
  commissionStatus:
    | "approved"
    | "calculated"
    | "pending_review"
    | "rejected"
    | "reversed";
  commissionPayoutStatus: "unpaid" | "queued" | "paid";
  grossAmount: number;
  calculatedDate: string;
  allocatedBatchId?: string;
}

export interface PayoutRecord {
  id: string;
  partnerId: string;
  partnerName: string;
  maskedBankAccount: string;
  batchId: string;
  commissionIds: string[];
  grossCommission: number;
  deductions: number;
  netPayout: number;
  paymentMethod: PaymentMethod;
  paymentReference: string;
  idempotencyKey: string;
  payoutDate: string;
  status: PayoutStatus;
  reconciliationStatus: ReconciliationStatus;
  reversalOfPayoutId?: string;
  failureReason?: string;
  retryCount: number;
}

export interface PayoutBatchPartnerBreakdown {
  partnerId: string;
  partnerName: string;
  maskedBankAccount: string;
  commissionCount: number;
  commissionIds: string[];
  grossAmount: number;
  deductions: number;
  netAmount: number;
}

export interface PayoutBatch {
  id: string;
  periodLabel: string;
  status: PayoutStatus;
  commissionIds: string[];
  partnerCount: number;
  commissionCount: number;
  grossAmount: number;
  deductions: number;
  netAmount: number;
  submittedBy: string;
  submittedAt: string;
  reviewedBy?: string;
  reviewedAt?: string;
  reviewReason?: string;
  idempotencyKey: string;
  partnerBreakdown: PayoutBatchPartnerBreakdown[];
  notes?: string;
}

export interface ReconciliationItem {
  id: string;
  paymentReference: string;
  payoutId: string;
  partnerId: string;
  partnerName: string;
  expectedAmount: number;
  actualAmount: number | null;
  transactionDate: string;
  status: ReconciliationStatus;
  notes?: string;
}

export type PayoutHistoryEventType =
  | "batch_created"
  | "commission_allocated"
  | "batch_submitted"
  | "batch_approved"
  | "batch_rejected"
  | "processing_initiated"
  | "payment_failed"
  | "payment_retried"
  | "payment_confirmed"
  | "payout_reconciled"
  | "payout_reversed";

export interface PayoutHistoryEntry {
  id: string;
  event: PayoutHistoryEventType;
  actor: string;
  timestamp: string;
  recordId: string;
  recordType: "batch" | "payout" | "reconciliation";
  description: string;
}

export interface PayoutDashboardResult {
  dateRange: PayoutDateRange;
  metrics: {
    totalPayoutAmount: number;
    totalPaidAmount: number;
    pendingApprovalAmount: number;
    processingAmount: number;
    failedPayoutAmount: number;
  };
  monthlyTrend: {
    month: string;
    paid: number;
    pending: number;
    failed: number;
  }[];
  statusDistribution: {
    status: string;
    count: number;
    amount: number;
  }[];
  recentPayouts: PayoutRecord[];
  topPartnersByPayout: {
    partnerId: string;
    partnerName: string;
    totalNetPayout: number;
    payoutCount: number;
  }[];
}

export type PayoutRecordSortField =
  | "id"
  | "partnerName"
  | "grossCommission"
  | "netPayout"
  | "payoutDate"
  | "status";

export type SortDirection = "asc" | "desc";

export interface PayoutRecordsParams {
  search?: string;
  status?: PayoutStatus | "all";
  paymentMethod?: PaymentMethod | "all";
  sortBy?: PayoutRecordSortField;
  sortDirection?: SortDirection;
  page?: number;
  pageSize?: number;
}

export interface PaginatedResult<T> {
  items: T[];
  total: number;
  page: number;
  pageSize: number;
  totalPages: number;
}
