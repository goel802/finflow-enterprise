export type ReportCategory =
  | "financial"
  | "revenue"
  | "invoices"
  | "payments"
  | "payouts"
  | "commissions"
  | "partners"
  | "customers";

export type ReportDataSource =
  | "invoices"
  | "payments"
  | "commissions"
  | "payouts"
  | "partners"
  | "customers";

export type ReportVisualizationType =
  | "table"
  | "bar"
  | "line"
  | "donut"
  | "kpi";

export type ReportAggregation = "sum" | "avg" | "count" | "min" | "max";

export type ReportDateRange = "30d" | "90d" | "ytd" | "12m";

export type ScheduleFrequency = "daily" | "weekly" | "monthly" | "custom";

export interface ReportFilterParams {
  dateRange?: ReportDateRange;
  financialYear?: string;
  month?: string;
  partnerId?: string;
  customerId?: string;
  currency?: "all" | "USD" | "EUR" | "GBP";
  status?: string;
}

export interface AgingBucketSummary {
  bucket: "Current" | "1-30 days" | "31-60 days" | "61-90 days" | "90+ days";
  count: number;
  amount: number;
}

export interface ExecutiveAnalyticsResult {
  filters: ReportFilterParams;
  kpis: {
    totalRevenue: number;
    totalCollections: number;
    outstandingBalance: number;
    totalCommissions: number;
    totalPayouts: number;
    netCollections: number;
  };
  revenueTrend: { month: string; revenue: number; collections: number }[];
  collectionVsOutstanding: {
    month: string;
    collected: number;
    outstanding: number;
  }[];
  invoiceStatusDistribution: { status: string; count: number; amount: number }[];
  paymentMethodDistribution: { method: string; amount: number; count: number }[];
  commissionVsPayout: {
    month: string;
    commissions: number;
    payouts: number;
  }[];
  topPartnersByRevenue: {
    partnerId: string;
    partnerName: string;
    partnerType: string;
    revenue: number;
    commission: number;
  }[];
  topCustomersByCollections: {
    customerId: string;
    customerName: string;
    collected: number;
    outstanding: number;
  }[];
  revenueByPartnerType: {
    partnerType: string;
    revenue: number;
    sharePercent: number;
  }[];
}

export interface FinancialReportResult {
  revenueSummary: number;
  collectionsSummary: number;
  refundSummary: number;
  netCollections: number;
  outstandingBalance: number;
  commissionExpense: number;
  partnerPayoutSummary: number;
  momComparison: {
    currentMonthLabel: string;
    previousMonthLabel: string;
    currentRevenue: number;
    previousRevenue: number;
    changePercent: number;
  };
  yoyComparison: {
    currentYearLabel: string;
    previousYearLabel: string;
    currentRevenue: number;
    previousRevenue: number;
    changePercent: number;
  };
  kpiDefinitions: { name: string; definition: string }[];
}

export interface InvoiceReportResult {
  totalInvoices: number;
  issuedInvoices: number;
  paidInvoices: number;
  partiallyPaidInvoices: number;
  overdueInvoices: number;
  averageInvoiceValue: number;
  averageCollectionDays: number;
  agingBuckets: AgingBucketSummary[];
}

export interface CommissionPayoutReportResult {
  approvedCommission: number;
  pendingCommission: number;
  unpaidCommissionLiability: number;
  totalPayouts: number;
  failedPayouts: number;
  avgProcessingDays: number;
  commissionByPartner: {
    partnerName: string;
    totalCommission: number;
    allocatedToPayout: number;
    unallocatedLiability: number;
  }[];
  commissionByRule: {
    ruleName: string;
    count: number;
    totalCommission: number;
  }[];
}

export interface PartnerPerformanceReportResult {
  totalPartners: number;
  activePartners: number;
  newPartners: number;
  partners: {
    id: string;
    name: string;
    partnerType: string;
    revenue: number;
    commissionEarned: number;
    payoutReceived: number;
    pendingCommission: number;
  }[];
}

export interface CustomerAnalyticsReportResult {
  totalCustomers: number;
  activeCustomers: number;
  newCustomers: number;
  repeatCustomerRatePercent: number;
  customers: {
    id: string;
    name: string;
    type: string;
    invoicedRevenue: number;
    collectedAmount: number;
    outstandingBalance: number;
  }[];
}

export interface CustomReportConfiguration {
  category: ReportCategory;
  dataSource: ReportDataSource;
  columns: string[];
  groupBy: string;
  aggregation: ReportAggregation;
  metricField: string;
  visualization: ReportVisualizationType;
  filterStatus?: string;
}

export interface SavedReport {
  id: string;
  name: string;
  description: string;
  category: ReportCategory;
  owner: string;
  createdDate: string;
  lastModified: string;
  visibility: "private" | "organization";
  configuration: CustomReportConfiguration;
}

export interface ScheduledReport {
  id: string;
  reportName: string;
  frequency: ScheduleFrequency;
  startDate: string;
  nextExecution: string;
  recipientMetadata: string;
  status: "active" | "paused";
}

export interface ReportPreviewRow {
  groupKey: string;
  count: number;
  aggregatedValue: number;
  rawRows: Record<string, string | number>[];
}
