# Report Export Architecture (Phase 11.7)

- Schemas: `apps/api/src/modules/reports/report-export.schemas.ts`
- Service: `apps/api/src/modules/reports/report-export.service.ts`
  - Reuses existing report services (`getDashboardSummary`, `getInvoiceFinancialReport`, `getPaymentFinancialReport`, `getCollectionsReport`, `getCommissionFinancialReport`, `getPayoutFinancialReport`, `getPartnerPerformanceAnalytics`, `getPartnerOperationsAnalytics`).
  - Zero duplicate financial math.
  - CSV: RFC 4180 escaping + CWE-1236 formula injection neutralization.
  - PDF: Generated via installed `pdfkit@^0.21.0` with `Page X of Y` footers.
