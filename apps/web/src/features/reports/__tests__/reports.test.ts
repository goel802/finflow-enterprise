import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { customReportConfigSchema } from "../schemas/report.schema";
import { MockReportService } from "../services/report.service";
import {
  buildCsvReportContent,
  computeGrowthPercent,
  computeInvoiceAgingBuckets,
  groupAndAggregateRows,
} from "../utils/report.utils";

describe("Report calculation, aging, grouping, and CSV utilities", () => {
  it("computes MoM growth percentage safely", () => {
    assert.equal(computeGrowthPercent(120, 100), 20);
    assert.equal(computeGrowthPercent(100, 0), 0);
  });

  it("assigns invoice aging buckets and excludes paid invoices", () => {
    const buckets = computeInvoiceAgingBuckets(
      [
        {
          id: "1",
          draftNumber: "DRF-1",
          customerId: "C1",
          customerName: "A",
          customerEmail: "a@a.com",
          contactPerson: "A",
          billingAddress: "Addr",
          invoiceDate: "2026-12-01",
          dueDate: "2026-12-25",
          paymentTerms: "Net 30",
          currency: "USD",
          lineItems: [],
          subtotal: 100,
          discountTotal: 0,
          taxTotal: 0,
          invoiceTotal: 100,
          paidAmount: 0,
          outstandingAmount: 100,
          status: "issued",
          createdBy: "Op",
          createdAt: "2026-12-01",
          updatedAt: "2026-12-01",
        },
        {
          id: "2",
          draftNumber: "DRF-2",
          customerId: "C1",
          customerName: "A",
          customerEmail: "a@a.com",
          contactPerson: "A",
          billingAddress: "Addr",
          invoiceDate: "2026-11-01",
          dueDate: "2026-12-01",
          paymentTerms: "Net 30",
          currency: "USD",
          lineItems: [],
          subtotal: 250,
          discountTotal: 0,
          taxTotal: 0,
          invoiceTotal: 250,
          paidAmount: 0,
          outstandingAmount: 250,
          status: "overdue",
          createdBy: "Op",
          createdAt: "2026-11-01",
          updatedAt: "2026-11-01",
        },
        {
          id: "3",
          draftNumber: "DRF-3",
          customerId: "C1",
          customerName: "A",
          customerEmail: "a@a.com",
          contactPerson: "A",
          billingAddress: "Addr",
          invoiceDate: "2026-10-01",
          dueDate: "2026-10-15",
          paymentTerms: "Net 30",
          currency: "USD",
          lineItems: [],
          subtotal: 999,
          discountTotal: 0,
          taxTotal: 0,
          invoiceTotal: 999,
          paidAmount: 999,
          outstandingAmount: 0,
          status: "paid",
          createdBy: "Op",
          createdAt: "2026-10-01",
          updatedAt: "2026-10-01",
        },
      ],
      "2026-12-18"
    );

    const current = buckets.find((b) => b.bucket === "Current");
    const bucket1to30 = buckets.find((b) => b.bucket === "1-30 days");
    const bucket61to90 = buckets.find((b) => b.bucket === "61-90 days");

    assert.equal(current?.amount, 100);
    assert.equal(bucket1to30?.amount, 250);
    assert.equal(bucket61to90?.amount, 0); // Paid invoice excluded
  });

  it("groups and aggregates rows accurately", () => {
    const grouped = groupAndAggregateRows({
      rows: [
        { status: "paid", total: 100.1 },
        { status: "paid", total: 200.2 },
        { status: "issued", total: 50 },
      ],
      groupBy: "status",
      metricField: "total",
      aggregation: "sum",
    });

    const paid = grouped.find((g) => g.groupKey === "paid");
    assert.equal(paid?.count, 2);
    assert.equal(paid?.aggregatedValue, 300.3);
  });

  it("escapes CSV cells and includes report title and date", () => {
    const csv = buildCsvReportContent({
      title: "Executive Summary",
      generatedDate: "2026-12-18",
      headers: ["Partner", "Amount"],
      rows: [['Vanguard, "Advisory"', 1500]],
    });
    assert.ok(csv.includes("Report: Executive Summary"));
    assert.ok(csv.includes('"Vanguard, ""Advisory"""'));
  });
});

describe("MockReportService aggregation, schema, and saved reports", () => {
  it("validates custom report config schema", () => {
    assert.equal(
      customReportConfigSchema.safeParse({
        name: "My Report",
        description: "Test report description",
        category: "invoices",
        dataSource: "invoices",
        columns: ["id", "invoiceTotal"],
        groupBy: "status",
        aggregation: "sum",
        metricField: "invoiceTotal",
        visualization: "bar",
        visibility: "organization",
      }).success,
      true
    );
  });

  it("keeps revenue separate from net collections and avoids double-counting commissions", async () => {
    const service = new MockReportService();
    const fin = await service.getFinancialReport({ dateRange: "30d" });
    assert.equal(
      fin.netCollections,
      Math.round((fin.collectionsSummary - fin.refundSummary) * 100) / 100
    );

    const comm = await service.getCommissionPayoutReport();
    assert.ok(comm.approvedCommission >= comm.unpaidCommissionLiability);
  });

  it("saves, duplicates, and deletes saved reports", async () => {
    const service = new MockReportService();
    const saved = await service.saveReport({
      name: "Test Saved Report",
      description: "Saved report test",
      category: "payments",
      dataSource: "payments",
      columns: ["id", "netAmount"],
      groupBy: "paymentMethod",
      aggregation: "sum",
      metricField: "netAmount",
      visualization: "donut",
      filterStatus: "",
      visibility: "private",
    });

    const dup = await service.duplicateSavedReport(saved.id);
    assert.equal(dup.name, "Test Saved Report (Copy)");

    await service.deleteSavedReport(saved.id);
    const list = await service.listSavedReports("Test Saved Report");
    assert.equal(list.some((r) => r.id === saved.id), false);
  });
});
