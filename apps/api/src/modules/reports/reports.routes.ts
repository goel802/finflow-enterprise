import { Router, type Router as RouterType } from "express";
import { authenticate } from "../../middleware/authenticate.js";
import {
  requireAllPermissions,
  requirePermission,
} from "../../middleware/authorize.js";
import { resolveOrganizationContext } from "../../middleware/organization-context.js";
import {
  createReportExportController,
  getCollectionsReportController,
  getCommissionFinancialReportController,
  getCommissionsChartController,
  getDashboardSummaryController,
  getFinancialTrendsChartController,
  getInvoiceFinancialReportController,
  getInvoicesChartController,
  getOperationsChartController,
  getPartnerDetailSummaryController,
  getPartnerOperationsController,
  getPartnerOverviewController,
  getPartnerPerformanceController,
  getPartnerRankingsController,
  getPartnersChartController,
  getPaymentFinancialReportController,
  getPaymentsChartController,
  getPayoutFinancialReportController,
  getPayoutsChartController,
} from "./reports.controller.js";

export const reportsRouter: RouterType = Router();

reportsRouter.get(
  "/dashboard",
  authenticate,
  resolveOrganizationContext,
  requirePermission("reports.read"),
  getDashboardSummaryController,
);

reportsRouter.get(
  "/financial/invoices",
  authenticate,
  resolveOrganizationContext,
  requireAllPermissions(["reports.read", "invoices.read"]),
  getInvoiceFinancialReportController,
);

reportsRouter.get(
  "/financial/payments",
  authenticate,
  resolveOrganizationContext,
  requireAllPermissions(["reports.read", "payments.read"]),
  getPaymentFinancialReportController,
);

reportsRouter.get(
  "/financial/collections",
  authenticate,
  resolveOrganizationContext,
  requireAllPermissions(["reports.read", "payments.read"]),
  getCollectionsReportController,
);

reportsRouter.get(
  "/financial/commissions",
  authenticate,
  resolveOrganizationContext,
  requireAllPermissions(["reports.read", "commissions.read"]),
  getCommissionFinancialReportController,
);

reportsRouter.get(
  "/financial/payouts",
  authenticate,
  resolveOrganizationContext,
  requireAllPermissions(["reports.read", "payouts.read"]),
  getPayoutFinancialReportController,
);

reportsRouter.get(
  "/partners/overview",
  authenticate,
  resolveOrganizationContext,
  requireAllPermissions(["reports.read", "partners.read"]),
  getPartnerOverviewController,
);

reportsRouter.get(
  "/partners/performance",
  authenticate,
  resolveOrganizationContext,
  requireAllPermissions([
    "reports.read",
    "partners.read",
    "commissions.read",
    "payouts.read",
  ]),
  getPartnerPerformanceController,
);

reportsRouter.get(
  "/partners/rankings",
  authenticate,
  resolveOrganizationContext,
  requireAllPermissions(["reports.read", "partners.read"]),
  getPartnerRankingsController,
);

reportsRouter.get(
  "/partners/commissions",
  authenticate,
  resolveOrganizationContext,
  requireAllPermissions(["reports.read", "commissions.read"]),
  getCommissionFinancialReportController,
);

reportsRouter.get(
  "/partners/payouts",
  authenticate,
  resolveOrganizationContext,
  requireAllPermissions(["reports.read", "payouts.read"]),
  getPayoutFinancialReportController,
);

reportsRouter.get(
  "/partners/operations",
  authenticate,
  resolveOrganizationContext,
  requireAllPermissions(["reports.read", "partners.read"]),
  getPartnerOperationsController,
);

reportsRouter.get(
  "/partners/:partnerId/summary",
  authenticate,
  resolveOrganizationContext,
  requireAllPermissions(["reports.read", "partners.read"]),
  getPartnerDetailSummaryController,
);

reportsRouter.get(
  "/charts/financial-trends",
  authenticate,
  resolveOrganizationContext,
  requireAllPermissions(["reports.read", "invoices.read", "payments.read"]),
  getFinancialTrendsChartController,
);

reportsRouter.get(
  "/charts/invoices",
  authenticate,
  resolveOrganizationContext,
  requireAllPermissions(["reports.read", "invoices.read"]),
  getInvoicesChartController,
);

reportsRouter.get(
  "/charts/payments",
  authenticate,
  resolveOrganizationContext,
  requireAllPermissions(["reports.read", "payments.read"]),
  getPaymentsChartController,
);

reportsRouter.get(
  "/charts/commissions",
  authenticate,
  resolveOrganizationContext,
  requireAllPermissions(["reports.read", "commissions.read"]),
  getCommissionsChartController,
);

reportsRouter.get(
  "/charts/payouts",
  authenticate,
  resolveOrganizationContext,
  requireAllPermissions(["reports.read", "payouts.read"]),
  getPayoutsChartController,
);

reportsRouter.get(
  "/charts/partners",
  authenticate,
  resolveOrganizationContext,
  requireAllPermissions(["reports.read", "partners.read"]),
  getPartnersChartController,
);

reportsRouter.get(
  "/charts/operations",
  authenticate,
  resolveOrganizationContext,
  requireAllPermissions(["reports.read", "partners.read"]),
  getOperationsChartController,
);

reportsRouter.post(
  "/exports",
  authenticate,
  resolveOrganizationContext,
  requireAllPermissions(["reports.read", "reports.export"]),
  createReportExportController,
);
