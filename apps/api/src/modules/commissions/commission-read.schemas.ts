import { z } from "zod";
import {
  CommissionActivityType,
  CommissionCalculationType,
  CommissionSourceType,
  PartnerCommissionStatus,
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

export const listCommissionsQuerySchema = z
  .object({
    page: z.coerce.number().int().min(1).default(1),
    limit: z.coerce.number().int().min(1).max(100).default(10),
    search: z.string().trim().max(150).optional(),
    partnerId: z.string().uuid("Invalid partnerId").optional(),
    commissionPlanId: z.string().uuid("Invalid commissionPlanId").optional(),
    status: z.nativeEnum(PartnerCommissionStatus).optional(),
    calculationType: z.nativeEnum(CommissionCalculationType).optional(),
    sourceType: z.nativeEnum(CommissionSourceType).optional(),
    currency: z
      .string()
      .trim()
      .toUpperCase()
      .regex(CURRENCY_REGEX, "Invalid currency code")
      .optional(),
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
    startDate: z.string().datetime({ offset: true }).optional(),
    endDate: z.string().datetime({ offset: true }).optional(),
    sortBy: z
      .enum([
        "createdAt",
        "updatedAt",
        "earnedAt",
        "commissionAmount",
        "baseAmount",
        "commissionReference",
        "status",
      ])
      .default("earnedAt"),
    sortOrder: z.enum(["asc", "desc"]).default("desc"),
  })
  .strict()
  .superRefine((q, ctx) => {
    if (q.startDate && q.endDate) {
      if (new Date(q.endDate).getTime() < new Date(q.startDate).getTime()) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          message: "endDate must be on or after startDate",
          path: ["endDate"],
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

export const commissionSummaryQuerySchema = z
  .object({
    startDate: z.string().datetime({ offset: true }).optional(),
    endDate: z.string().datetime({ offset: true }).optional(),
    partnerId: z.string().uuid("Invalid partnerId").optional(),
    currency: z
      .string()
      .trim()
      .toUpperCase()
      .regex(CURRENCY_REGEX, "Invalid currency code")
      .optional(),
  })
  .strict()
  .superRefine((q, ctx) => {
    if (q.startDate && q.endDate) {
      if (new Date(q.endDate).getTime() < new Date(q.startDate).getTime()) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          message: "endDate must be on or after startDate",
          path: ["endDate"],
        });
      }
    }
  });

export const listCommissionHistoryQuerySchema = z
  .object({
    page: z.coerce.number().int().min(1).default(1),
    limit: z.coerce.number().int().min(1).max(100).default(20),
    sortOrder: z.enum(["asc", "desc"]).default("desc"),
  })
  .strict();

export const listCommissionActivitiesQuerySchema = z
  .object({
    page: z.coerce.number().int().min(1).default(1),
    limit: z.coerce.number().int().min(1).max(100).default(20),
    activityType: z.nativeEnum(CommissionActivityType).optional(),
    sortOrder: z.enum(["asc", "desc"]).default("desc"),
  })
  .strict();

export type ListCommissionsQuery = z.infer<typeof listCommissionsQuerySchema>;
export type CommissionSummaryQuery = z.infer<
  typeof commissionSummaryQuerySchema
>;
export type ListCommissionHistoryQuery = z.infer<
  typeof listCommissionHistoryQuerySchema
>;
export type ListCommissionActivitiesQuery = z.infer<
  typeof listCommissionActivitiesQuerySchema
>;
