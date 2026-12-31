import { z } from "zod";
import { PayoutBatchStatus } from "../../generated/prisma/enums.js";

const CURRENCY_REGEX = /^[A-Z]{3}$/;
export const SUPPORTED_PAYOUT_CURRENCIES = ["INR", "USD", "EUR", "GBP"] as const;

export const batchIdParamSchema = z.object({
  batchId: z.string().uuid("Invalid payout batch ID"),
});

export const createPayoutBatchSchema = z
  .object({
    batchName: z.string().trim().min(2).max(150),
    currency: z
      .string()
      .trim()
      .toUpperCase()
      .regex(CURRENCY_REGEX, "Currency must be a 3-letter ISO-4217 code")
      .refine(
        (c) => (SUPPORTED_PAYOUT_CURRENCIES as readonly string[]).includes(c),
        "Unsupported payout currency",
      )
      .default("INR"),
    scheduledDate: z.string().datetime({ offset: true }).nullable().optional(),
    commissionIds: z
      .array(z.string().uuid("Invalid commission ID"))
      .min(1, "At least one commissionId is required")
      .max(200, "Maximum 200 commissions per payout batch")
      .superRefine((ids, ctx) => {
        const seen = new Set<string>();
        for (let i = 0; i < ids.length; i += 1) {
          const id = ids[i]!;
          if (seen.has(id)) {
            ctx.addIssue({
              code: z.ZodIssueCode.custom,
              message: `Duplicate commissionId '${id}' is not allowed`,
              path: [i],
            });
          }
          seen.add(id);
        }
      }),
  })
  .strict();

export const listPayoutBatchesQuerySchema = z
  .object({
    page: z.coerce.number().int().min(1).default(1),
    limit: z.coerce.number().int().min(1).max(100).default(10),
    search: z.string().trim().max(150).optional(),
    status: z.nativeEnum(PayoutBatchStatus).optional(),
    currency: z
      .string()
      .trim()
      .toUpperCase()
      .regex(CURRENCY_REGEX, "Invalid currency code")
      .optional(),
    dateFrom: z.string().trim().min(1).optional(),
    dateTo: z.string().trim().min(1).optional(),
    minAmount: z
      .string()
      .trim()
      .regex(/^\d+(?:\.\d{1,4})?$/, "Invalid minAmount")
      .optional(),
    maxAmount: z
      .string()
      .trim()
      .regex(/^\d+(?:\.\d{1,4})?$/, "Invalid maxAmount")
      .optional(),
    scheduledDateFrom: z.string().datetime({ offset: true }).optional(),
    scheduledDateTo: z.string().datetime({ offset: true }).optional(),
    createdById: z.string().trim().min(1).max(64).optional(),
    sortBy: z
      .enum([
        "createdAt",
        "updatedAt",
        "batchReference",
        "batchName",
        "totalAmount",
        "scheduledDate",
        "status",
      ])
      .default("createdAt"),
    sortOrder: z.enum(["asc", "desc"]).default("desc"),
  })
  .strict()
  .superRefine((q, ctx) => {
    if (q.scheduledDateFrom && q.scheduledDateTo) {
      if (
        new Date(q.scheduledDateTo).getTime() <
        new Date(q.scheduledDateFrom).getTime()
      ) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          message: "scheduledDateTo must be on or after scheduledDateFrom",
          path: ["scheduledDateTo"],
        });
      }
    }
  });

export const updateDraftPayoutBatchSchema = z
  .object({
    batchName: z.string().trim().min(2).max(150).optional(),
    scheduledDate: z.string().datetime({ offset: true }).nullable().optional(),
  })
  .strict()
  .superRefine((data, ctx) => {
    if (Object.keys(data).length === 0) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: "At least one updatable field must be provided",
      });
    }
  });

export const cancelDraftPayoutBatchSchema = z
  .object({
    reason: z.string().trim().min(3).max(500),
  })
  .strict();

export type CreatePayoutBatchInput = z.infer<typeof createPayoutBatchSchema>;
export type ListPayoutBatchesQuery = z.infer<typeof listPayoutBatchesQuerySchema>;
export type UpdateDraftPayoutBatchInput = z.infer<
  typeof updateDraftPayoutBatchSchema
>;
export type CancelDraftPayoutBatchInput = z.infer<
  typeof cancelDraftPayoutBatchSchema
>;

