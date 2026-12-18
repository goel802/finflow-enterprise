import type { Invoice } from "@/features/invoices/types/invoice.types";
import type {
  AgingBucketSummary,
  ReportAggregation,
  ReportDataSource,
  ReportPreviewRow,
  ReportVisualizationType,
} from "../types/report.types";

export function toCents(amount: number): number {
  if (!Number.isFinite(amount)) return 0;
  return Math.round(amount * 100);
}

export function fromCents(cents: number): number {
  return Math.round(cents) / 100;
}

export function roundCurrency(amount: number): number {
  return fromCents(toCents(amount));
}

export function computeGrowthPercent(current: number, previous: number): number {
  if (previous <= 0) return 0;
  return Math.round(((current - previous) / previous) * 1000) / 10;
}

/**
 * Computes invoice aging buckets using outstanding balance and due date.
 * Fully paid, draft, cancelled, rejected, or void invoices are excluded.
 */
export function computeInvoiceAgingBuckets(
  invoices: Invoice[],
  referenceDateIso = "2026-12-18"
): AgingBucketSummary[] {
  const buckets: Record<AgingBucketSummary["bucket"], { count: number; cents: number }> = {
    Current: { count: 0, cents: 0 },
    "1-30 days": { count: 0, cents: 0 },
    "31-60 days": { count: 0, cents: 0 },
    "61-90 days": { count: 0, cents: 0 },
    "90+ days": { count: 0, cents: 0 },
  };

  const refMs = new Date(`${referenceDateIso}T00:00:00Z`).getTime();

  for (const inv of invoices) {
    if (
      inv.status === "paid" ||
      inv.status === "draft" ||
      inv.status === "cancelled" ||
      inv.status === "void" ||
      inv.status === "rejected" ||
      inv.outstandingAmount <= 0
    ) {
      continue;
    }

    const dueMs = new Date(`${inv.dueDate}T00:00:00Z`).getTime();
    const diffDays = Math.floor((refMs - dueMs) / (1000 * 60 * 60 * 24));
    const cents = toCents(inv.outstandingAmount);

    if (diffDays <= 0) {
      buckets.Current.count += 1;
      buckets.Current.cents += cents;
    } else if (diffDays <= 30) {
      buckets["1-30 days"].count += 1;
      buckets["1-30 days"].cents += cents;
    } else if (diffDays <= 60) {
      buckets["31-60 days"].count += 1;
      buckets["31-60 days"].cents += cents;
    } else if (diffDays <= 90) {
      buckets["61-90 days"].count += 1;
      buckets["61-90 days"].cents += cents;
    } else {
      buckets["90+ days"].count += 1;
      buckets["90+ days"].cents += cents;
    }
  }

  return (Object.keys(buckets) as AgingBucketSummary["bucket"][]).map(
    (bucket) => ({
      bucket,
      count: buckets[bucket].count,
      amount: fromCents(buckets[bucket].cents),
    })
  );
}

/**
 * Groups and aggregates sanitized report rows safely without arbitrary SQL.
 */
export function groupAndAggregateRows(input: {
  rows: Record<string, string | number>[];
  groupBy: string;
  metricField: string;
  aggregation: ReportAggregation;
}): ReportPreviewRow[] {
  const { rows, groupBy, metricField, aggregation } = input;
  const map = new Map<string, Record<string, string | number>[]>();

  for (const row of rows) {
    const key = String(row[groupBy] ?? "Unspecified");
    const list = map.get(key) ?? [];
    list.push(row);
    map.set(key, list);
  }

  return Array.from(map.entries()).map(([groupKey, groupRows]) => {
    const values = groupRows.map((r) => Number(r[metricField] ?? 0));
    let aggregatedValue = 0;

    if (aggregation === "count") {
      aggregatedValue = groupRows.length;
    } else if (aggregation === "sum") {
      aggregatedValue = fromCents(
        values.reduce((acc, v) => acc + toCents(v), 0)
      );
    } else if (aggregation === "avg") {
      const sumCents = values.reduce((acc, v) => acc + toCents(v), 0);
      aggregatedValue =
        values.length > 0 ? fromCents(Math.round(sumCents / values.length)) : 0;
    } else if (aggregation === "min") {
      aggregatedValue = values.length > 0 ? roundCurrency(Math.min(...values)) : 0;
    } else if (aggregation === "max") {
      aggregatedValue = values.length > 0 ? roundCurrency(Math.max(...values)) : 0;
    }

    return {
      groupKey,
      count: groupRows.length,
      aggregatedValue,
      rawRows: groupRows,
    };
  });
}

export function validateBuilderCombination(input: {
  dataSource: ReportDataSource;
  visualization: ReportVisualizationType;
  columns: string[];
}): { valid: boolean; reason?: string } {
  if (input.columns.length === 0) {
    return { valid: false, reason: "Select at least one column." };
  }
  if (input.visualization === "donut" && input.columns.length < 1) {
    return {
      valid: false,
      reason: "Donut charts require a grouping dimension.",
    };
  }
  return { valid: true };
}

export function escapeCsvCell(value: string | number): string {
  const str = String(value);
  if (str.includes(",") || str.includes('"') || str.includes("\n")) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

export function buildCsvReportContent(input: {
  title: string;
  generatedDate: string;
  headers: string[];
  rows: (string | number)[][];
}): string {
  const metaRows = [
    [`Report: ${input.title}`],
    [`Generated: ${input.generatedDate}`],
    [],
    input.headers,
    ...input.rows,
  ];
  return metaRows
    .map((row) => row.map((cell) => escapeCsvCell(cell)).join(","))
    .join("\n");
}

export function triggerCsvDownload(input: {
  filename: string;
  title: string;
  headers: string[];
  rows: (string | number)[][];
}): void {
  const content = buildCsvReportContent({
    title: input.title,
    generatedDate: new Date().toISOString().slice(0, 10),
    headers: input.headers,
    rows: input.rows,
  });
  const blob = new Blob([content], { type: "text/csv;charset=utf-8;" });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = `${input.filename}.csv`;
  link.click();
  URL.revokeObjectURL(url);
}

/**
 * Exports an Excel-compatible SpreadsheetML (.xls) file without adding heavy external XLSX dependencies.
 */
export function triggerSpreadsheetDownload(input: {
  filename: string;
  title: string;
  headers: string[];
  rows: (string | number)[][];
}): void {
  const escapeXml = (val: string | number) =>
    String(val)
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;");

  const headerCells = input.headers
    .map((h) => `<Cell><Data ss:Type="String">${escapeXml(h)}</Data></Cell>`)
    .join("");

  const bodyRows = input.rows
    .map((r) => {
      const cells = r
        .map((c) => {
          const type = typeof c === "number" ? "Number" : "String";
          return `<Cell><Data ss:Type="${type}">${escapeXml(c)}</Data></Cell>`;
        })
        .join("");
      return `<Row>${cells}</Row>`;
    })
    .join("");

  const xml = `<?xml version="1.0"?>
<?mso-application progid="Excel.Sheet"?>
<Workbook xmlns="urn:schemas-microsoft-com:office:spreadsheet"
 xmlns:ss="urn:schemas-microsoft-com:office:spreadsheet">
 <Worksheet ss:Name="Report">
  <Table>
   <Row><Cell><Data ss:Type="String">${escapeXml(input.title)} (${new Date().toISOString().slice(0, 10)})</Data></Cell></Row>
   <Row>${headerCells}</Row>
   ${bodyRows}
  </Table>
 </Worksheet>
</Workbook>`;

  const blob = new Blob([xml], {
    type: "application/vnd.ms-excel;charset=utf-8;",
  });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = `${input.filename}.xls`;
  link.click();
  URL.revokeObjectURL(url);
}
