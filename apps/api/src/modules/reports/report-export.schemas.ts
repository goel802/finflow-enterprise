import { z } from "zod";
import {
  currencyCodeSchema,
  isoDateParamSchema,
  reportingDatePresetSchema,
} from "./reporting-filters.js";

export const exportableReportTypeSchema = z.enum([
  "DASHBOARD",
  "INVOICE_FINANCIAL",
  "PAYMENT_FINANCIAL",
  "COLLECTIONS",
  "COMMISSION_FINANCIAL",
  "PAYOUT_FINANCIAL",
  "PARTNER_PERFORMANCE",
  "PARTNER_OPERATIONS",
]);

export const exportFormatSchema = z.enum(["CSV", "PDF"]);

export const createReportExportSchema = z
  .object({
    reportType: exportableReportTypeSchema,
    format: exportFormatSchema,
    filters: z
      .object({
        preset: reportingDatePresetSchema.optional(),
        startDate: isoDateParamSchema.optional(),
        endDate: isoDateParamSchema.optional(),
        currency: currencyCodeSchema.optional(),
        timezone: z.string().trim().min(1).max(64).default("UTC"),
      })
      .strict()
      .default({ timezone: "UTC" })
      .superRefine((f, ctx) => {
        if (f.startDate && f.endDate && f.endDate < f.startDate) {
          ctx.addIssue({
            code: z.ZodIssueCode.custom,
            path: ["endDate"],
            message: "endDate must be on or after startDate",
          });
        }
      }),
  })
  .strict();

export type ExportableReportType = z.infer<typeof exportableReportTypeSchema>;
export type ExportFormat = z.infer<typeof exportFormatSchema>;
export type CreateReportExportInput = z.infer<typeof createReportExportSchema>;
