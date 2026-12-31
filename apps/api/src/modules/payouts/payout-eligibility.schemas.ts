import { z } from "zod";

const DECIMAL_REGEX = /^\d+(?:\.\d{1,4})?$/;
const CURRENCY_REGEX = /^[A-Z]{3}$/;

function compareDecimalStrings(a: string, b: string): bigint {
  const toMicro = (val: string): bigint => {
    const [intPart, fracPart = ""] = val.split(".");
    return BigInt(`${intPart}${fracPart.padEnd(4, "0")}`);
  };
  return toMicro(a) - toMicro(b);
}

export const eligibleCommissionIdParamSchema = z.object({
  commissionId: z.string().uuid("Invalid commission ID"),
});

export const listEligibleCommissionsQuerySchema = z
  .object({
    page: z.coerce.number().int().min(1).default(1),
    limit: z.coerce.number().int().min(1).max(100).default(10),
    search: z.string().trim().max(150).optional(),
    partnerId: z.string().uuid("Invalid partnerId").optional(),
    commissionPlanId: z.string().uuid("Invalid commissionPlanId").optional(),
    currency: z
      .string()
      .trim()
      .toUpperCase()
      .regex(CURRENCY_REGEX, "Invalid currency code")
      .optional(),
    dateFrom: z.string().datetime({ offset: true }).optional(),
    dateTo: z.string().datetime({ offset: true }).optional(),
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
        "earnedAt",
        "approvedAt",
        "commissionAmount",
        "commissionReference",
        "createdAt",
      ])
      .default("earnedAt"),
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

export const eligibilitySelectionSchema = z
  .object({
    commissionIds: z
      .array(z.string().uuid("Invalid commission ID"))
      .min(1, "At least one commissionId is required")
      .max(200, "Maximum 200 commissions per selection")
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

export type ListEligibleCommissionsQuery = z.infer<
  typeof listEligibleCommissionsQuerySchema
>;
export type EligibilitySelectionInput = z.infer<
  typeof eligibilitySelectionSchema
>;
