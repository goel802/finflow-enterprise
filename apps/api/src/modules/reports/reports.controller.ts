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
import {
  partnerIdParamSchema,
  partnerOperationsQuerySchema,
  partnerOverviewQuerySchema,
  partnerPerformanceQuerySchema,
  partnerRankingsQuerySchema,
  partnerSummaryQuerySchema,
} from "./partner-analytics.schemas.js";
import {
  getPartnerDetailSummary,
  getPartnerOperationsAnalytics,
  getPartnerOverviewAnalytics,
  getPartnerPerformanceAnalytics,
  getPartnerRankingsAnalytics,
} from "./partner-analytics.service.js";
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

export const getPartnerOverviewController: RequestHandler = async (
  req,
  res,
  next,
) => {
  try {
    const ctx = requireOrganizationContext(req);
    const parsed = partnerOverviewQuerySchema.safeParse(req.query);
    if (!parsed.success) {
      res.status(400).json({
        success: false,
        message: "Invalid partner overview query parameters",
        errors: parsed.error.flatten().fieldErrors,
      });
      return;
    }

    const data = await getPartnerOverviewAnalytics(ctx, parsed.data);
    res.status(200).json({ success: true, data });
  } catch (error) {
    next(error);
  }
};

export const getPartnerPerformanceController: RequestHandler = async (
  req,
  res,
  next,
) => {
  try {
    const ctx = requireOrganizationContext(req);
    const parsed = partnerPerformanceQuerySchema.safeParse(req.query);
    if (!parsed.success) {
      res.status(400).json({
        success: false,
        message: "Invalid partner performance query parameters",
        errors: parsed.error.flatten().fieldErrors,
      });
      return;
    }

    const data = await getPartnerPerformanceAnalytics(ctx, parsed.data);
    res.status(200).json({
      success: true,
      data: { period: data.period, items: data.items },
      pagination: data.pagination,
    });
  } catch (error) {
    next(error);
  }
};

export const getPartnerRankingsController: RequestHandler = async (
  req,
  res,
  next,
) => {
  try {
    const ctx = requireOrganizationContext(req);
    const parsed = partnerRankingsQuerySchema.safeParse(req.query);
    if (!parsed.success) {
      res.status(400).json({
        success: false,
        message: "Invalid partner rankings query parameters",
        errors: parsed.error.flatten().fieldErrors,
      });
      return;
    }

    const data = await getPartnerRankingsAnalytics(ctx, parsed.data);
    res.status(200).json({ success: true, data });
  } catch (error) {
    next(error);
  }
};

export const getPartnerOperationsController: RequestHandler = async (
  req,
  res,
  next,
) => {
  try {
    const ctx = requireOrganizationContext(req);
    const parsed = partnerOperationsQuerySchema.safeParse(req.query);
    if (!parsed.success) {
      res.status(400).json({
        success: false,
        message: "Invalid partner operations query parameters",
        errors: parsed.error.flatten().fieldErrors,
      });
      return;
    }

    const data = await getPartnerOperationsAnalytics(ctx, parsed.data);
    res.status(200).json({ success: true, data });
  } catch (error) {
    next(error);
  }
};

export const getPartnerDetailSummaryController: RequestHandler = async (
  req,
  res,
  next,
) => {
  try {
    const ctx = requireOrganizationContext(req);
    const paramParsed = partnerIdParamSchema.safeParse(req.params);
    if (!paramParsed.success) {
      res.status(400).json({
        success: false,
        message: "Invalid partner ID",
        errors: paramParsed.error.flatten().fieldErrors,
      });
      return;
    }

    const queryParsed = partnerSummaryQuerySchema.safeParse(req.query);
    if (!queryParsed.success) {
      res.status(400).json({
        success: false,
        message: "Invalid partner summary query parameters",
        errors: queryParsed.error.flatten().fieldErrors,
      });
      return;
    }

    const data = await getPartnerDetailSummary(
      ctx,
      paramParsed.data.partnerId,
      queryParsed.data,
    );
    res.status(200).json({ success: true, data });
  } catch (error) {
    next(error);
  }
};
