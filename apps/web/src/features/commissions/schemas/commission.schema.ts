import { z } from "zod";

export const commissionTypeSchema = z.enum(["percentage", "fixed"]);

export const commissionRuleStatusSchema = z.enum([
  "draft",
  "scheduled",
  "active",
  "expired",
  "inactive",
]);

export const commissionPartnerTierSchema = z.enum([
  "strategic",
  "channel",
  "referral",
  "reseller",
]);

export const commissionRuleFormSchema = z
  .object({
    name: z
      .string()
      .trim()
      .min(3, "Rule name must be at least 3 characters.")
      .max(100, "Rule name is too long."),
    description: z
      .string()
      .trim()
      .min(5, "Description is required.")
      .max(400, "Description must be 400 characters or fewer."),
    partnerId: z.string().trim().optional().or(z.literal("")),
    partnerName: z.string().trim().min(2, "Partner or scope name is required."),
    partnerType: commissionPartnerTierSchema,
    commissionType: commissionTypeSchema,
    commissionValue: z
      .number()
      .positive("Commission value must be greater than 0."),
    minTransactionAmount: z
      .number()
      .nonnegative("Minimum amount cannot be negative.")
      .optional(),
    maxTransactionAmount: z
      .number()
      .positive("Maximum amount must be greater than 0.")
      .optional(),
    effectiveFrom: z.string().trim().min(1, "Effective start date is required."),
    effectiveUntil: z.string().trim().optional().or(z.literal("")),
    status: commissionRuleStatusSchema,
    changeNote: z.string().trim().max(300).optional().or(z.literal("")),
  })
  .refine(
    (data) => data.commissionType !== "percentage" || data.commissionValue <= 100,
    {
      message: "Percentage commission cannot exceed 100%.",
      path: ["commissionValue"],
    }
  )
  .refine(
    (data) =>
      !data.effectiveUntil ||
      data.effectiveUntil >= data.effectiveFrom,
    {
      message: "Effective until date cannot be earlier than effective from date.",
      path: ["effectiveUntil"],
    }
  )
  .refine(
    (data) =>
      data.minTransactionAmount === undefined ||
      data.maxTransactionAmount === undefined ||
      data.minTransactionAmount <= data.maxTransactionAmount,
    {
      message: "Minimum transaction amount cannot exceed maximum transaction amount.",
      path: ["minTransactionAmount"],
    }
  );

export type CommissionRuleFormValues = z.infer<typeof commissionRuleFormSchema>;
