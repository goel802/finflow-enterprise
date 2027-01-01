import type { RequestHandler } from "express";
import { requireOrganizationContext } from "../../infrastructure/database/tenant-scope.js";
import { createReportExportSchema } from "./report-export.schemas.js";
import { generateReportExport } from "./report-export.service.js";
import {
  baseChartQuerySchema,
  partnerChartQuerySchema,
} from "./chart-reports.schemas.js";
import {
  getCommissionsChart,
  getFinancialTrendsChart,
  getInvoicesChart,
  getOperationsChart,
  getPartnersChart,
  getPaymentsChart,
  getPayoutsChart,
} from "./chart-reports.service.js";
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

export const getFinancialTrendsChartController: RequestHandler = async (
  req,
  res,
  next,
) => {
  try {
    const ctx = requireOrganizationContext(req);
    const parsed = baseChartQuerySchema.safeParse(req.query);
    if (!parsed.success) {
      res.status(400).json({
        success: false,
        message: "Invalid financial trends chart query parameters",
        errors: parsed.error.flatten().fieldErrors,
      });
      return;
    }
    const data = await getFinancialTrendsChart(ctx, parsed.data);
    res.status(200).json({ success: true, data });
  } catch (error) {
    next(error);
  }
};

export const getInvoicesChartController: RequestHandler = async (
  req,
  res,
  next,
) => {
  try {
    const ctx = requireOrganizationContext(req);
    const parsed = baseChartQuerySchema.safeParse(req.query);
    if (!parsed.success) {
      res.status(400).json({
        success: false,
        message: "Invalid invoices chart query parameters",
        errors: parsed.error.flatten().fieldErrors,
      });
      return;
    }
    const data = await getInvoicesChart(ctx, parsed.data);
    res.status(200).json({ success: true, data });
  } catch (error) {
    next(error);
  }
};

export const getPaymentsChartController: RequestHandler = async (
  req,
  res,
  next,
) => {
  try {
    const ctx = requireOrganizationContext(req);
    const parsed = baseChartQuerySchema.safeParse(req.query);
    if (!parsed.success) {
      res.status(400).json({
        success: false,
        message: "Invalid payments chart query parameters",
        errors: parsed.error.flatten().fieldErrors,
      });
      return;
    }
    const data = await getPaymentsChart(ctx, parsed.data);
    res.status(200).json({ success: true, data });
  } catch (error) {
    next(error);
  }
};

export const getCommissionsChartController: RequestHandler = async (
  req,
  res,
  next,
) => {
  try {
    const ctx = requireOrganizationContext(req);
    const parsed = baseChartQuerySchema.safeParse(req.query);
    if (!parsed.success) {
      res.status(400).json({
        success: false,
        message: "Invalid commissions chart query parameters",
        errors: parsed.error.flatten().fieldErrors,
      });
      return;
    }
    const data = await getCommissionsChart(ctx, parsed.data);
    res.status(200).json({ success: true, data });
  } catch (error) {
    next(error);
  }
};

export const getPayoutsChartController: RequestHandler = async (
  req,
  res,
  next,
) => {
  try {
    const ctx = requireOrganizationContext(req);
    const parsed = baseChartQuerySchema.safeParse(req.query);
    if (!parsed.success) {
      res.status(400).json({
        success: false,
        message: "Invalid payouts chart query parameters",
        errors: parsed.error.flatten().fieldErrors,
      });
      return;
    }
    const data = await getPayoutsChart(ctx, parsed.data);
    res.status(200).json({ success: true, data });
  } catch (error) {
    next(error);
  }
};

export const getPartnersChartController: RequestHandler = async (
  req,
  res,
  next,
) => {
  try {
    const ctx = requireOrganizationContext(req);
    const parsed = partnerChartQuerySchema.safeParse(req.query);
    if (!parsed.success) {
      res.status(400).json({
        success: false,
        message: "Invalid partners chart query parameters",
        errors: parsed.error.flatten().fieldErrors,
      });
      return;
    }
    const data = await getPartnersChart(ctx, parsed.data);
    res.status(200).json({ success: true, data });
  } catch (error) {
    next(error);
  }
};

export const getOperationsChartController: RequestHandler = async (
  req,
  res,
  next,
) => {
  try {
    const ctx = requireOrganizationContext(req);
    const parsed = baseChartQuerySchema.safeParse(req.query);
    if (!parsed.success) {
      res.status(400).json({
        success: false,
        message: "Invalid operations chart query parameters",
        errors: parsed.error.flatten().fieldErrors,
      });
      return;
    }
    const data = await getOperationsChart(ctx, parsed.data);
    res.status(200).json({ success: true, data });
  } catch (error) {
    next(error);
  }
};

export const createReportExportController: RequestHandler = async (
  req,
  res,
  next,
) => {
  try {
    const ctx = requireOrganizationContext(req);
    const parsed = createReportExportSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({
        success: false,
        message: "Invalid report export payload",
        errors: parsed.error.flatten().fieldErrors,
      });
      return;
    }

    const result = await generateReportExport(ctx, parsed.data);
    res.setHeader("Content-Type", result.contentType);
    res.setHeader(
      "Content-Disposition",
      `attachment; filename="${result.filename}"`,
    );
    res.setHeader("X-Content-Type-Options", "nosniff");
    res.setHeader("Cache-Control", "no-store");
    res.setHeader("X-Report-Checksum", result.checksum);
    res.status(200).send(result.buffer);
  } catch (error) {
    next(error);
  }
};
