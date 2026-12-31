import { Router, type Router as RouterType } from "express";
import { authenticate } from "../../middleware/authenticate.js";
import { requirePermission } from "../../middleware/authorize.js";
import { resolveOrganizationContext } from "../../middleware/organization-context.js";
import {
  createInvoiceController,
  getInvoiceDetailsController,
  getInvoiceSummaryController,
  listInvoicesController,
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
