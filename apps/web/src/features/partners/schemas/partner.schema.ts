import { z } from "zod";

export const partnerTypeSchema = z.enum([
  "strategic",
  "channel",
  "referral",
  "reseller",
]);

export const businessTypeSchema = z.enum([
  "corporation",
  "llc",
  "partnership",
  "sole_proprietorship",
]);

export const bankAccountTypeSchema = z.enum([
  "checking",
  "savings",
  "corporate_treasury",
]);

export const commissionTypeSchema = z.enum(["percentage", "fixed"]);

export const commissionStatusSchema = z.enum(["active", "inactive"]);

export const partnerPersonalSchema = z.object({
  firstName: z.string().trim().min(2, "First name is required."),
  lastName: z.string().trim().min(2, "Last name is required."),
  email: z.string().trim().email("Enter a valid business email."),
  phone: z.string().trim().min(7, "Phone number is required."),
  alternatePhone: z.string().trim().optional().or(z.literal("")),
});

export const partnerBusinessSchema = z.object({
  companyName: z.string().trim().min(2, "Company name is required."),
  partnerType: partnerTypeSchema,
  businessType: businessTypeSchema,
  registrationNumber: z
    .string()
    .trim()
    .min(3, "Registration number is required."),
  taxId: z.string().trim().min(3, "Tax Identification Number is required."),
  website: z
    .string()
    .trim()
    .url("Enter a valid URL (e.g. https://company.com).")
    .optional()
    .or(z.literal("")),
  addressLine1: z.string().trim().min(3, "Business address is required."),
  city: z.string().trim().min(2, "City is required."),
  state: z.string().trim().min(2, "State / Province is required."),
  postalCode: z.string().trim().min(3, "Postal code is required."),
  country: z.string().trim().min(2, "Country is required."),
});

export const partnerBankingSchema = z.object({
  accountHolderName: z
    .string()
    .trim()
    .min(2, "Account holder name is required."),
  bankName: z.string().trim().min(2, "Bank name is required."),
  accountNumber: z
    .string()
    .trim()
    .min(6, "Enter at least 6 characters for synthetic/demo account number.")
    .max(24, "Account number is too long."),
  ifscCode: z
    .string()
    .trim()
    .min(4, "Routing / IFSC code is required.")
    .max(20, "Routing / IFSC code is too long."),
  accountType: bankAccountTypeSchema,
});

export const partnerCommissionSchema = z
  .object({
    commissionType: commissionTypeSchema,
    commissionValue: z
      .number()
      .positive("Commission value must be greater than 0."),
    effectiveFrom: z.string().trim().min(1, "Effective start date is required."),
    effectiveUntil: z.string().trim().optional().or(z.literal("")),
    commissionStatus: commissionStatusSchema,
  })
  .refine(
    (data) =>
      data.commissionType !== "percentage" || data.commissionValue <= 100,
    {
      message: "Percentage commission cannot exceed 100%.",
      path: ["commissionValue"],
    }
  );

export const partnerDocumentsSchema = z.object({
  businessRegistrationDoc: z
    .string()
    .trim()
    .min(2, "Business Registration Certificate filename is required."),
  taxCertificateDoc: z
    .string()
    .trim()
    .min(2, "Tax Certificate filename is required."),
  identityProofDoc: z
    .string()
    .trim()
    .min(2, "Identity Proof filename is required."),
  addressProofDoc: z
    .string()
    .trim()
    .min(2, "Address Proof filename is required."),
  bankVerificationDoc: z
    .string()
    .trim()
    .min(2, "Bank Verification Document filename is required."),
});

export const partnerOnboardingSchema = partnerPersonalSchema
  .merge(partnerBusinessSchema)
  .merge(partnerBankingSchema)
  .merge(
    z.object({
      commissionType: commissionTypeSchema,
      commissionValue: z
        .number()
        .positive("Commission value must be greater than 0."),
      effectiveFrom: z.string().trim().min(1, "Effective start date is required."),
      effectiveUntil: z.string().trim().optional().or(z.literal("")),
      commissionStatus: commissionStatusSchema,
    })
  )
  .merge(partnerDocumentsSchema)
  .refine(
    (data) =>
      data.commissionType !== "percentage" || data.commissionValue <= 100,
    {
      message: "Percentage commission cannot exceed 100%.",
      path: ["commissionValue"],
    }
  );

export type PartnerOnboardingFormValues = z.infer<
  typeof partnerOnboardingSchema
>;

export const partnerEditSchema = partnerPersonalSchema.merge(
  partnerBusinessSchema
);

export type PartnerEditFormValues = z.infer<typeof partnerEditSchema>;

export const commissionRuleFormSchema = z
  .object({
    type: commissionTypeSchema,
    value: z.number().positive("Commission value must be greater than 0."),
    effectiveFrom: z.string().trim().min(1, "Effective start date is required."),
    effectiveUntil: z.string().trim().optional().or(z.literal("")),
    status: z.enum(["active", "inactive"]),
    notes: z.string().trim().max(300).optional().or(z.literal("")),
  })
  .refine((data) => data.type !== "percentage" || data.value <= 100, {
    message: "Percentage commission cannot exceed 100%.",
    path: ["value"],
  });

export type CommissionRuleFormValues = z.infer<typeof commissionRuleFormSchema>;
