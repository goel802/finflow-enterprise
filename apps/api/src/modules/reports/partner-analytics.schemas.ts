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

export const partnerOverviewQuerySchema = z
  .object({
    startDate: isoDateParam.optional(),
    endDate: isoDateParam.optional(),
  })
  .strict()
  .superRefine(validateDateRange);

export const partnerPerformanceQuerySchema = z
  .object({
    startDate: isoDateParam.optional(),
    endDate: isoDateParam.optional(),
    partnerId: z.string().uuid("Invalid partnerId").optional(),
    partnerStatus: z
      .enum(["DRAFT", "PENDING", "ACTIVE", "INACTIVE", "SUSPENDED", "ARCHIVED"])
      .optional(),
    currency: currencyParam.optional(),
    sortBy: z
      .enum([
        "partnerCode",
        "createdAt",
        "status",
        "commissionEarned",
        "successfulPayoutAmount",
      ])
      .default("commissionEarned"),
    sortOrder: z.enum(["asc", "desc"]).default("desc"),
    page: z.coerce.number().int().min(1).default(1),
    limit: z.coerce.number().int().min(1).max(100).default(20),
  })
  .strict()
  .superRefine(validateDateRange);

export const partnerRankingsQuerySchema = z
  .object({
    metric: z.enum([
      "commissionEarned",
      "commissionApproved",
      "commissionPaid",
      "successfulPayoutAmount",
      "commissionCount",
    ]),
    startDate: isoDateParam.optional(),
    endDate: isoDateParam.optional(),
    currency: currencyParam.optional(),
    limit: z.coerce.number().int().min(1).max(50).default(10),
    sortOrder: z.enum(["asc", "desc"]).default("desc"),
  })
  .strict()
  .superRefine((q, ctx) => {
    validateDateRange(q, ctx);
    if (q.metric !== "commissionCount" && !q.currency) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["currency"],
        message: `currency is required when ranking by monetary metric "${q.metric}"`,
      });
    }
  });

export const partnerOperationsQuerySchema = z
  .object({
    startDate: isoDateParam.optional(),
    endDate: isoDateParam.optional(),
    currency: currencyParam.optional(),
  })
  .strict()
  .superRefine(validateDateRange);

export const partnerIdParamSchema = z
  .object({
    partnerId: z.string().uuid("Invalid partnerId"),
  })
  .strict();

export const partnerSummaryQuerySchema = z
  .object({
    startDate: isoDateParam.optional(),
    endDate: isoDateParam.optional(),
    currency: currencyParam.optional(),
  })
  .strict()
  .superRefine(validateDateRange);

export type PartnerOverviewQuery = z.infer<typeof partnerOverviewQuerySchema>;
export type PartnerPerformanceQuery = z.infer<
  typeof partnerPerformanceQuerySchema
>;
export type PartnerRankingsQuery = z.infer<typeof partnerRankingsQuerySchema>;
export type PartnerOperationsQuery = z.infer<
  typeof partnerOperationsQuerySchema
>;
export type PartnerSummaryQuery = z.infer<typeof partnerSummaryQuerySchema>;
