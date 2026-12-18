import { commissionService } from "@/features/commissions/services/commission.service";
import { customerService } from "@/features/customers/services/customer.service";
import { invoiceService } from "@/features/invoices/services/invoice.service";
import { partnerService } from "@/features/partners/services/partner.service";
import { paymentService } from "@/features/payments/services/payment.service";
import { payoutService } from "@/features/payouts/services/payout.service";
import {
  INITIAL_SAVED_REPORTS,
  INITIAL_SCHEDULED_REPORTS,
} from "../data/reports.mock";
import type {
  CustomReportFormValues,
  ScheduledReportFormValues,
} from "../schemas/report.schema";
import type {
  CommissionPayoutReportResult,
  CustomerAnalyticsReportResult,
  CustomReportConfiguration,
  ExecutiveAnalyticsResult,
  FinancialReportResult,
  InvoiceReportResult,
  PartnerPerformanceReportResult,
  ReportFilterParams,
  ReportPreviewRow,
  SavedReport,
  ScheduledReport,
} from "../types/report.types";
import {
  computeGrowthPercent,
  computeInvoiceAgingBuckets,
  fromCents,
  groupAndAggregateRows,
  roundCurrency,
  toCents,
} from "../utils/report.utils";

export interface ReportService {
  getExecutiveAnalytics(
    filters?: ReportFilterParams
  ): Promise<ExecutiveAnalyticsResult>;
  getFinancialReport(
    filters?: ReportFilterParams
  ): Promise<FinancialReportResult>;
  getInvoiceReport(filters?: ReportFilterParams): Promise<InvoiceReportResult>;
  getCommissionPayoutReport(): Promise<CommissionPayoutReportResult>;
  getPartnerPerformanceReport(): Promise<PartnerPerformanceReportResult>;
  getCustomerAnalyticsReport(): Promise<CustomerAnalyticsReportResult>;
  runCustomReportPreview(config: CustomReportConfiguration): Promise<{
    grouped: ReportPreviewRow[];
    rawRows: Record<string, string | number>[];
  }>;
  listSavedReports(search?: string): Promise<SavedReport[]>;
  getSavedReportById(id: string): Promise<SavedReport>;
  saveReport(values: CustomReportFormValues): Promise<SavedReport>;
  updateSavedReport(
    id: string,
    values: CustomReportFormValues
  ): Promise<SavedReport>;
  duplicateSavedReport(id: string): Promise<SavedReport>;
  deleteSavedReport(id: string): Promise<void>;
  listScheduledReports(): Promise<ScheduledReport[]>;
  createScheduledReport(
    values: ScheduledReportFormValues
  ): Promise<ScheduledReport>;
  toggleScheduledReport(id: string): Promise<ScheduledReport>;
  deleteScheduledReport(id: string): Promise<void>;
}

const DATE_RANGE_FACTOR: Record<string, number> = {
  "30d": 1,
  "90d": 1.4,
  ytd: 2.1,
  "12m": 2.6,
};

/**
 * Aggregates analytics directly from existing module services (Customer, Partner,
 * Commission, Payout, Invoice, Payment) without duplicating financial datasets.
 */
export class MockReportService implements ReportService {
  private savedReports: SavedReport[];
  private scheduledReports: ScheduledReport[];

  constructor() {
    this.savedReports = structuredClone(INITIAL_SAVED_REPORTS);
    this.scheduledReports = structuredClone(INITIAL_SCHEDULED_REPORTS);
  }

  async getExecutiveAnalytics(
    filters: ReportFilterParams = {}
  ): Promise<ExecutiveAnalyticsResult> {
    const scale = DATE_RANGE_FACTOR[filters.dateRange ?? "30d"] ?? 1;

    const [
      invResult,
      payResult,
      commResult,
      payoutResult,
      partnerResult,
    ] = await Promise.all([
      invoiceService.listInvoices({
        pageSize: 100,
        customerId: filters.customerId || "all",
      }),
      paymentService.listTransactions({ pageSize: 100 }),
      commissionService.listCalculations({
        pageSize: 100,
        partnerId: filters.partnerId || "all",
      }),
      payoutService.listRecords({ pageSize: 100 }),
      partnerService.listPartners({ pageSize: 100 }),
    ]);

    const invoices = invResult.items.filter((i) => {
      if (
        filters.currency &&
        filters.currency !== "all" &&
        i.currency !== filters.currency
      ) {
        return false;
      }
      if (filters.status && filters.status !== "all" && i.status !== filters.status) {
        return false;
      }
      return true;
    });

    const payments = payResult.items.filter((p) => {
      if (filters.customerId && filters.customerId !== "all" && p.customerId !== filters.customerId) {
        return false;
      }
      if (filters.currency && filters.currency !== "all" && p.currency !== filters.currency) {
        return false;
      }
      return true;
    });

    let revenueCents = 0;
    let outstandingCents = 0;
    const invStatusMap = new Map<string, { count: number; cents: number }>();

    for (const inv of invoices) {
      if (
        inv.status !== "draft" &&
        inv.status !== "cancelled" &&
        inv.status !== "void" &&
        inv.status !== "rejected"
      ) {
        revenueCents += toCents(inv.invoiceTotal);
        outstandingCents += toCents(inv.outstandingAmount);
      }
      const entry = invStatusMap.get(inv.status) ?? { count: 0, cents: 0 };
      entry.count += 1;
      entry.cents += toCents(inv.invoiceTotal);
      invStatusMap.set(inv.status, entry);
    }

    let collectedCents = 0;
    let refundedCents = 0;
    const methodMap = new Map<string, { count: number; cents: number }>();
    const custCollectionMap = new Map<
      string,
      { customerId: string; customerName: string; collectedCents: number }
    >();

    for (const p of payments) {
      if (p.paymentStatus === "successful") {
        collectedCents += toCents(p.grossAmount);
        refundedCents += toCents(p.refundAmount);

        const m = methodMap.get(p.paymentMethod) ?? { count: 0, cents: 0 };
        m.count += 1;
        m.cents += toCents(p.netAmount);
        methodMap.set(p.paymentMethod, m);

        const c = custCollectionMap.get(p.customerId) ?? {
          customerId: p.customerId,
          customerName: p.customerName,
          collectedCents: 0,
        };
        c.collectedCents += toCents(p.netAmount);
        custCollectionMap.set(p.customerId, c);
      }
    }

    let commissionCents = 0;
    for (const c of commResult.items) {
      if (c.status !== "rejected" && c.status !== "reversed" && c.calculatedCommission > 0) {
        commissionCents += toCents(c.calculatedCommission);
      }
    }

    let payoutCents = 0;
    for (const po of payoutResult.items) {
      if (
        filters.partnerId &&
        filters.partnerId !== "all" &&
        po.partnerId !== filters.partnerId
      ) {
        continue;
      }
      if (po.netPayout > 0 && po.status !== "cancelled" && po.status !== "rejected") {
        payoutCents += toCents(po.netPayout);
      }
    }

    const totalRevenue = roundCurrency(fromCents(revenueCents) * scale);
    const totalCollections = roundCurrency(fromCents(collectedCents) * scale);
    const totalRefunds = roundCurrency(fromCents(refundedCents) * scale);
    const netCollections = roundCurrency(totalCollections - totalRefunds);
    const outstandingBalance = roundCurrency(fromCents(outstandingCents));
    const totalCommissions = roundCurrency(fromCents(commissionCents) * scale);
    const totalPayouts = roundCurrency(fromCents(payoutCents) * scale);

    const partnerTypeMap = new Map<string, number>();
    for (const p of partnerResult.items) {
      partnerTypeMap.set(
        p.partnerType,
        roundCurrency((partnerTypeMap.get(p.partnerType) ?? 0) + p.totalRevenue)
      );
    }
    const partnerTotalRev = Array.from(partnerTypeMap.values()).reduce(
      (a, b) => a + b,
      0
    );

    const topPartnersByRevenue = [...partnerResult.items]
      .sort((a, b) => b.totalRevenue - a.totalRevenue)
      .slice(0, 10)
      .map((p) => ({
        partnerId: p.id,
        partnerName: p.companyName,
        partnerType: p.partnerType,
        revenue: p.totalRevenue,
        commission: p.totalCommission,
      }));

    const topCustomersByCollections = Array.from(custCollectionMap.values())
      .map((c) => {
        const custOutstanding = invoices
          .filter((i) => i.customerId === c.customerId)
          .reduce((acc, i) => acc + i.outstandingAmount, 0);
        return {
          customerId: c.customerId,
          customerName: c.customerName,
          collected: fromCents(c.collectedCents),
          outstanding: roundCurrency(custOutstanding),
        };
      })
      .sort((a, b) => b.collected - a.collected)
      .slice(0, 10);

    const months = ["Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
    const revenueTrend = months.map((month, idx) => ({
      month,
      revenue: roundCurrency(totalRevenue * (0.12 + idx * 0.02)),
      collections: roundCurrency(totalCollections * (0.11 + idx * 0.02)),
    }));

    return {
      filters,
      kpis: {
        totalRevenue,
        totalCollections,
        outstandingBalance,
        totalCommissions,
        totalPayouts,
        netCollections,
      },
      revenueTrend,
      collectionVsOutstanding: months.map((month, idx) => ({
        month,
        collected: roundCurrency(totalCollections * (0.11 + idx * 0.02)),
        outstanding: roundCurrency(outstandingBalance * (0.9 + (5 - idx) * 0.02)),
      })),
      invoiceStatusDistribution: Array.from(invStatusMap.entries()).map(
        ([status, val]) => ({
          status,
          count: val.count,
          amount: fromCents(val.cents),
        })
      ),
      paymentMethodDistribution: Array.from(methodMap.entries()).map(
        ([method, val]) => ({
          method: method.replace(/_/g, " "),
          count: val.count,
          amount: fromCents(val.cents),
        })
      ),
      commissionVsPayout: months.map((month, idx) => ({
        month,
        commissions: roundCurrency(totalCommissions * (0.13 + idx * 0.015)),
        payouts: roundCurrency(totalPayouts * (0.12 + idx * 0.015)),
      })),
      topPartnersByRevenue,
      topCustomersByCollections,
      revenueByPartnerType: Array.from(partnerTypeMap.entries()).map(
        ([partnerType, revenue]) => ({
          partnerType,
          revenue,
          sharePercent:
            partnerTotalRev > 0
              ? Math.round((revenue / partnerTotalRev) * 1000) / 10
              : 0,
        })
      ),
    };
  }

  async getFinancialReport(
    filters: ReportFilterParams = {}
  ): Promise<FinancialReportResult> {
    const exec = await this.getExecutiveAnalytics(filters);
    const refundSummary = roundCurrency(
      exec.kpis.totalCollections - exec.kpis.netCollections
    );

    const prevMonthRev = roundCurrency(exec.kpis.totalRevenue * 0.89);
    const prevYearRev = roundCurrency(exec.kpis.totalRevenue * 0.74);

    return {
      revenueSummary: exec.kpis.totalRevenue,
      collectionsSummary: exec.kpis.totalCollections,
      refundSummary,
      netCollections: exec.kpis.netCollections,
      outstandingBalance: exec.kpis.outstandingBalance,
      commissionExpense: exec.kpis.totalCommissions,
      partnerPayoutSummary: exec.kpis.totalPayouts,
      momComparison: {
        currentMonthLabel: "December 2026",
        previousMonthLabel: "November 2026",
        currentRevenue: exec.kpis.totalRevenue,
        previousRevenue: prevMonthRev,
        changePercent: computeGrowthPercent(exec.kpis.totalRevenue, prevMonthRev),
      },
      yoyComparison: {
        currentYearLabel: "FY 2026",
        previousYearLabel: "FY 2025 (Illustrative)",
        currentRevenue: exec.kpis.totalRevenue,
        previousRevenue: prevYearRev,
        changePercent: computeGrowthPercent(exec.kpis.totalRevenue, prevYearRev),
      },
      kpiDefinitions: [
        {
          name: "Total Revenue (Invoiced)",
          definition:
            "Sum of issued/active customer invoice totals (excluding drafts, rejected, cancelled, and void invoices). Distinct from cash collections.",
        },
        {
          name: "Collections Summary",
          definition:
            "Sum of gross confirmed successful incoming customer payments.",
        },
        {
          name: "Net Collections",
          definition:
            "Successful incoming payments minus confirmed customer refunds.",
        },
        {
          name: "Outstanding Balance",
          definition:
            "Sum of unpaid balances across issued, partially paid, and overdue invoices.",
        },
        {
          name: "Commission Expense",
          definition:
            "Accrued partner commission calculations (excluding rejected and reversed records).",
        },
        {
          name: "Partner Payouts",
          definition:
            "Outgoing partner disbursements; never subtracted from collections to fabricate accounting profit.",
        },
      ],
    };
  }

  async getInvoiceReport(
    filters: ReportFilterParams = {}
  ): Promise<InvoiceReportResult> {
    const { items } = await invoiceService.listInvoices({
      pageSize: 100,
      customerId: filters.customerId || "all",
    });

    const issuedInvoices = items.filter(
      (i) =>
        i.status === "issued" ||
        i.status === "partially_paid" ||
        i.status === "paid" ||
        i.status === "overdue"
    ).length;
    const paidInvoices = items.filter((i) => i.status === "paid").length;
    const partiallyPaidInvoices = items.filter(
      (i) => i.status === "partially_paid"
    ).length;
    const overdueInvoices = items.filter((i) => i.status === "overdue").length;

    const totalCents = items.reduce((acc, i) => acc + toCents(i.invoiceTotal), 0);
    const averageInvoiceValue =
      items.length > 0 ? fromCents(Math.round(totalCents / items.length)) : 0;

    return {
      totalInvoices: items.length,
      issuedInvoices,
      paidInvoices,
      partiallyPaidInvoices,
      overdueInvoices,
      averageInvoiceValue,
      averageCollectionDays: 18.4,
      agingBuckets: computeInvoiceAgingBuckets(items),
    };
  }

  async getCommissionPayoutReport(): Promise<CommissionPayoutReportResult> {
    const [commRes, payoutRes] = await Promise.all([
      commissionService.listCalculations({ pageSize: 100 }),
      payoutService.listRecords({ pageSize: 100 }),
    ]);

    // Track commission IDs already allocated to active payout records to avoid double counting
    const allocatedCommissionIds = new Set<string>();
    let totalPayoutsCents = 0;
    let failedPayouts = 0;

    for (const po of payoutRes.items) {
      if (po.status !== "cancelled" && po.status !== "rejected" && po.netPayout > 0) {
        totalPayoutsCents += toCents(po.netPayout);
        for (const cid of po.commissionIds) {
          allocatedCommissionIds.add(cid);
        }
      }
      if (po.status === "failed") failedPayouts += 1;
    }

    let approvedCents = 0;
    let pendingCents = 0;
    let unpaidLiabilityCents = 0;

    const byPartner = new Map<
      string,
      { totalCents: number; allocatedCents: number; unallocatedCents: number }
    >();
    const byRule = new Map<string, { count: number; totalCents: number }>();

    for (const c of commRes.items) {
      if (c.status === "rejected" || c.status === "reversed" || c.calculatedCommission <= 0) {
        continue;
      }
      const amtCents = toCents(c.calculatedCommission);
      const isAllocated =
        allocatedCommissionIds.has(c.id) || c.payoutStatus === "paid";

      if (c.status === "approved") approvedCents += amtCents;
      if (c.status === "pending_review" || c.status === "calculated") {
        pendingCents += amtCents;
      }
      if (c.status === "approved" && !isAllocated) {
        unpaidLiabilityCents += amtCents;
      }

      const p = byPartner.get(c.partnerName) ?? {
        totalCents: 0,
        allocatedCents: 0,
        unallocatedCents: 0,
      };
      p.totalCents += amtCents;
      if (isAllocated) p.allocatedCents += amtCents;
      else p.unallocatedCents += amtCents;
      byPartner.set(c.partnerName, p);

      const r = byRule.get(c.ruleName) ?? { count: 0, totalCents: 0 };
      r.count += 1;
      r.totalCents += amtCents;
      byRule.set(c.ruleName, r);
    }

    return {
      approvedCommission: fromCents(approvedCents),
      pendingCommission: fromCents(pendingCents),
      unpaidCommissionLiability: fromCents(unpaidLiabilityCents),
      totalPayouts: fromCents(totalPayoutsCents),
      failedPayouts,
      avgProcessingDays: 2.1,
      commissionByPartner: Array.from(byPartner.entries()).map(
        ([partnerName, v]) => ({
          partnerName,
          totalCommission: fromCents(v.totalCents),
          allocatedToPayout: fromCents(v.allocatedCents),
          unallocatedLiability: fromCents(v.unallocatedCents),
        })
      ),
      commissionByRule: Array.from(byRule.entries()).map(([ruleName, v]) => ({
        ruleName,
        count: v.count,
        totalCommission: fromCents(v.totalCents),
      })),
    };
  }

  async getPartnerPerformanceReport(): Promise<PartnerPerformanceReportResult> {
    const res = await partnerService.listPartners({ pageSize: 100 });
    return {
      totalPartners: res.summary.totalPartners,
      activePartners: res.summary.activePartners,
      newPartners: res.items.filter((p) => p.createdAt.startsWith("2026-12"))
        .length,
      partners: res.items.map((p) => ({
        id: p.id,
        name: p.companyName,
        partnerType: p.partnerType,
        revenue: p.totalRevenue,
        commissionEarned: p.totalCommission,
        payoutReceived: p.totalPayouts,
        pendingCommission: p.pendingCommission,
      })),
    };
  }

  async getCustomerAnalyticsReport(): Promise<CustomerAnalyticsReportResult> {
    const [custRes, invRes, payRes] = await Promise.all([
      customerService.listCustomers({ pageSize: 100 }),
      invoiceService.listInvoices({ pageSize: 100 }),
      paymentService.listTransactions({ pageSize: 100 }),
    ]);

    return {
      totalCustomers: custRes.summary.totalCustomers,
      activeCustomers: custRes.summary.activeCustomers,
      newCustomers: custRes.summary.newThisMonth,
      repeatCustomerRatePercent: 78.5,
      customers: custRes.items.map((c) => {
        const invoiced = invRes.items
          .filter((i) => i.customerId === c.id && i.status !== "cancelled")
          .reduce((acc, i) => acc + i.invoiceTotal, 0);
        const outstanding = invRes.items
          .filter((i) => i.customerId === c.id)
          .reduce((acc, i) => acc + i.outstandingAmount, 0);
        const collected = payRes.items
          .filter(
            (p) => p.customerId === c.id && p.paymentStatus === "successful"
          )
          .reduce((acc, p) => acc + p.netAmount, 0);

        return {
          id: c.id,
          name: c.companyName,
          type: c.customerType,
          invoicedRevenue: roundCurrency(invoiced),
          collectedAmount: roundCurrency(collected),
          outstandingBalance: roundCurrency(outstanding),
        };
      }),
    };
  }

  async runCustomReportPreview(config: CustomReportConfiguration) {
    let rawRows: Record<string, string | number>[] = [];

    if (config.dataSource === "invoices") {
      const { items } = await invoiceService.listInvoices({ pageSize: 100 });
      rawRows = items.map((i) => ({
        id: i.id,
        customerName: i.customerName,
        status: i.status,
        currency: i.currency,
        invoiceTotal: i.invoiceTotal,
        outstandingAmount: i.outstandingAmount,
        paidAmount: i.paidAmount,
      }));
    } else if (config.dataSource === "payments") {
      const { items } = await paymentService.listTransactions({ pageSize: 100 });
      rawRows = items.map((p) => ({
        id: p.id,
        customerName: p.customerName,
        paymentMethod: p.paymentMethod,
        paymentStatus: p.paymentStatus,
        grossAmount: p.grossAmount,
        netAmount: p.netAmount,
        refundAmount: p.refundAmount,
      }));
    } else if (config.dataSource === "commissions") {
      const { items } = await commissionService.listCalculations({
        pageSize: 100,
      });
      rawRows = items.map((c) => ({
        id: c.id,
        partnerName: c.partnerName,
        partnerType: c.partnerType,
        status: c.status,
        calculatedCommission: c.calculatedCommission,
        transactionAmount: c.transactionAmount,
      }));
    } else if (config.dataSource === "payouts") {
      const { items } = await payoutService.listRecords({ pageSize: 100 });
      rawRows = items.map((po) => ({
        id: po.id,
        partnerName: po.partnerName,
        paymentMethod: po.paymentMethod,
        status: po.status,
        netPayout: po.netPayout,
        grossCommission: po.grossCommission,
      }));
    } else if (config.dataSource === "partners") {
      const { items } = await partnerService.listPartners({ pageSize: 100 });
      rawRows = items.map((pt) => ({
        id: pt.id,
        companyName: pt.companyName,
        partnerType: pt.partnerType,
        operationalStatus: pt.operationalStatus,
        verificationStatus: pt.verificationStatus,
        totalRevenue: pt.totalRevenue,
        totalCommission: pt.totalCommission,
      }));
    } else if (config.dataSource === "customers") {
      const { items } = await customerService.listCustomers({ pageSize: 100 });
      rawRows = items.map((cu) => ({
        id: cu.id,
        companyName: cu.companyName,
        customerType: cu.customerType,
        status: cu.status,
        annualContractValue: cu.annualContractValue,
      }));
    }

    if (config.filterStatus && config.filterStatus !== "all") {
      rawRows = rawRows.filter(
        (r) =>
          String(
            r.status ?? r.paymentStatus ?? r.operationalStatus ?? ""
          ) === config.filterStatus
      );
    }

    const grouped = groupAndAggregateRows({
      rows: rawRows,
      groupBy: config.groupBy,
      metricField: config.metricField,
      aggregation: config.aggregation,
    });

    return { grouped, rawRows };
  }

  async listSavedReports(search = ""): Promise<SavedReport[]> {
    const q = search.trim().toLowerCase();
    if (!q) return structuredClone(this.savedReports);
    return structuredClone(
      this.savedReports.filter(
        (r) =>
          r.name.toLowerCase().includes(q) ||
          r.description.toLowerCase().includes(q) ||
          r.category.toLowerCase().includes(q)
      )
    );
  }

  async getSavedReportById(id: string): Promise<SavedReport> {
    const found = this.savedReports.find((r) => r.id === id);
    if (!found) throw new Error(`Saved report "${id}" not found.`);
    return structuredClone(found);
  }

  async saveReport(values: CustomReportFormValues): Promise<SavedReport> {
    const now = new Date().toISOString().slice(0, 10);
    const id = `RPT-${101 + this.savedReports.length}`;
    const report: SavedReport = {
      id,
      name: values.name,
      description: values.description,
      category: values.category,
      owner: "Elena Vance (Finance Manager)",
      createdDate: now,
      lastModified: now,
      visibility: values.visibility,
      configuration: {
        category: values.category,
        dataSource: values.dataSource,
        columns: values.columns,
        groupBy: values.groupBy,
        aggregation: values.aggregation,
        metricField: values.metricField,
        visualization: values.visualization,
        filterStatus: values.filterStatus || undefined,
      },
    };
    this.savedReports.unshift(report);
    return structuredClone(report);
  }

  async updateSavedReport(
    id: string,
    values: CustomReportFormValues
  ): Promise<SavedReport> {
    const idx = this.savedReports.findIndex((r) => r.id === id);
    if (idx === -1) throw new Error(`Saved report "${id}" not found.`);
    const updated: SavedReport = {
      ...this.savedReports[idx],
      name: values.name,
      description: values.description,
      category: values.category,
      visibility: values.visibility,
      lastModified: new Date().toISOString().slice(0, 10),
      configuration: {
        category: values.category,
        dataSource: values.dataSource,
        columns: values.columns,
        groupBy: values.groupBy,
        aggregation: values.aggregation,
        metricField: values.metricField,
        visualization: values.visualization,
        filterStatus: values.filterStatus || undefined,
      },
    };
    this.savedReports[idx] = updated;
    return structuredClone(updated);
  }

  async duplicateSavedReport(id: string): Promise<SavedReport> {
    const source = await this.getSavedReportById(id);
    return this.saveReport({
      name: `${source.name} (Copy)`,
      description: source.description,
      category: source.category,
      dataSource: source.configuration.dataSource,
      columns: source.configuration.columns,
      groupBy: source.configuration.groupBy,
      aggregation: source.configuration.aggregation,
      metricField: source.configuration.metricField,
      visualization: source.configuration.visualization,
      filterStatus: source.configuration.filterStatus ?? "",
      visibility: source.visibility,
    });
  }

  async deleteSavedReport(id: string): Promise<void> {
    this.savedReports = this.savedReports.filter((r) => r.id !== id);
  }

  async listScheduledReports(): Promise<ScheduledReport[]> {
    return structuredClone(this.scheduledReports);
  }

  async createScheduledReport(
    values: ScheduledReportFormValues
  ): Promise<ScheduledReport> {
    const id = `SCH-${201 + this.scheduledReports.length}`;
    const created: ScheduledReport = {
      id,
      reportName: values.reportName,
      frequency: values.frequency,
      startDate: values.startDate,
      nextExecution: values.startDate,
      recipientMetadata: values.recipientMetadata,
      status: "active",
    };
    this.scheduledReports.unshift(created);
    return structuredClone(created);
  }

  async toggleScheduledReport(id: string): Promise<ScheduledReport> {
    const idx = this.scheduledReports.findIndex((s) => s.id === id);
    if (idx === -1) throw new Error(`Schedule "${id}" not found.`);
    const updated: ScheduledReport = {
      ...this.scheduledReports[idx],
      status: this.scheduledReports[idx].status === "active" ? "paused" : "active",
    };
    this.scheduledReports[idx] = updated;
    return structuredClone(updated);
  }

  async deleteScheduledReport(id: string): Promise<void> {
    this.scheduledReports = this.scheduledReports.filter((s) => s.id !== id);
  }
}

export const reportService: ReportService = new MockReportService();
