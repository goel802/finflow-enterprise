import { z } from "zod";
import { PayoutBatchStatus } from "../../generated/prisma/enums.js";

const CURRENCY_REGEX = /^[A-Z]{3}$/;

export const reviewQueueQuerySchema = z
  .object({
    page: z.coerce.number().int().min(1).default(1),
    limit: z.coerce.number().int().min(1).max(100).default(10),
    search: z.string().trim().max(150).optional(),
    status: z.nativeEnum(PayoutBatchStatus).default("PENDING_REVIEW"),
    currency: z
      .string()
      .trim()
      .toUpperCase()
      .regex(CURRENCY_REGEX, "Invalid currency code")
      .optional(),
    scheduledDateFrom: z.string().datetime({ offset: true }).optional(),
    scheduledDateTo: z.string().datetime({ offset: true }).optional(),
    sortBy: z
      .enum(["createdAt", "scheduledDate", "totalAmount", "submittedAt"])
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

export const submitBatchSchema = z
  .object({
    comments: z.string().trim().max(500).optional(),
  })
  .strict();

export const approveBatchSchema = z
  .object({
    comments: z.string().trim().max(500).optional(),
  })
  .strict();

export const rejectBatchSchema = z
  .object({
    reason: z.string().trim().min(3).max(500),
    comments: z.string().trim().max(500).optional(),
  })
  .strict();

export type ReviewQueueQuery = z.infer<typeof reviewQueueQuerySchema>;
export type SubmitBatchInput = z.infer<typeof submitBatchSchema>;
export type ApproveBatchInput = z.infer<typeof approveBatchSchema>;
export type RejectBatchInput = z.infer<typeof rejectBatchSchema>;
