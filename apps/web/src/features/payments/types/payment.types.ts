export type PaymentMethodType =
  | "bank_transfer"
  | "upi"
  | "credit_card"
  | "debit_card"
  | "cheque"
  | "cash"
  | "other";

export type PaymentStatus =
  | "initiated"
  | "pending"
  | "successful"
  | "failed"
  | "reversed";

export type AllocationStatus =
  | "unallocated"
  | "partially_allocated"
  | "fully_allocated";

export type RefundStatus =
  | "requested"
  | "pending_approval"
  | "approved"
  | "processing"
  | "successful"
  | "failed"
  | "rejected"
  | "cancelled";

export type PaymentReconciliationStatus =
  | "matched"
  | "unmatched"
  | "amount_mismatch"
  | "duplicate"
  | "pending_review";

export type PaymentCurrency = "USD" | "EUR" | "GBP";

export type PaymentDateRange = "30d" | "90d" | "ytd" | "12m";

export type PaymentReviewerRole = "payments_operator" | "finance_manager";

export interface PaymentTransaction {
  id: string;
  invoiceId: string;
  customerId: string;
  customerName: string;
  paymentMethod: PaymentMethodType;
  grossAmount: number;
  refundAmount: number;
  netAmount: number;
  currency: PaymentCurrency;
  transactionDate: string;
  paymentReference: string;
  idempotencyKey: string;
  paymentStatus: PaymentStatus;
  allocationStatus: AllocationStatus;
  reconciliationStatus: PaymentReconciliationStatus;
  allocatedAmount: number;
  unallocatedAmount: number;
  retryCount: number;
  failureReason?: string;
  notes?: string;
  attachmentReference?: string;
  createdBy: string;
}

export interface PaymentAllocation {
  id: string;
  paymentId: string;
  invoiceId: string;
  allocatedAmount: number;
  allocationDate: string;
  status: AllocationStatus;
  allocatedBy: string;
}

export interface RefundRecord {
  id: string;
  originalPaymentId: string;
  invoiceId: string;
  customerId: string;
  customerName: string;
  refundAmount: number;
  currency: PaymentCurrency;
  refundReason: string;
  requestedDate: string;
  requestedBy: string;
  approvedBy?: string;
  rejectionReason?: string;
  refundReference: string;
  idempotencyKey: string;
  status: RefundStatus;
}

export interface BankStatementEntry {
  id: string;
  statementReference: string;
  amount: number;
  currency: PaymentCurrency;
  valueDate: string;
  matchedReconciliationId?: string;
}

export interface PaymentReconciliationRecord {
  id: string;
  paymentId: string;
  paymentReference: string;
  customerName: string;
  expectedAmount: number;
  statementAmount: number | null;
  statementEntryId?: string;
  currency: PaymentCurrency;
  transactionDate: string;
  status: PaymentReconciliationStatus;
  notes?: string;
}

export interface PaymentMethodConfig {
  id: string;
  type: PaymentMethodType;
  displayName: string;
  enabled: boolean;
  settlementWindow: string;
  feeModelLabel: string;
  supportedCurrencies: PaymentCurrency[];
  requiresReference: boolean;
  description: string;
}

export type PaymentHistoryEventType =
  | "payment_initiated"
  | "payment_confirmed"
  | "payment_failed"
  | "payment_retried"
  | "payment_allocated"
  | "refund_requested"
  | "refund_approved"
  | "refund_rejected"
  | "refund_processed"
  | "refund_failed"
  | "payment_reconciled"
  | "payment_reversed";

export interface PaymentHistoryEntry {
  id: string;
  event: PaymentHistoryEventType;
  actor: string;
  timestamp: string;
  relatedRecordId: string;
  recordType: "payment" | "refund" | "reconciliation";
  description: string;
}

export interface PaymentDashboardResult {
  dateRange: PaymentDateRange;
  metrics: {
    totalCollected: number;
    successfulPaymentsCount: number;
    pendingPaymentsAmount: number;
    failedPaymentsAmount: number;
    totalRefunds: number;
    netCollections: number;
  };
  monthlyCollectionTrend: {
    month: string;
    collected: number;
    refunded: number;
  }[];
  methodDistribution: {
    method: string;
    amount: number;
    count: number;
  }[];
  recentTransactions: PaymentTransaction[];
  topCustomersByPayments: {
    customerId: string;
    customerName: string;
    totalPaid: number;
    transactionsCount: number;
  }[];
}

export type PaymentSortField =
  | "id"
  | "customerName"
  | "grossAmount"
  | "netAmount"
  | "transactionDate"
  | "paymentStatus";

export type SortDirection = "asc" | "desc";

export interface PaymentTransactionsParams {
  search?: string;
  paymentMethod?: PaymentMethodType | "all";
  paymentStatus?: PaymentStatus | "all";
  reconciliationStatus?: PaymentReconciliationStatus | "all";
  sortBy?: PaymentSortField;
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
