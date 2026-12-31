import { z } from "zod";
import { PayoutActivityType } from "../../generated/prisma/enums.js";

const CURRENCY_REGEX = /^[A-Z]{3}$/;

export const payoutHistoryQuerySchema = z
  .object({
    page: z.coerce.number().int().min(1).default(1),
    limit: z.coerce.number().int().min(1).max(100).default(50),
    sortOrder: z.enum(["asc", "desc"]).default("asc"),
  })
  .strict();

export const payoutActivitiesQuerySchema = z
  .object({
    page: z.coerce.number().int().min(1).default(1),
    limit: z.coerce.number().int().min(1).max(100).default(20),
    activityType: z.nativeEnum(PayoutActivityType).optional(),
    dateFrom: z.string().trim().min(1).optional(),
    dateTo: z.string().trim().min(1).optional(),
    sortOrder: z.enum(["asc", "desc"]).default("desc"),
  })
  .strict();

export const payoutSummaryQuerySchema = z
  .object({
    dateFrom: z.string().trim().min(1).optional(),
    dateTo: z.string().trim().min(1).optional(),
    currency: z
      .string()
      .trim()
      .toUpperCase()
      .regex(CURRENCY_REGEX, "Invalid currency code")
      .optional(),
  })
  .strict();

export type PayoutHistoryQuery = z.infer<typeof payoutHistoryQuerySchema>;
export type PayoutActivitiesQuery = z.infer<typeof payoutActivitiesQuerySchema>;
export type PayoutSummaryQuery = z.infer<typeof payoutSummaryQuerySchema>;
