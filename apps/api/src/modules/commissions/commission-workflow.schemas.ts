import { z } from "zod";
import { CommissionAdjustmentType } from "../../generated/prisma/enums.js";

const DECIMAL_REGEX = /^\d+(?:\.\d{1,4})?$/;

export const commissionIdParamSchema = z.object({
  commissionId: z.string().uuid("Invalid commission ID"),
});

export const commissionAdjustmentParamsSchema = z.object({
  commissionId: z.string().uuid("Invalid commission ID"),
  adjustmentId: z.string().uuid("Invalid adjustment ID"),
});

export const listPendingReviewQuerySchema = z
  .object({
    page: z.coerce.number().int().min(1).default(1),
    limit: z.coerce.number().int().min(1).max(100).default(10),
    partnerId: z.string().uuid("Invalid partner ID").optional(),
    sortOrder: z.enum(["asc", "desc"]).default("asc"),
  })
  .strict();

export const reviewDecisionSchema = z
  .object({
    decision: z.enum(["APPROVE", "REJECT", "HOLD"]),
    reason: z.string().trim().min(3).max(500).optional(),
    remarks: z.string().trim().max(500).optional(),
  })
  .strict()
  .superRefine((data, ctx) => {
    if (
      (data.decision === "REJECT" || data.decision === "HOLD") &&
      (!data.reason || data.reason.trim().length < 3)
    ) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: `reason is required for ${data.decision} decision`,
        path: ["reason"],
      });
    }
  });

export const approveCommissionSchema = z
  .object({
    remarks: z.string().trim().max(500).optional(),
  })
  .strict();

export const rejectCommissionSchema = z
  .object({
    reason: z.string().trim().min(3).max(500),
    remarks: z.string().trim().max(500).optional(),
  })
  .strict();

export const holdCommissionSchema = z
  .object({
    reason: z.string().trim().min(3).max(500),
  })
  .strict();

export const releaseHoldCommissionSchema = z
  .object({
    remarks: z.string().trim().max(500).optional(),
  })
  .strict();

export const createCommissionAdjustmentSchema = z
  .object({
    adjustmentType: z.nativeEnum(CommissionAdjustmentType),
    amount: z
      .string()
      .trim()
      .regex(
        DECIMAL_REGEX,
        "amount must be a positive decimal string with up to 4 decimal places",
      ),
    reason: z.string().trim().min(3).max(500),
  })
  .strict();

export const approveAdjustmentSchema = z
  .object({
    remarks: z.string().trim().max(500).optional(),
  })
  .strict();

export const rejectAdjustmentSchema = z
  .object({
    reason: z.string().trim().min(3).max(500),
  })
  .strict();

export type ListPendingReviewQuery = z.infer<typeof listPendingReviewQuerySchema>;
export type ReviewDecisionInput = z.infer<typeof reviewDecisionSchema>;
export type ApproveCommissionInput = z.infer<typeof approveCommissionSchema>;
export type RejectCommissionInput = z.infer<typeof rejectCommissionSchema>;
export type HoldCommissionInput = z.infer<typeof holdCommissionSchema>;
export type ReleaseHoldCommissionInput = z.infer<
  typeof releaseHoldCommissionSchema
>;
export type CreateCommissionAdjustmentInput = z.infer<
  typeof createCommissionAdjustmentSchema
>;
export type ApproveAdjustmentInput = z.infer<typeof approveAdjustmentSchema>;
export type RejectAdjustmentInput = z.infer<typeof rejectAdjustmentSchema>;
