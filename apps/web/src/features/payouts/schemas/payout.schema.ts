import { z } from "zod";

export const createPayoutBatchSchema = z.object({
  periodLabel: z
    .string()
    .trim()
    .min(3, "Select or enter a payout period (e.g. December 2026)."),
  commissionIds: z
    .array(z.string().min(1))
    .min(1, "Select at least one eligible approved commission."),
  deductionRatePercent: z
    .number()
    .min(0, "Deduction rate cannot be negative.")
    .max(50, "Illustrative deduction rate cannot exceed 50%."),
  notes: z.string().trim().max(300).optional().or(z.literal("")),
});

export type CreatePayoutBatchValues = z.infer<typeof createPayoutBatchSchema>;

export const rejectionReasonSchema = z.object({
  reason: z
    .string()
    .trim()
    .min(5, "Provide a clear reason of at least 5 characters.")
    .max(300, "Reason must be 300 characters or fewer."),
});

export type RejectionReasonValues = z.infer<typeof rejectionReasonSchema>;
