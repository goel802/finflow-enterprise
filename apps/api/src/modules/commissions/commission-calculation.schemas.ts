import { z } from "zod";
import { CommissionSourceType } from "../../generated/prisma/enums.js";

const DECIMAL_REGEX = /^\d+(?:\.\d{1,4})?$/;
const CURRENCY_REGEX = /^[A-Z]{3}$/;

export const calculateCommissionSchema = z
  .object({
    partnerId: z.string().uuid("Invalid partner ID"),
    commissionPlanId: z
      .string()
      .uuid("Invalid commission plan ID")
      .optional(),
    sourceType: z.nativeEnum(CommissionSourceType),
    sourceReferenceId: z.string().trim().min(1).max(128),
    sourceReferenceCode: z.string().trim().min(1).max(100).nullable().optional(),
    baseAmount: z
      .string()
      .trim()
      .regex(
        DECIMAL_REGEX,
        "baseAmount must be a non-negative decimal string with up to 4 decimal places",
      ),
    currency: z
      .string()
      .trim()
      .toUpperCase()
      .regex(CURRENCY_REGEX, "Currency must be a 3-letter ISO-4217 code")
      .default("INR"),
    earnedAt: z.string().datetime({ offset: true }),
  })
  .strict();

export type CalculateCommissionInput = z.infer<typeof calculateCommissionSchema>;
