export type InvoiceStatus =
  | "draft"
  | "pending_approval"
  | "approved"
  | "issued"
  | "partially_paid"
  | "paid"
  | "overdue"
  | "rejected"
  | "cancelled"
  | "void";

export type InvoicePaymentStatus = "confirmed" | "pending" | "reversed";

export type InvoicePaymentMethod = "ach" | "wire" | "card" | "check" | "mock_settlement";

export type DiscountType = "none" | "percentage" | "fixed";

export type InvoiceCurrency = "USD" | "EUR" | "GBP";

export type InvoiceDateRange = "30d" | "90d" | "ytd" | "12m";

export type FinanceApproverRole = "billing_analyst" | "finance_manager";

export type RecurringFrequency = "monthly" | "quarterly" | "annual";

export interface InvoiceLineItem {
  id: string;
  description: string;
  quantity: number;
  unitPrice: number;
  discountType: DiscountType;
  discountValue: number;
  taxRatePercent: number;
  lineSubtotal: number;
  lineDiscount: number;
  lineTax: number;
  lineTotal: number;
}

export interface InvoicePaymentRecord {
  id: string;
  invoiceId: string;
  amount: number;
  paymentDate: string;
  paymentMethod: InvoicePaymentMethod;
  transactionReference: string;
  status: InvoicePaymentStatus;
  recordedBy: string;
  reversalOfPaymentId?: string;
  notes?: string;
}

export interface Invoice {
  id: string;
  /** Draft identifier before issuance; official invoiceNumber is generated only on issue. */
  draftNumber: string;
  invoiceNumber?: string;
  customerId: string;
  customerName: string;
  customerEmail: string;
  contactPerson: string;
  billingAddress: string;
  invoiceDate: string;
  dueDate: string;
  paymentTerms: string;
  purchaseOrderNumber?: string;
  currency: InvoiceCurrency;
  lineItems: InvoiceLineItem[];
  subtotal: number;
  discountTotal: number;
  taxTotal: number;
  invoiceTotal: number;
  paidAmount: number;
  outstandingAmount: number;
  status: InvoiceStatus;
  notes?: string;
  paymentInstructions?: string;
  templateId?: string;
  createdBy: string;
  submittedAt?: string;
  approvedBy?: string;
  approvedAt?: string;
  issuedAt?: string;
  cancellationReason?: string;
  voidReason?: string;
  createdAt: string;
  updatedAt: string;
}

export interface InvoiceTemplate {
  id: string;
  name: string;
  description: string;
  paymentTerms: string;
  currency: InvoiceCurrency;
  paymentInstructions: string;
  notes: string;
  defaultLineItems: {
    description: string;
    quantity: number;
    unitPrice: number;
    discountType: DiscountType;
    discountValue: number;
    taxRatePercent: number;
  }[];
}

export interface RecurringInvoiceSchedule {
  id: string;
  name: string;
  customerId: string;
  customerName: string;
  frequency: RecurringFrequency;
  startDate: string;
  endDate?: string;
  nextInvoiceDate: string;
  status: "active" | "paused";
  currency: InvoiceCurrency;
  estimatedTotal: number;
  lineItemsCount: number;
}

export type InvoiceHistoryAction =
  | "draft_created"
  | "invoice_updated"
  | "submitted_for_approval"
  | "approved"
  | "rejected"
  | "issued"
  | "payment_recorded"
  | "payment_reversed"
  | "invoice_cancelled"
  | "invoice_voided";

export interface InvoiceHistoryEntry {
  id: string;
  action: InvoiceHistoryAction;
  actor: string;
  timestamp: string;
  affectedRecordId: string;
  description: string;
}

export interface InvoiceDashboardResult {
  dateRange: InvoiceDateRange;
  metrics: {
    totalInvoicedAmount: number;
    totalPaidAmount: number;
    outstandingAmount: number;
    overdueAmount: number;
    draftCount: number;
  };
  monthlyTrend: {
    month: string;
    invoiced: number;
    paid: number;
  }[];
  statusDistribution: {
    status: string;
    count: number;
    amount: number;
  }[];
  recentInvoices: Invoice[];
  topCustomers: {
    customerId: string;
    customerName: string;
    totalInvoiced: number;
    invoiceCount: number;
  }[];
}

export type InvoiceSortField =
  | "id"
  | "customerName"
  | "invoiceDate"
  | "dueDate"
  | "invoiceTotal"
  | "outstandingAmount"
  | "status";

export type SortDirection = "asc" | "desc";

export interface InvoiceListParams {
  search?: string;
  customerId?: string | "all";
  status?: InvoiceStatus | "all";
  dateFrom?: string;
  dateTo?: string;
  sortBy?: InvoiceSortField;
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
