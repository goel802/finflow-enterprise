import type {
  ReportDataSource,
  SavedReport,
  ScheduledReport,
} from "../types/report.types";

export const DATA_SOURCE_SCHEMA: Record<
  ReportDataSource,
  {
    label: string;
    columns: { key: string; label: string }[];
    groupFields: { key: string; label: string }[];
    metricFields: { key: string; label: string }[];
  }
> = {
  invoices: {
    label: "Invoices",
    columns: [
      { key: "id", label: "Invoice ID" },
      { key: "customerName", label: "Customer" },
      { key: "status", label: "Status" },
      { key: "currency", label: "Currency" },
      { key: "invoiceTotal", label: "Invoice Total" },
      { key: "outstandingAmount", label: "Outstanding" },
    ],
    groupFields: [
      { key: "status", label: "Invoice Status" },
      { key: "customerName", label: "Customer" },
      { key: "currency", label: "Currency" },
    ],
    metricFields: [
      { key: "invoiceTotal", label: "Invoice Total" },
      { key: "outstandingAmount", label: "Outstanding Balance" },
      { key: "paidAmount", label: "Paid Amount" },
    ],
  },
  payments: {
    label: "Customer Payments",
    columns: [
      { key: "id", label: "Transaction ID" },
      { key: "customerName", label: "Customer" },
      { key: "paymentMethod", label: "Method" },
      { key: "paymentStatus", label: "Status" },
      { key: "grossAmount", label: "Gross Amount" },
      { key: "netAmount", label: "Net Amount" },
    ],
    groupFields: [
      { key: "paymentMethod", label: "Payment Method" },
      { key: "paymentStatus", label: "Payment Status" },
      { key: "customerName", label: "Customer" },
    ],
    metricFields: [
      { key: "grossAmount", label: "Gross Amount" },
      { key: "netAmount", label: "Net Amount" },
      { key: "refundAmount", label: "Refund Amount" },
    ],
  },
  commissions: {
    label: "Commission Calculations",
    columns: [
      { key: "id", label: "Calculation ID" },
      { key: "partnerName", label: "Partner" },
      { key: "partnerType", label: "Partner Tier" },
      { key: "status", label: "Status" },
      { key: "calculatedCommission", label: "Commission" },
    ],
    groupFields: [
      { key: "partnerType", label: "Partner Tier" },
      { key: "status", label: "Calculation Status" },
      { key: "partnerName", label: "Partner" },
    ],
    metricFields: [
      { key: "calculatedCommission", label: "Calculated Commission" },
      { key: "transactionAmount", label: "Transaction Amount" },
    ],
  },
  payouts: {
    label: "Partner Payouts",
    columns: [
      { key: "id", label: "Payout ID" },
      { key: "partnerName", label: "Partner" },
      { key: "paymentMethod", label: "Method" },
      { key: "status", label: "Status" },
      { key: "netPayout", label: "Net Payout" },
    ],
    groupFields: [
      { key: "status", label: "Payout Status" },
      { key: "paymentMethod", label: "Method" },
      { key: "partnerName", label: "Partner" },
    ],
    metricFields: [
      { key: "netPayout", label: "Net Payout" },
      { key: "grossCommission", label: "Gross Commission" },
    ],
  },
  partners: {
    label: "Partner Directory",
    columns: [
      { key: "id", label: "Partner ID" },
      { key: "companyName", label: "Company" },
      { key: "partnerType", label: "Type" },
      { key: "operationalStatus", label: "Status" },
      { key: "totalRevenue", label: "Attributed Revenue" },
    ],
    groupFields: [
      { key: "partnerType", label: "Partner Type" },
      { key: "operationalStatus", label: "Operational Status" },
      { key: "verificationStatus", label: "Verification Status" },
    ],
    metricFields: [
      { key: "totalRevenue", label: "Total Revenue" },
      { key: "totalCommission", label: "Total Commission" },
    ],
  },
  customers: {
    label: "Customer Directory",
    columns: [
      { key: "id", label: "Customer ID" },
      { key: "companyName", label: "Company" },
      { key: "customerType", label: "Type" },
      { key: "status", label: "Status" },
      { key: "annualContractValue", label: "ACV" },
    ],
    groupFields: [
      { key: "customerType", label: "Customer Type" },
      { key: "status", label: "Customer Status" },
    ],
    metricFields: [{ key: "annualContractValue", label: "Annual Contract Value" }],
  },
};

export const INITIAL_SAVED_REPORTS: SavedReport[] = [
  {
    id: "RPT-101",
    name: "Executive Invoice Status Summary",
    description: "Breakdown of invoice totals grouped by lifecycle status.",
    category: "invoices",
    owner: "Elena Vance (Finance Manager)",
    createdDate: "2026-12-10",
    lastModified: "2026-12-16",
    visibility: "organization",
    configuration: {
      category: "invoices",
      dataSource: "invoices",
      columns: ["id", "customerName", "status", "invoiceTotal"],
      groupBy: "status",
      aggregation: "sum",
      metricField: "invoiceTotal",
      visualization: "bar",
    },
  },
  {
    id: "RPT-102",
    name: "Net Collections by Payment Method",
    description: "Customer collections grouped by payment channel.",
    category: "payments",
    owner: "Elena Vance (Finance Manager)",
    createdDate: "2026-12-12",
    lastModified: "2026-12-15",
    visibility: "organization",
    configuration: {
      category: "payments",
      dataSource: "payments",
      columns: ["id", "customerName", "paymentMethod", "netAmount"],
      groupBy: "paymentMethod",
      aggregation: "sum",
      metricField: "netAmount",
      visualization: "donut",
    },
  },
  {
    id: "RPT-103",
    name: "Commission Accruals by Partner Tier",
    description: "Approved and pending commissions grouped by partner tier.",
    category: "commissions",
    owner: "Marcus Holloway (Finance Ops)",
    createdDate: "2026-12-14",
    lastModified: "2026-12-14",
    visibility: "private",
    configuration: {
      category: "commissions",
      dataSource: "commissions",
      columns: ["id", "partnerName", "partnerType", "calculatedCommission"],
      groupBy: "partnerType",
      aggregation: "sum",
      metricField: "calculatedCommission",
      visualization: "table",
    },
  },
];

export const INITIAL_SCHEDULED_REPORTS: ScheduledReport[] = [
  {
    id: "SCH-201",
    reportName: "Monthly Executive Financial Summary",
    frequency: "monthly",
    startDate: "2026-01-01",
    nextExecution: "2027-01-01",
    recipientMetadata: "Executive Finance Distribution List (Mock)",
    status: "active",
  },
  {
    id: "SCH-202",
    reportName: "Weekly Overdue Invoice Aging Digest",
    frequency: "weekly",
    startDate: "2026-11-01",
    nextExecution: "2026-12-21",
    recipientMetadata: "AR & Collections Team (Mock)",
    status: "active",
  },
  {
    id: "SCH-203",
    reportName: "Daily Payment Reconciliation Snapshot",
    frequency: "daily",
    startDate: "2026-12-01",
    nextExecution: "2026-12-19",
    recipientMetadata: "Treasury Operations (Mock)",
    status: "paused",
  },
];
