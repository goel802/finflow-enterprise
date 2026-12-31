import type { RequestHandler } from "express";
import { requireOrganizationContext } from "../../infrastructure/database/tenant-scope.js";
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
    res.status(200).json({
      success: true,
      data,
    });
  } catch (error) {
    next(error);
  }
};
