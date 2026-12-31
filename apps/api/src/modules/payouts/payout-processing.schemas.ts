import { z } from "zod";
import { PayoutFailureCategory } from "../../generated/prisma/enums.js";

const CURRENCY_REGEX = /^[A-Z]{3}$/;

export const processPayoutBodySchema = z
  .object({
    simulateOutcome: z
      .enum(["SUCCESS", "RETRYABLE_FAILURE", "NON_RETRYABLE_FAILURE"])
      .optional(),
    simulateFailureCategory: z.nativeEnum(PayoutFailureCategory).optional(),
  })
  .strict();

export const processBatchBodySchema = z
  .object({
    simulateOutcome: z
      .enum(["SUCCESS", "RETRYABLE_FAILURE", "NON_RETRYABLE_FAILURE"])
      .optional(),
  })
  .strict();

export const retryPayoutBodySchema = z
  .object({
    simulateOutcome: z
      .enum(["SUCCESS", "RETRYABLE_FAILURE", "NON_RETRYABLE_FAILURE"])
      .optional(),
    simulateFailureCategory: z.nativeEnum(PayoutFailureCategory).optional(),
  })
  .strict();

export const listProcessingAttemptsQuerySchema = z
  .object({
    page: z.coerce.number().int().min(1).default(1),
    limit: z.coerce.number().int().min(1).max(100).default(20),
    sortOrder: z.enum(["asc", "desc"]).default("desc"),
  })
  .strict();

export const listFailedPayoutsQuerySchema = z
  .object({
    page: z.coerce.number().int().min(1).default(1),
    limit: z.coerce.number().int().min(1).max(100).default(10),
    search: z.string().trim().max(150).optional(),
    partnerId: z.string().uuid("Invalid partnerId").optional(),
    batchId: z.string().uuid("Invalid batchId").optional(),
    currency: z
      .string()
      .trim()
      .toUpperCase()
      .regex(CURRENCY_REGEX, "Invalid currency code")
      .optional(),
    failureCategory: z.nativeEnum(PayoutFailureCategory).optional(),
    retryable: z
      .enum(["true", "false"])
      .transform((v) => v === "true")
      .optional(),
    dateFrom: z.string().datetime({ offset: true }).optional(),
    dateTo: z.string().datetime({ offset: true }).optional(),
    sortOrder: z.enum(["asc", "desc"]).default("desc"),
  })
  .strict()
  .superRefine((q, ctx) => {
    if (q.dateFrom && q.dateTo) {
      if (new Date(q.dateTo).getTime() < new Date(q.dateFrom).getTime()) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          message: "dateTo must be on or after dateFrom",
          path: ["dateTo"],
        });
      }
    }
  });

export type ProcessPayoutBody = z.infer<typeof processPayoutBodySchema>;
export type ProcessBatchBody = z.infer<typeof processBatchBodySchema>;
export type RetryPayoutBody = z.infer<typeof retryPayoutBodySchema>;
export type ListProcessingAttemptsQuery = z.infer<
  typeof listProcessingAttemptsQuerySchema
>;
export type ListFailedPayoutsQuery = z.infer<
  typeof listFailedPayoutsQuerySchema
>;
