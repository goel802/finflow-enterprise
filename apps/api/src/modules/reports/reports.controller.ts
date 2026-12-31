import type { RequestHandler } from "express";
import { requireOrganizationContext } from "../../infrastructure/database/tenant-scope.js";
import {
  collectionsReportQuerySchema,
  commissionFinancialReportQuerySchema,
  invoiceFinancialReportQuerySchema,
  paymentFinancialReportQuerySchema,
  payoutFinancialReportQuerySchema,
} from "./financial-reports.schemas.js";
import {
  getCollectionsReport,
  getCommissionFinancialReport,
  getInvoiceFinancialReport,
  getPaymentFinancialReport,
  getPayoutFinancialReport,
} from "./financial-reports.service.js";
import { dashboardQuerySchema } from "./reports.schemas.js";
import { getDashboardSummary } from "./reports.service.js";

export const getDashboardSummaryController: RequestHandler = async (
  req,
  res,
  next,
) => {
  try {
    const ctx = requireOrganizationContext(req);
    const parsed = dashboardQuerySchema.safeParse(req.query);
    if (!parsed.success) {
      res.status(400).json({
        success: false,
        message: "Invalid dashboard query parameters",
        errors: parsed.error.flatten().fieldErrors,
      });
      return;
    }

    const data = await getDashboardSummary(ctx, parsed.data);
    res.status(200).json({ success: true, data });
  } catch (error) {
    next(error);
  }
};

export const getInvoiceFinancialReportController: RequestHandler = async (
  req,
  res,
  next,
) => {
  try {
    const ctx = requireOrganizationContext(req);
    const parsed = invoiceFinancialReportQuerySchema.safeParse(req.query);
    if (!parsed.success) {
      res.status(400).json({
        success: false,
        message: "Invalid invoice report query parameters",
        errors: parsed.error.flatten().fieldErrors,
      });
      return;
    }

    const data = await getInvoiceFinancialReport(ctx, parsed.data);
    res.status(200).json({
      success: true,
      data: { period: data.period, summary: data.summary, items: data.items },
      pagination: data.pagination,
    });
  } catch (error) {
    next(error);
  }
};

export const getPaymentFinancialReportController: RequestHandler = async (
  req,
  res,
  next,
) => {
  try {
    const ctx = requireOrganizationContext(req);
    const parsed = paymentFinancialReportQuerySchema.safeParse(req.query);
    if (!parsed.success) {
      res.status(400).json({
        success: false,
        message: "Invalid payment report query parameters",
        errors: parsed.error.flatten().fieldErrors,
      });
      return;
    }

    const data = await getPaymentFinancialReport(ctx, parsed.data);
    res.status(200).json({
      success: true,
      data: { period: data.period, summary: data.summary, items: data.items },
      pagination: data.pagination,
    });
  } catch (error) {
    next(error);
  }
};

export const getCollectionsReportController: RequestHandler = async (
  req,
  res,
  next,
) => {
  try {
    const ctx = requireOrganizationContext(req);
    const parsed = collectionsReportQuerySchema.safeParse(req.query);
    if (!parsed.success) {
      res.status(400).json({
        success: false,
        message: "Invalid collections report query parameters",
        errors: parsed.error.flatten().fieldErrors,
      });
      return;
    }

    const data = await getCollectionsReport(ctx, parsed.data);
    res.status(200).json({ success: true, data });
  } catch (error) {
    next(error);
  }
};

export const getCommissionFinancialReportController: RequestHandler = async (
  req,
  res,
  next,
) => {
  try {
    const ctx = requireOrganizationContext(req);
    const parsed = commissionFinancialReportQuerySchema.safeParse(req.query);
    if (!parsed.success) {
      res.status(400).json({
        success: false,
        message: "Invalid commission report query parameters",
        errors: parsed.error.flatten().fieldErrors,
      });
      return;
    }

    const data = await getCommissionFinancialReport(ctx, parsed.data);
    res.status(200).json({
      success: true,
      data: { period: data.period, summary: data.summary, items: data.items },
      pagination: data.pagination,
    });
  } catch (error) {
    next(error);
  }
};

export const getPayoutFinancialReportController: RequestHandler = async (
  req,
  res,
  next,
) => {
  try {
    const ctx = requireOrganizationContext(req);
    const parsed = payoutFinancialReportQuerySchema.safeParse(req.query);
    if (!parsed.success) {
      res.status(400).json({
        success: false,
        message: "Invalid payout report query parameters",
        errors: parsed.error.flatten().fieldErrors,
      });
      return;
    }

    const data = await getPayoutFinancialReport(ctx, parsed.data);
    res.status(200).json({
      success: true,
      data: { period: data.period, summary: data.summary, items: data.items },
      pagination: data.pagination,
    });
  } catch (error) {
    next(error);
  }
};
