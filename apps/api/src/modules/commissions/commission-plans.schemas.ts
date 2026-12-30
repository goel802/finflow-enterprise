import { z } from "zod";
import {
  CommissionCalculationType,
  CommissionPlanStatus,
  CommissionSourceType,
} from "../../generated/prisma/enums.js";

const DECIMAL_REGEX = /^\d+(?:\.\d{1,4})?$/;
const CURRENCY_REGEX = /^[A-Z]{3}$/;

export const planIdParamSchema = z.object({
  planId: z.string().uuid("Invalid commission plan ID"),
});

export const planRuleParamsSchema = z.object({
  planId: z.string().uuid("Invalid commission plan ID"),
  ruleId: z.string().uuid("Invalid commission rule ID"),
});

const decimalStringSchema = z
  .string()
  .trim()
  .regex(
    DECIMAL_REGEX,
    "Must be a non-negative decimal string with up to 4 decimal places",
  );

function compareDecimalStrings(a: string, b: string): bigint {
  const toMicro = (val: string): bigint => {
    const [intPart, fracPart = ""] = val.split(".");
    const paddedFrac = fracPart.padEnd(4, "0");
    return BigInt(`${intPart}${paddedFrac}`);
  };
  return toMicro(a) - toMicro(b);
}

export const commissionTierSchema = z
  .object({
    minAmount: decimalStringSchema,
    maxAmount: decimalStringSchema.nullable(),
    rate: decimalStringSchema.refine(
      (val) => compareDecimalStrings(val, "100.0000") <= 0n,
      "Tier rate cannot exceed 100%",
    ),
  })
  .strict()
  .superRefine((tier, ctx) => {
    if (
      tier.maxAmount !== null &&
      compareDecimalStrings(tier.maxAmount, tier.minAmount) <= 0n
    ) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: "Tier maxAmount must be greater than minAmount",
        path: ["maxAmount"],
      });
    }
  });

export const commissionRuleConditionsSchema = z
  .object({
    currency: z
      .string()
      .trim()
      .toUpperCase()
      .regex(CURRENCY_REGEX, "Currency must be a 3-letter ISO-4217 code")
      .optional(),
    sourceTypes: z
      .array(z.nativeEnum(CommissionSourceType))
      .min(1)
      .max(6)
      .optional(),
    tiers: z.array(commissionTierSchema).min(1).max(25).optional(),
  })
  .strict()
  .superRefine((conditions, ctx) => {
    if (!conditions.tiers || conditions.tiers.length <= 1) {
      return;
    }

    for (let i = 0; i < conditions.tiers.length - 1; i += 1) {
      const current = conditions.tiers[i]!;
      const next = conditions.tiers[i + 1]!;

      if (current.maxAmount === null) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          message: "Only the final tier may have maxAmount set to null",
          path: ["tiers", i, "maxAmount"],
        });
        continue;
      }

      if (compareDecimalStrings(next.minAmount, current.maxAmount) <= 0n) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          message:
            "Tiers must be strictly ordered and non-overlapping (next minAmount must exceed previous maxAmount)",
          path: ["tiers", i + 1, "minAmount"],
        });
      }
    }
  });

export const createCommissionPlanSchema = z
  .object({
    name: z.string().trim().min(2).max(150),
    description: z.string().trim().max(2000).nullable().optional(),
    effectiveFrom: z.string().datetime({ offset: true }),
    effectiveTo: z.string().datetime({ offset: true }).nullable().optional(),
  })
  .strict()
  .superRefine((data, ctx) => {
    if (data.effectiveTo) {
      const from = new Date(data.effectiveFrom);
      const to = new Date(data.effectiveTo);
      if (to.getTime() < from.getTime()) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          message: "effectiveTo must be on or after effectiveFrom",
          path: ["effectiveTo"],
        });
      }
    }
  });

export const updateCommissionPlanSchema = z
  .object({
    name: z.string().trim().min(2).max(150).optional(),
    description: z.string().trim().max(2000).nullable().optional(),
    effectiveFrom: z.string().datetime({ offset: true }).optional(),
    effectiveTo: z.string().datetime({ offset: true }).nullable().optional(),
  })
  .strict()
  .superRefine((data, ctx) => {
    if (Object.keys(data).length === 0) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: "At least one updatable field must be provided",
      });
    }
    if (data.effectiveFrom && data.effectiveTo) {
      const from = new Date(data.effectiveFrom);
      const to = new Date(data.effectiveTo);
      if (to.getTime() < from.getTime()) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          message: "effectiveTo must be on or after effectiveFrom",
          path: ["effectiveTo"],
        });
      }
    }
  });

export const updateCommissionPlanStatusSchema = z
  .object({
    status: z.nativeEnum(CommissionPlanStatus),
  })
  .strict();

export const listCommissionPlansQuerySchema = z
  .object({
    page: z.coerce.number().int().min(1).default(1),
    limit: z.coerce.number().int().min(1).max(100).default(10),
    search: z.string().trim().max(150).optional(),
    status: z.nativeEnum(CommissionPlanStatus).optional(),
    effectiveFrom: z.string().datetime({ offset: true }).optional(),
    effectiveTo: z.string().datetime({ offset: true }).optional(),
    includeArchived: z
      .enum(["true", "false"])
      .transform((v) => v === "true")
      .optional(),
    sortBy: z
      .enum([
        "createdAt",
        "updatedAt",
        "planCode",
        "name",
        "effectiveFrom",
        "status",
      ])
      .default("createdAt"),
    sortOrder: z.enum(["asc", "desc"]).default("desc"),
  })
  .strict()
  .superRefine((query, ctx) => {
    if (query.effectiveFrom && query.effectiveTo) {
      const from = new Date(query.effectiveFrom);
      const to = new Date(query.effectiveTo);
      if (to.getTime() < from.getTime()) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          message: "effectiveTo must be on or after effectiveFrom",
          path: ["effectiveTo"],
        });
      }
    }
  });

export const createCommissionRuleSchema = z
  .object({
    name: z.string().trim().min(2).max(150),
    description: z.string().trim().max(2000).nullable().optional(),
    calculationType: z.nativeEnum(CommissionCalculationType),
    commissionValue: decimalStringSchema.optional(),
    minimumAmount: decimalStringSchema.nullable().optional(),
    maximumAmount: decimalStringSchema.nullable().optional(),
    priority: z.coerce.number().int().min(1).max(10000).default(100),
    conditions: commissionRuleConditionsSchema.nullable().optional(),
  })
  .strict()
  .superRefine((data, ctx) => {
    if (
      data.calculationType === "FIXED_AMOUNT" ||
      data.calculationType === "PERCENTAGE"
    ) {
      if (!data.commissionValue) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          message: `commissionValue is required for ${data.calculationType} rules`,
          path: ["commissionValue"],
        });
      } else if (
        data.calculationType === "PERCENTAGE" &&
        compareDecimalStrings(data.commissionValue, "100.0000") > 0n
      ) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          message: "Percentage commissionValue cannot exceed 100.0000",
          path: ["commissionValue"],
        });
      }
    }

    if (data.calculationType === "TIERED") {
      if (!data.conditions?.tiers || data.conditions.tiers.length === 0) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          message: "TIERED rules require conditions.tiers with at least one tier",
          path: ["conditions", "tiers"],
        });
      }
    }

    if (
      data.minimumAmount !== undefined &&
      data.minimumAmount !== null &&
      data.maximumAmount !== undefined &&
      data.maximumAmount !== null &&
      compareDecimalStrings(data.maximumAmount, data.minimumAmount) < 0n
    ) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: "maximumAmount must be greater than or equal to minimumAmount",
        path: ["maximumAmount"],
      });
    }
  });

export const updateCommissionRuleSchema = z
  .object({
    name: z.string().trim().min(2).max(150).optional(),
    description: z.string().trim().max(2000).nullable().optional(),
    calculationType: z.nativeEnum(CommissionCalculationType).optional(),
    commissionValue: decimalStringSchema.optional(),
    minimumAmount: decimalStringSchema.nullable().optional(),
    maximumAmount: decimalStringSchema.nullable().optional(),
    priority: z.coerce.number().int().min(1).max(10000).optional(),
    conditions: commissionRuleConditionsSchema.nullable().optional(),
  })
  .strict()
  .superRefine((data, ctx) => {
    if (Object.keys(data).length === 0) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: "At least one updatable field must be provided",
      });
    }

    if (
      data.calculationType === "PERCENTAGE" &&
      data.commissionValue &&
      compareDecimalStrings(data.commissionValue, "100.0000") > 0n
    ) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: "Percentage commissionValue cannot exceed 100.0000",
        path: ["commissionValue"],
      });
    }

    if (
      data.calculationType === "TIERED" &&
      data.conditions !== undefined &&
      (!data.conditions?.tiers || data.conditions.tiers.length === 0)
    ) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: "TIERED rules require conditions.tiers with at least one tier",
        path: ["conditions", "tiers"],
      });
    }

    if (
      data.minimumAmount !== undefined &&
      data.minimumAmount !== null &&
      data.maximumAmount !== undefined &&
      data.maximumAmount !== null &&
      compareDecimalStrings(data.maximumAmount, data.minimumAmount) < 0n
    ) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: "maximumAmount must be greater than or equal to minimumAmount",
        path: ["maximumAmount"],
      });
    }
  });

export const updateCommissionRuleStatusSchema = z
  .object({
    isActive: z.boolean(),
  })
  .strict();

export type CreateCommissionPlanInput = z.infer<
  typeof createCommissionPlanSchema
>;
export type UpdateCommissionPlanInput = z.infer<
  typeof updateCommissionPlanSchema
>;
export type UpdateCommissionPlanStatusInput = z.infer<
  typeof updateCommissionPlanStatusSchema
>;
export type ListCommissionPlansQuery = z.infer<
  typeof listCommissionPlansQuerySchema
>;
export type CreateCommissionRuleInput = z.infer<
  typeof createCommissionRuleSchema
>;
export type UpdateCommissionRuleInput = z.infer<
  typeof updateCommissionRuleSchema
>;
export type UpdateCommissionRuleStatusInput = z.infer<
  typeof updateCommissionRuleStatusSchema
>;
