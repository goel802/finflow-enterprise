import { z } from "zod";

const ISO_DATE_REGEX = /^\d{4}-\d{2}-\d{2}$/;

const isoDateParam = z
  .string()
  .trim()
  .regex(ISO_DATE_REGEX, "Date must be in YYYY-MM-DD format")
  .refine((val) => !Number.isNaN(Date.parse(`${val}T00:00:00.000Z`)), {
    message: "Invalid calendar date",
  });

const currencyParam = z
  .string()
  .trim()
  .toUpperCase()
  .regex(/^[A-Z]{3}$/, "Currency must be a 3-letter ISO-4217 code");

function validateDateRange(
  q: { startDate?: string; endDate?: string },
  ctx: z.RefinementCtx,
) {
  if (q.startDate && q.endDate && q.endDate < q.startDate) {
    ctx.addIssue({
      code: z.ZodIssueCode.custom,
      path: ["endDate"],
      message: "endDate must be on or after startDate",
    });
  }
}

export const invoiceFinancialReportQuerySchema = z
  .object({
    startDate: isoDateParam.optional(),
    endDate: isoDateParam.optional(),
    customerId: z.string().uuid("Invalid customerId").optional(),
    invoiceStatus: z
      .enum([
        "DRAFT",
        "PENDING_APPROVAL",
        "APPROVED",
        "REJECTED",
        "ISSUED",
        "PARTIALLY_PAID",
        "PAID",
        "CANCELLED",
        "VOID",
      ])
      .optional(),
    currency: currencyParam.optional(),
    overdueOnly: z
      .enum(["true", "false"])
      .transform((v) => v === "true")
      .optional(),
    page: z.coerce.number().int().min(1).default(1),
    limit: z.coerce.number().int().min(1).max(100).default(20),
    sortBy: z
      .enum([
        "issueDate",
        "dueDate",
        "totalAmount",
        "balanceDue",
        "createdAt",
        "status",
      ])
      .default("issueDate"),
    sortOrder: z.enum(["asc", "desc"]).default("desc"),
  })
  .strict()
  .superRefine(validateDateRange);

export const paymentFinancialReportQuerySchema = z
  .object({
    startDate: isoDateParam.optional(),
    endDate: isoDateParam.optional(),
    customerId: z.string().uuid("Invalid customerId").optional(),
    paymentStatus: z
      .enum([
        "PENDING",
        "PROCESSING",
        "SUCCEEDED",
        "FAILED",
        "CANCELLED",
        "PARTIALLY_REFUNDED",
        "REFUNDED",
      ])
      .optional(),
    paymentMethod: z
      .enum(["BANK_TRANSFER", "UPI", "CASH", "CHEQUE", "CARD", "OTHER"])
      .optional(),
    currency: currencyParam.optional(),
    page: z.coerce.number().int().min(1).default(1),
    limit: z.coerce.number().int().min(1).max(100).default(20),
    sortBy: z
      .enum(["paymentDate", "receivedAt", "amount", "createdAt", "status"])
      .default("paymentDate"),
    sortOrder: z.enum(["asc", "desc"]).default("desc"),
  })
  .strict()
  .superRefine(validateDateRange);

import {
  isoDateParamSchema,
  reportingComparisonTypeSchema,
  reportingDatePresetSchema,
} from "./reporting-filters.js";

export const collectionsReportQuerySchema = z
  .object({
    preset: reportingDatePresetSchema.optional(),
    startDate: isoDateParam.optional(),
    endDate: isoDateParam.optional(),
    compare: reportingComparisonTypeSchema.optional(),
    comparisonStartDate: isoDateParamSchema.optional(),
    comparisonEndDate: isoDateParamSchema.optional(),
    customerId: z.string().uuid("Invalid customerId").optional(),
    paymentMethod: z
      .enum(["BANK_TRANSFER", "UPI", "CASH", "CHEQUE", "CARD", "OTHER"])
      .optional(),
    currency: currencyParam.optional(),
    groupBy: z
      .enum([
        "currency",
        "paymentMethod",
        "customer",
        "date",
        "day",
        "week",
        "month",
        "quarter",
        "year",
      ])
      .default("currency"),
  })
  .strict()
  .superRefine((q, ctx) => {
    validateDateRange(q, ctx);
    if (q.compare === "custom_comparison") {
      if (!q.comparisonStartDate || !q.comparisonEndDate) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ["comparisonStartDate"],
          message:
            "comparisonStartDate and comparisonEndDate are required for custom_comparison",
        });
      } else if (q.comparisonEndDate < q.comparisonStartDate) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ["comparisonEndDate"],
          message: "comparisonEndDate must be on or after comparisonStartDate",
        });
      }
    }
  });

export const commissionFinancialReportQuerySchema = z
  .object({
    startDate: isoDateParam.optional(),
    endDate: isoDateParam.optional(),
    partnerId: z.string().uuid("Invalid partnerId").optional(),
    commissionStatus: z
      .enum([
        "DRAFT",
        "PENDING_REVIEW",
        "APPROVED",
        "REJECTED",
        "ON_HOLD",
        "PARTIALLY_PAID",
        "PAID",
        "CANCELLED",
      ])
      .optional(),
    currency: currencyParam.optional(),
    page: z.coerce.number().int().min(1).default(1),
    limit: z.coerce.number().int().min(1).max(100).default(20),
    sortBy: z
      .enum(["earnedAt", "approvedAt", "commissionAmount", "createdAt", "status"])
      .default("earnedAt"),
    sortOrder: z.enum(["asc", "desc"]).default("desc"),
  })
  .strict()
  .superRefine(validateDateRange);

export const payoutFinancialReportQuerySchema = z
  .object({
    startDate: isoDateParam.optional(),
    endDate: isoDateParam.optional(),
    partnerId: z.string().uuid("Invalid partnerId").optional(),
    payoutStatus: z
      .enum([
        "PENDING_REVIEW",
        "APPROVED",
        "PROCESSING",
        "COMPLETED",
        "FAILED",
        "CANCELLED",
      ])
      .optional(),
    currency: currencyParam.optional(),
    page: z.coerce.number().int().min(1).default(1),
    limit: z.coerce.number().int().min(1).max(100).default(20),
    sortBy: z
      .enum(["completedAt", "createdAt", "netAmount", "status"])
      .default("createdAt"),
    sortOrder: z.enum(["asc", "desc"]).default("desc"),
  })
  .strict()
  .superRefine(validateDateRange);

export type InvoiceFinancialReportQuery = z.infer<
  typeof invoiceFinancialReportQuerySchema
>;
export type PaymentFinancialReportQuery = z.infer<
  typeof paymentFinancialReportQuerySchema
>;
export type CollectionsReportQuery = z.infer<
  typeof collectionsReportQuerySchema
>;
export type CommissionFinancialReportQuery = z.infer<
  typeof commissionFinancialReportQuerySchema
>;
export type PayoutFinancialReportQuery = z.infer<
  typeof payoutFinancialReportQuerySchema
>;
