import { createHash } from "node:crypto";
import PDFDocument from "pdfkit";
import type { OrganizationContext } from "../../common/types/express.js";
import { prismaPermissionResolver } from "../../middleware/authorize.js";
import {
  getCollectionsReport,
  getCommissionFinancialReport,
  getInvoiceFinancialReport,
  getPaymentFinancialReport,
  getPayoutFinancialReport,
} from "./financial-reports.service.js";
import {
  getPartnerOperationsAnalytics,
  getPartnerPerformanceAnalytics,
} from "./partner-analytics.service.js";
import { getDashboardSummary } from "./reports.service.js";
import type {
  CreateReportExportInput,
  ExportableReportType,
} from "./report-export.schemas.js";

const MAX_EXPORT_ROWS = 100; // Matches current reporting endpoint pagination cap

export class ReportExportError extends Error {
  public readonly statusCode: number;

  constructor(message: string, statusCode = 400) {
    super(message);
    this.name = "ReportExportError";
    this.statusCode = statusCode;
  }
}

const REQUIRED_DOMAIN_PERMISSIONS: Record<ExportableReportType, readonly string[]> = {
  DASHBOARD: [],
  INVOICE_FINANCIAL: ["invoices.read"],
  PAYMENT_FINANCIAL: ["payments.read"],
  COLLECTIONS: ["payments.read"],
  COMMISSION_FINANCIAL: ["commissions.read"],
  PAYOUT_FINANCIAL: ["payouts.read"],
  PARTNER_PERFORMANCE: ["partners.read", "commissions.read", "payouts.read"],
  PARTNER_OPERATIONS: ["partners.read"],
};

/**
 * Neutralizes spreadsheet formula injection (CWE-1236) and applies RFC 4180 escaping.
 */
export function escapeCsvCell(raw: unknown): string {
  let str = raw === null || raw === undefined ? "" : String(raw);
  if (/^[=+\-@\t\r]/.test(str)) {
    str = `'${str}`;
  }
  if (/[",\r\n]/.test(str)) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

export function serializeCsv(
  headers: string[],
  rows: Array<Array<unknown>>,
): Buffer {
  const lines: string[] = [headers.map(escapeCsvCell).join(",")];
  for (const row of rows) {
    lines.push(row.map(escapeCsvCell).join(","));
  }
  return Buffer.from(`${lines.join("\r\n")}\r\n`, "utf8");
}

export async function renderReportPdf(params: {
  title: string;
  periodLabel: string;
  generatedAt: string;
  headers: string[];
  rows: Array<Array<unknown>>;
}): Promise<Buffer> {
  return new Promise<Buffer>((resolve, reject) => {
    const doc = new PDFDocument({
      size: "A4",
      margin: 40,
      bufferPages: true,
    });
    const chunks: Buffer[] = [];
    doc.on("data", (chunk: Buffer) => chunks.push(chunk));
    doc.on("end", () => resolve(Buffer.concat(chunks)));
    doc.on("error", reject);

    doc.fontSize(16).text(params.title, { align: "left" });
    doc.moveDown(0.3);
    doc
      .fontSize(9)
      .fillColor("#555555")
      .text(`Period: ${params.periodLabel}  |  Generated (UTC): ${params.generatedAt}`);
    doc.moveDown(0.8);
    doc.fillColor("#000000");

    // Header row
    doc.font("Helvetica-Bold").fontSize(8);
    doc.text(params.headers.join(" | "));
    doc.moveDown(0.3);
    doc.font("Helvetica").fontSize(8);

    if (params.rows.length === 0) {
      doc.text("No records found for the selected reporting period.");
    } else {
      for (const row of params.rows) {
        const line = row
          .map((cell) => (cell === null || cell === undefined ? "" : String(cell)))
          .join(" | ");
        doc.text(line);
      }
    }

    const range = doc.bufferedPageRange();
    for (let i = range.start; i < range.start + range.count; i++) {
      doc.switchToPage(i);
      doc
        .fontSize(8)
        .fillColor("#666666")
        .text(`Page ${i + 1} of ${range.count}`, 40, doc.page.height - 30, {
          align: "center",
          width: doc.page.width - 80,
        });
    }

    doc.end();
  });
}

async function buildExportDataset(
  ctx: OrganizationContext,
  input: CreateReportExportInput,
): Promise<{
  title: string;
  periodLabel: string;
  headers: string[];
  rows: Array<Array<unknown>>;
}> {
  const f = input.filters;
  const startDate = f.startDate;
  const endDate = f.endDate;

  switch (input.reportType) {
    case "DASHBOARD": {
      const data = await getDashboardSummary(ctx, {
        from: startDate,
        to: endDate,
        currency: f.currency,
        timezone: f.timezone,
      });
      const rows = (data.financial?.byCurrency ?? []).map((r) => [
        r.currency,
        r.totalInvoiceValue ?? "0.0000",
        r.outstandingInvoiceBalance ?? "0.0000",
        r.overdueInvoiceBalance ?? "0.0000",
        r.confirmedCollections ?? "0.0000",
      ]);
      return {
        title: "Dashboard KPI Summary",
        periodLabel: `${data.period.from} to ${data.period.to}`,
        headers: [
          "Currency",
          "Total Invoice Value",
          "Outstanding Balance",
          "Overdue Balance",
          "Confirmed Collections",
        ],
        rows,
      };
    }

    case "INVOICE_FINANCIAL": {
      const data = await getInvoiceFinancialReport(ctx, {
        startDate,
        endDate,
        currency: f.currency,
        page: 1,
        limit: MAX_EXPORT_ROWS,
        sortBy: "issueDate",
        sortOrder: "desc",
      });
      return {
        title: "Invoice Financial Report",
        periodLabel: `${data.period.startDate} to ${data.period.endDate}`,
        headers: [
          "Invoice Number",
          "Customer",
          "Status",
          "Currency",
          "Total Amount",
          "Paid Amount",
          "Outstanding Amount",
        ],
        rows: data.items.map((i) => [
          i.invoiceNumber ?? i.invoiceReference,
          i.customer.displayName,
          i.status,
          i.currency,
          i.totalAmount,
          i.paidAmount,
          i.outstandingAmount,
        ]),
      };
    }

    case "PAYMENT_FINANCIAL": {
      const data = await getPaymentFinancialReport(ctx, {
        startDate,
        endDate,
        currency: f.currency,
        page: 1,
        limit: MAX_EXPORT_ROWS,
        sortBy: "paymentDate",
        sortOrder: "desc",
      });
      return {
        title: "Payment Financial Report",
        periodLabel: `${data.period.startDate} to ${data.period.endDate}`,
        headers: [
          "Payment Number",
          "Customer",
          "Status",
          "Method",
          "Currency",
          "Amount",
          "Refunded Amount",
        ],
        rows: data.items.map((p) => [
          p.paymentNumber ?? p.paymentReference,
          p.customer.displayName,
          p.status,
          p.paymentMethod,
          p.currency,
          p.amount,
          p.refundedAmount,
        ]),
      };
    }

    case "COLLECTIONS": {
      const data = await getCollectionsReport(ctx, {
        preset: f.preset,
        startDate,
        endDate,
        currency: f.currency,
        groupBy: "currency",
      });
      return {
        title: "Collections Report",
        periodLabel: `${data.period.startDate} to ${data.period.endDate}`,
        headers: [
          "Currency",
          "Transactions",
          "Gross Collections",
          "Successful Refunds",
          "Reversal Adjustments",
          "Net Collections",
        ],
        rows: data.byCurrency.map((c) => [
          c.currency,
          c.transactionCount,
          c.grossConfirmedCollections,
          c.successfulRefunds,
          c.reversalAdjustments,
          c.netCollections,
        ]),
      };
    }

    case "COMMISSION_FINANCIAL": {
      const data = await getCommissionFinancialReport(ctx, {
        startDate,
        endDate,
        currency: f.currency,
        page: 1,
        limit: MAX_EXPORT_ROWS,
        sortBy: "earnedAt",
        sortOrder: "desc",
      });
      return {
        title: "Commission Financial Report",
        periodLabel: `${data.period.startDate} to ${data.period.endDate}`,
        headers: [
          "Reference",
          "Partner",
          "Status",
          "Currency",
          "Commission Amount",
          "Paid Amount",
        ],
        rows: data.items.map((c) => [
          c.commissionReference,
          c.partner.displayName,
          c.status,
          c.currency,
          c.commissionAmount,
          c.paidAmount,
        ]),
      };
    }

    case "PAYOUT_FINANCIAL": {
      const data = await getPayoutFinancialReport(ctx, {
        startDate,
        endDate,
        currency: f.currency,
        page: 1,
        limit: MAX_EXPORT_ROWS,
        sortBy: "createdAt",
        sortOrder: "desc",
      });
      return {
        title: "Payout Financial Report",
        periodLabel: `${data.period.startDate} to ${data.period.endDate}`,
        headers: [
          "Payout Reference",
          "Partner",
          "Status",
          "Currency",
          "Gross Amount",
          "Adjustment",
          "Net Amount",
        ],
        rows: data.items.map((p) => [
          p.payoutReference,
          p.partner.displayName,
          p.status,
          p.currency,
          p.grossAmount,
          p.adjustmentAmount,
          p.netAmount,
        ]),
      };
    }

    case "PARTNER_PERFORMANCE": {
      const data = await getPartnerPerformanceAnalytics(ctx, {
        startDate,
        endDate,
        currency: f.currency,
        sortBy: "commissionEarned",
        sortOrder: "desc",
        page: 1,
        limit: MAX_EXPORT_ROWS,
      });
      const rows: Array<Array<unknown>> = [];
      for (const item of data.items) {
        if (item.metricsByCurrency.length === 0) {
          rows.push([item.partnerCode, item.displayName, item.status, "", "0.0000", "0.0000", "0.0000"]);
        } else {
          for (const m of item.metricsByCurrency) {
            rows.push([
              item.partnerCode,
              item.displayName,
              item.status,
              m.currency,
              m.commissionEarned,
              m.commissionPaid,
              m.successfulPayoutAmount,
            ]);
          }
        }
      }
      return {
        title: "Partner Performance Report",
        periodLabel: `${data.period.startDate} to ${data.period.endDate}`,
        headers: [
          "Partner Code",
          "Partner Name",
          "Status",
          "Currency",
          "Commission Earned",
          "Commission Paid",
          "Successful Payouts",
        ],
        rows,
      };
    }

    case "PARTNER_OPERATIONS": {
      const data = await getPartnerOperationsAnalytics(ctx, {
        startDate,
        endDate,
        currency: f.currency,
      });
      return {
        title: "Partner Operations Report",
        periodLabel: `${data.period.startDate} to ${data.period.endDate}`,
        headers: ["Metric", "Value"],
        rows: [
          ["Partners Onboarded", data.onboarding.partnersOnboarded],
          ["Pending Approval Partners", data.onboarding.pendingApprovalCount],
          ["Rejected Verifications", data.onboarding.rejectedVerificationCount],
          ["Commissions Awaiting Approval", data.commissions.awaitingApprovalCount],
          ["Commissions Awaiting Payout", data.commissions.approvedAwaitingPayoutCount],
          ["Payouts Awaiting Processing", data.payouts.awaitingProcessingCount],
          ["Completed Payouts", data.payouts.completedCount],
          ["Failed Payouts", data.payouts.failedCount],
        ],
      };
    }
  }
}

export async function generateReportExport(
  ctx: OrganizationContext,
  input: CreateReportExportInput,
): Promise<{
  buffer: Buffer;
  contentType: string;
  filename: string;
  checksum: string;
}> {
  const required = REQUIRED_DOMAIN_PERMISSIONS[input.reportType];
  if (required.length > 0) {
    const granted =
      (await prismaPermissionResolver(
        ctx.userId,
        ctx.organizationId,
        ctx.membershipId,
      )) ?? new Set<string>();
    const missing = required.filter((k) => !granted.has(k));
    if (missing.length > 0) {
      throw new ReportExportError(
        `Missing required domain permission(s) for ${input.reportType} export: ${missing.join(", ")}`,
        403,
      );
    }
  }

  const dataset = await buildExportDataset(ctx, input);
  const generatedAt = new Date().toISOString();
  const safeBase = input.reportType.toLowerCase().replace(/[^a-z0-9_]/g, "_");
  const stamp = generatedAt.slice(0, 10);

  let buffer: Buffer;
  let contentType: string;
  let filename: string;

  if (input.format === "CSV") {
    buffer = serializeCsv(dataset.headers, dataset.rows);
    contentType = "text/csv; charset=utf-8";
    filename = `${safeBase}_${stamp}.csv`;
  } else {
    buffer = await renderReportPdf({
      title: dataset.title,
      periodLabel: dataset.periodLabel,
      generatedAt,
      headers: dataset.headers,
      rows: dataset.rows,
    });
    contentType = "application/pdf";
    filename = `${safeBase}_${stamp}.pdf`;
  }

  const checksum = createHash("sha256").update(buffer).digest("hex");
  return { buffer, contentType, filename, checksum };
}
