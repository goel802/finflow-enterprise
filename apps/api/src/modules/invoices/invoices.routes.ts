import { Router, type Router as RouterType } from "express";
import { authenticate } from "../../middleware/authenticate.js";
import { requirePermission } from "../../middleware/authorize.js";
import { resolveOrganizationContext } from "../../middleware/organization-context.js";
import {
  approveInvoiceController,
  createInvoiceController,
  deleteInvoiceController,
  getInvoiceApprovalQueueController,
  getInvoiceDetailsController,
  getInvoiceSummaryController,
  issueInvoiceController,
  listInvoicesController,
  rejectInvoiceController,
  resubmitInvoiceController,
  submitInvoiceController,
  updateInvoiceController,
  updateInvoiceItemsController,
} from "./invoices.controller.js";

export const invoicesRouter: RouterType = Router();

invoicesRouter.get(
  "/",
  authenticate,
  resolveOrganizationContext,
  requirePermission("invoices.read"),
  listInvoicesController,
);

invoicesRouter.get(
  "/summary",
  authenticate,
  resolveOrganizationContext,
  requirePermission("invoices.read"),
  getInvoiceSummaryController,
);

invoicesRouter.get(
  "/approval-queue",
  authenticate,
  resolveOrganizationContext,
  requirePermission("invoices.issue"),
  getInvoiceApprovalQueueController,
);

invoicesRouter.get(
  "/:invoiceId",
  authenticate,
  resolveOrganizationContext,
  requirePermission("invoices.read"),
  getInvoiceDetailsController,
);

invoicesRouter.post(
  "/",
  authenticate,
  resolveOrganizationContext,
  requirePermission("invoices.create"),
  createInvoiceController,
);

invoicesRouter.patch(
  "/:invoiceId",
  authenticate,
  resolveOrganizationContext,
  requirePermission("invoices.update"),
  updateInvoiceController,
);

invoicesRouter.patch(
  "/:invoiceId/items",
  authenticate,
  resolveOrganizationContext,
  requirePermission("invoices.update"),
  updateInvoiceItemsController,
);

invoicesRouter.delete(
  "/:invoiceId",
  authenticate,
  resolveOrganizationContext,
  requirePermission("invoices.update"),
  deleteInvoiceController,
);

invoicesRouter.post(
  "/:invoiceId/submit",
  authenticate,
  resolveOrganizationContext,
  requirePermission("invoices.update"),
  submitInvoiceController,
);

invoicesRouter.post(
  "/:invoiceId/approve",
  authenticate,
  resolveOrganizationContext,
  requirePermission("invoices.issue"),
  approveInvoiceController,
);

invoicesRouter.post(
  "/:invoiceId/reject",
  authenticate,
  resolveOrganizationContext,
  requirePermission("invoices.issue"),
  rejectInvoiceController,
);

invoicesRouter.post(
  "/:invoiceId/resubmit",
  authenticate,
  resolveOrganizationContext,
  requirePermission("invoices.update"),
  resubmitInvoiceController,
);

invoicesRouter.post(
  "/:invoiceId/issue",
  authenticate,
  resolveOrganizationContext,
  requirePermission("invoices.issue"),
  issueInvoiceController,
);
