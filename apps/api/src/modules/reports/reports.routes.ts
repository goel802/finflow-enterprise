import { Router, type Router as RouterType } from "express";
import { authenticate } from "../../middleware/authenticate.js";
import {
  requireAllPermissions,
  requirePermission,
} from "../../middleware/authorize.js";
import { resolveOrganizationContext } from "../../middleware/organization-context.js";
import {
  getCollectionsReportController,
  getCommissionFinancialReportController,
  getDashboardSummaryController,
  getInvoiceFinancialReportController,
  getPaymentFinancialReportController,
  getPayoutFinancialReportController,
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
