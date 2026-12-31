import { z } from "zod";
import { Prisma } from "../../generated/prisma/client.js";

const DECIMAL_INPUT_REGEX = /^\d+(\.\d{1,4})?$/;
const CURRENCY_REGEX = /^[A-Z]{3}$/;

export const reconciliationIdParamSchema = z.object({
  reconciliationId: z.string().uuid("Invalid reconciliationId format"),
});

export const listPendingReconciliationQuerySchema = z.object({
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(10),
  batchId: z.string().uuid().optional(),
  partnerId: z.string().uuid().optional(),
  currency: z
    .string()
    .trim()
    .toUpperCase()
    .regex(CURRENCY_REGEX, "Currency must be a 3-letter ISO code")
    .optional(),
  completedFrom: z.string().trim().min(1).optional(),
  completedTo: z.string().trim().min(1).optional(),
  sortBy: z
    .enum(["completedAt", "createdAt", "netAmount", "payoutReference"])
    .default("completedAt"),
  sortOrder: z.enum(["asc", "desc"]).default("desc"),
});

export const createReconciliationBodySchema = z
  .object({
    externalReference: z.string().trim().min(1).max(128).optional(),
    actualAmount: z
      .union([z.string(), z.number()])
      .transform((val) => (typeof val === "number" ? String(val) : val.trim()))
      .refine(
        (val) => DECIMAL_INPUT_REGEX.test(val),
        "actualAmount must be a non-negative decimal with up to 4 decimal places",
      )
      .refine((val) => {
        try {
          const dec = new Prisma.Decimal(val);
          return dec.isFinite() && dec.gte(0);
        } catch {
          return false;
        }
      }, "actualAmount must be a valid non-negative decimal"),
    currency: z
      .string()
      .trim()
      .toUpperCase()
      .regex(CURRENCY_REGEX, "Currency must be a 3-letter ISO code"),
    reconciliationSource: z
      .enum(["SANDBOX_PROVIDER", "MANUAL_STATEMENT"])
      .default("MANUAL_STATEMENT"),
    statementDate: z.string().trim().min(1).optional(),
    notes: z.string().trim().max(1000).optional(),
  })
  .strict();

export const listReconciliationsQuerySchema = z.object({
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(10),
  search: z.string().trim().max(100).optional(),
  status: z
    .enum([
      "PENDING",
      "MATCHED",
      "DISCREPANCY",
      "UNDER_REVIEW",
      "RESOLVED",
      "REJECTED",
      "UNMATCHED",
      "REVERSED",
    ])
    .optional(),
  currency: z
    .string()
    .trim()
    .toUpperCase()
    .regex(CURRENCY_REGEX, "Currency must be a 3-letter ISO code")
    .optional(),
  partnerId: z.string().uuid().optional(),
  batchId: z.string().uuid().optional(),
  dateFrom: z.string().trim().min(1).optional(),
  dateTo: z.string().trim().min(1).optional(),
  minAmount: z
    .string()
    .trim()
    .refine((v) => DECIMAL_INPUT_REGEX.test(v), "Invalid minAmount")
    .optional(),
  maxAmount: z
    .string()
    .trim()
    .refine((v) => DECIMAL_INPUT_REGEX.test(v), "Invalid maxAmount")
    .optional(),
  sortBy: z
    .enum([
      "reconciledAt",
      "createdAt",
      "expectedAmount",
      "actualAmount",
      "discrepancyAmount",
      "status",
    ])
    .default("createdAt"),
  sortOrder: z.enum(["asc", "desc"]).default("desc"),
});

export const reviewReconciliationBodySchema = z
  .object({
    action: z.enum(["START_REVIEW", "REJECT"]),
    comments: z.string().trim().min(1).max(500),
    reason: z.string().trim().min(1).max(500).optional(),
  })
  .strict()
  .superRefine((data, ctx) => {
    if (data.action === "REJECT" && !data.reason) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["reason"],
        message: "reason is required when rejecting a reconciliation discrepancy",
      });
    }
  });

export const resolveReconciliationBodySchema = z
  .object({
    resolutionType: z.enum([
      "CONFIRMED_EXTERNAL_CHARGE",
      "PROVIDER_CORRECTION",
      "DATA_ENTRY_CORRECTION",
      "ACCEPTED_VARIANCE",
      "OTHER",
    ]),
    resolutionReason: z.string().trim().min(3).max(500),
    resolutionNotes: z.string().trim().max(1000).optional(),
    supportingReference: z.string().trim().max(128).optional(),
  })
  .strict();

export const reconciliationSummaryQuerySchema = z.object({
  dateFrom: z.string().trim().min(1).optional(),
  dateTo: z.string().trim().min(1).optional(),
  currency: z
    .string()
    .trim()
    .toUpperCase()
    .regex(CURRENCY_REGEX, "Currency must be a 3-letter ISO code")
    .optional(),
});

export type ListPendingReconciliationQuery = z.infer<
  typeof listPendingReconciliationQuerySchema
>;
export type CreateReconciliationInput = z.infer<
  typeof createReconciliationBodySchema
>;
export type ListReconciliationsQuery = z.infer<
  typeof listReconciliationsQuerySchema
>;
export type ReviewReconciliationInput = z.infer<
  typeof reviewReconciliationBodySchema
>;
export type ResolveReconciliationInput = z.infer<
  typeof resolveReconciliationBodySchema
>;
export type ReconciliationSummaryQuery = z.infer<
  typeof reconciliationSummaryQuerySchema
>;
