import { z } from "zod";
import {
  currencyCodeSchema,
  isoDateParamSchema,
  reportingComparisonTypeSchema,
  reportingDatePresetSchema,
  reportingTimeGroupingSchema,
} from "./reporting-filters.js";

function validateRange(
  q: { startDate?: string; endDate?: string; compare?: string; comparisonStartDate?: string; comparisonEndDate?: string },
  ctx: z.RefinementCtx,
) {
  if (q.startDate && q.endDate && q.endDate < q.startDate) {
    ctx.addIssue({
      code: z.ZodIssueCode.custom,
      path: ["endDate"],
      message: "endDate must be on or after startDate",
    });
  }
  if (q.compare === "custom_comparison") {
    if (!q.comparisonStartDate || !q.comparisonEndDate) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["comparisonStartDate"],
        message: "comparisonStartDate and comparisonEndDate are required for custom_comparison",
      });
    } else if (q.comparisonEndDate < q.comparisonStartDate) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["comparisonEndDate"],
        message: "comparisonEndDate must be on or after comparisonStartDate",
      });
    }
  }
}

export const baseChartQuerySchema = z
  .object({
    preset: reportingDatePresetSchema.optional(),
    startDate: isoDateParamSchema.optional(),
    endDate: isoDateParamSchema.optional(),
    timezone: z.string().trim().min(1).max(64).default("UTC"),
    groupBy: reportingTimeGroupingSchema.default("month"),
    currency: currencyCodeSchema.optional(),
    compare: reportingComparisonTypeSchema.optional(),
    comparisonStartDate: isoDateParamSchema.optional(),
    comparisonEndDate: isoDateParamSchema.optional(),
  })
  .strict()
  .superRefine(validateRange);

export const partnerChartQuerySchema = z
  .object({
    preset: reportingDatePresetSchema.optional(),
    startDate: isoDateParamSchema.optional(),
    endDate: isoDateParamSchema.optional(),
    timezone: z.string().trim().min(1).max(64).default("UTC"),
    groupBy: reportingTimeGroupingSchema.default("month"),
    currency: currencyCodeSchema.optional(),
    metric: z
      .enum([
        "commissionEarned",
        "commissionApproved",
        "commissionPaid",
        "successfulPayoutAmount",
        "commissionCount",
      ])
      .default("commissionCount"),
    limit: z.coerce.number().int().min(1).max(50).default(10),
  })
  .strict()
  .superRefine((q, ctx) => {
    if (q.startDate && q.endDate && q.endDate < q.startDate) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["endDate"],
        message: "endDate must be on or after startDate",
      });
    }
    if (q.metric !== "commissionCount" && !q.currency) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["currency"],
        message: `currency is required when ranking by monetary metric "${q.metric}"`,
      });
    }
  });

export type BaseChartQuery = z.infer<typeof baseChartQuerySchema>;
export type PartnerChartQuery = z.infer<typeof partnerChartQuerySchema>;
