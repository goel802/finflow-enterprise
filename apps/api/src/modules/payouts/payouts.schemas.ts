import { z } from "zod";
import {
  CommissionSourceType,
  PartnerCommissionStatus,
  PayoutPaymentMethod,
  PayoutProcessingAttemptStatus,
  PayoutReconciliationStatus,
  PayoutStatus,
} from "../../generated/prisma/enums.js";

const DECIMAL_REGEX = /^\d+(?:\.\d{1,4})?$/;
const CURRENCY_REGEX = /^[A-Z]{3}$/;

function compareDecimalStrings(a: string, b: string): bigint {
  const toMicro = (val: string): bigint => {
    const [intPart, fracPart = ""] = val.split(".");
    return BigInt(`${intPart}${fracPart.padEnd(4, "0")}`);
  };
  return toMicro(a) - toMicro(b);
}

export const payoutIdParamSchema = z.object({
  payoutId: z.string().uuid("Invalid payout ID"),
});

export const listPayoutsQuerySchema = z
  .object({
    page: z.coerce.number().int().min(1).default(1),
    limit: z.coerce.number().int().min(1).max(100).default(10),
    search: z.string().trim().max(150).optional(),
    status: z.nativeEnum(PayoutStatus).optional(),
    batchId: z.string().uuid("Invalid batchId").optional(),
    partnerId: z.string().uuid("Invalid partnerId").optional(),
    currency: z
      .string()
      .trim()
      .toUpperCase()
      .regex(CURRENCY_REGEX, "Invalid currency code")
      .optional(),
    paymentMethod: z.nativeEnum(PayoutPaymentMethod).optional(),
    processingStatus: z.nativeEnum(PayoutProcessingAttemptStatus).optional(),
    reconciliationStatus: z.nativeEnum(PayoutReconciliationStatus).optional(),
    hasRetryableFailure: z.enum(["true", "false"]).optional(),
    dateFrom: z.string().trim().min(1).optional(),
    dateTo: z.string().trim().min(1).optional(),
    scheduledDateFrom: z.string().datetime({ offset: true }).optional(),
    scheduledDateTo: z.string().datetime({ offset: true }).optional(),
    minAmount: z
      .string()
      .trim()
      .regex(DECIMAL_REGEX, "Invalid minAmount")
      .optional(),
    maxAmount: z
      .string()
      .trim()
      .regex(DECIMAL_REGEX, "Invalid maxAmount")
      .optional(),
    sortBy: z
      .enum([
        "createdAt",
        "updatedAt",
        "payoutReference",
        "netAmount",
        "grossAmount",
        "scheduledDate",
        "scheduledAt",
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
    if (
      q.minAmount &&
      q.maxAmount &&
      compareDecimalStrings(q.maxAmount, q.minAmount) < 0n
    ) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: "maxAmount must be greater than or equal to minAmount",
        path: ["maxAmount"],
      });
    }
  });

export const listPayoutItemsQuerySchema = z
  .object({
    page: z.coerce.number().int().min(1).default(1),
    limit: z.coerce.number().int().min(1).max(100).default(20),
    search: z.string().trim().max(150).optional(),
    commissionStatus: z.nativeEnum(PartnerCommissionStatus).optional(),
    sourceType: z.nativeEnum(CommissionSourceType).optional(),
    dateFrom: z.string().trim().min(1).optional(),
    dateTo: z.string().trim().min(1).optional(),
    minAmount: z
      .string()
      .trim()
      .regex(DECIMAL_REGEX, "Invalid minAmount")
      .optional(),
    maxAmount: z
      .string()
      .trim()
      .regex(DECIMAL_REGEX, "Invalid maxAmount")
      .optional(),
    sortBy: z
      .enum(["createdAt", "payableAmount", "commissionAmount"])
      .default("createdAt"),
    sortOrder: z.enum(["asc", "desc"]).default("asc"),
  })
  .strict();

export const updatePayoutSchema = z
  .object({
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

export const cancelPayoutSchema = z
  .object({
    reason: z.string().trim().min(3).max(500),
  })
  .strict();

export type ListPayoutsQuery = z.infer<typeof listPayoutsQuerySchema>;
export type ListPayoutItemsQuery = z.infer<typeof listPayoutItemsQuerySchema>;
export type UpdatePayoutInput = z.infer<typeof updatePayoutSchema>;
export type CancelPayoutInput = z.infer<typeof cancelPayoutSchema>;
