import { z } from "zod";

const PHONE_REGEX = /^\+?[0-9\s\-().]{7,20}$/;

const optionalTrimmedString = (maxLength: number) =>
  z
    .string()
    .trim()
    .max(maxLength)
    .transform((val) => (val.length === 0 ? null : val))
    .nullable()
    .optional();

const optionalEmailSchema = z
  .union([
    z.literal("").transform(() => null),
    z
      .string()
      .trim()
      .max(320, "Email must be at most 320 characters")
      .email("Invalid email address")
      .transform((val) => val.toLowerCase()),
  ])
  .nullable()
  .optional();

const optionalPhoneSchema = z
  .union([
    z.literal("").transform(() => null),
    z
      .string()
      .trim()
      .max(40, "Phone number must be at most 40 characters")
      .regex(PHONE_REGEX, "Invalid phone number format"),
  ])
  .nullable()
  .optional();

export const createPartnerAddressSchema = z
  .object({
    addressType: z.enum([
      "REGISTERED",
      "BUSINESS",
      "BILLING",
      "SHIPPING",
      "OTHER",
    ]),
    addressLine1: z
      .string()
      .trim()
      .min(1, "Address line 1 is required")
      .max(255, "Address line 1 must be at most 255 characters"),
    addressLine2: optionalTrimmedString(255),
    city: z
      .string()
      .trim()
      .min(1, "City is required")
      .max(120, "City must be at most 120 characters"),
    state: optionalTrimmedString(120),
    postalCode: optionalTrimmedString(30),
    country: z
      .string()
      .trim()
      .min(1, "Country is required")
      .max(100, "Country must be at most 100 characters"),
    isDefault: z.boolean().optional().default(false),
  })
  .strict();

export const createPartnerContactSchema = z
  .object({
    firstName: z
      .string()
      .trim()
      .min(1, "Contact first name is required")
      .max(100, "Contact first name must be at most 100 characters"),
    lastName: z
      .string()
      .trim()
      .min(1, "Contact last name is required")
      .max(100, "Contact last name must be at most 100 characters"),
    email: optionalEmailSchema,
    phone: optionalPhoneSchema,
    designation: optionalTrimmedString(120),
    isPrimary: z.boolean().optional().default(false),
  })
  .strict();

export const createPartnerSchema = z
  .object({
    partnerType: z.enum(["INDIVIDUAL", "BUSINESS"]),
    firstName: optionalTrimmedString(100),
    lastName: optionalTrimmedString(100),
    businessName: optionalTrimmedString(200),
    email: optionalEmailSchema,
    phone: optionalPhoneSchema,
    taxId: optionalTrimmedString(64),
    registrationNumber: optionalTrimmedString(100),
    notes: optionalTrimmedString(5000),
    addresses: z.array(createPartnerAddressSchema).max(20).optional().default([]),
    contacts: z.array(createPartnerContactSchema).max(20).optional().default([]),
  })
  .strict()
  .superRefine((data, ctx) => {
    if (data.partnerType === "INDIVIDUAL") {
      if (!data.firstName || data.firstName.trim().length === 0) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ["firstName"],
          message: "firstName is required for INDIVIDUAL partners",
        });
      }
      if (!data.lastName || data.lastName.trim().length === 0) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ["lastName"],
          message: "lastName is required for INDIVIDUAL partners",
        });
      }
    }

    if (data.partnerType === "BUSINESS") {
      if (!data.businessName || data.businessName.trim().length === 0) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ["businessName"],
          message: "businessName is required for BUSINESS partners",
        });
      }
    }

    const defaultAddressCount = data.addresses.filter((a) => a.isDefault).length;
    if (defaultAddressCount > 1) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["addresses"],
        message: "At most one address can be marked as default",
      });
    }

    const primaryContactCount = data.contacts.filter((c) => c.isPrimary).length;
    if (primaryContactCount > 1) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["contacts"],
        message: "At most one contact can be marked as primary",
      });
    }
  });

export type CreatePartnerInput = z.infer<typeof createPartnerSchema>;
export type CreatePartnerAddressInput = z.infer<typeof createPartnerAddressSchema>;
export type CreatePartnerContactInput = z.infer<typeof createPartnerContactSchema>;

const DATE_ONLY_REGEX = /^\d{4}-\d{2}-\d{2}$/;

function parseDateBoundary(
  value: string,
  boundary: "start" | "end",
): Date | null {
  const trimmed = value.trim();
  if (DATE_ONLY_REGEX.test(trimmed)) {
    const iso =
      boundary === "start"
        ? `${trimmed}T00:00:00.000Z`
        : `${trimmed}T23:59:59.999Z`;
    const parsed = new Date(iso);
    return Number.isNaN(parsed.getTime()) ? null : parsed;
  }

  const parsed = new Date(trimmed);
  return Number.isNaN(parsed.getTime()) ? null : parsed;
}

export const PARTNER_SORT_FIELDS = [
  "createdAt",
  "updatedAt",
  "partnerCode",
  "firstName",
  "lastName",
  "businessName",
  "status",
  "verificationStatus",
] as const;

export const listPartnersQuerySchema = z
  .object({
    page: z.coerce.number().int().min(1).default(1),
    limit: z.coerce.number().int().min(1).max(100).default(10),
    search: z
      .string()
      .trim()
      .max(100, "Search query must be at most 100 characters")
      .transform((val) => (val.length === 0 ? undefined : val))
      .optional(),
    partnerType: z.enum(["INDIVIDUAL", "BUSINESS"]).optional(),
    status: z
      .enum(["DRAFT", "PENDING", "ACTIVE", "INACTIVE", "SUSPENDED", "ARCHIVED"])
      .optional(),
    verificationStatus: z
      .enum([
        "PENDING",
        "IN_REVIEW",
        "VERIFIED",
        "REJECTED",
        "RESUBMISSION_REQUIRED",
      ])
      .optional(),
    startDate: z
      .string()
      .trim()
      .min(1)
      .transform((val, ctx) => {
        const parsed = parseDateBoundary(val, "start");
        if (!parsed) {
          ctx.addIssue({
            code: z.ZodIssueCode.custom,
            message: "Invalid startDate",
          });
          return z.NEVER;
        }
        return parsed;
      })
      .optional(),
    endDate: z
      .string()
      .trim()
      .min(1)
      .transform((val, ctx) => {
        const parsed = parseDateBoundary(val, "end");
        if (!parsed) {
          ctx.addIssue({
            code: z.ZodIssueCode.custom,
            message: "Invalid endDate",
          });
          return z.NEVER;
        }
        return parsed;
      })
      .optional(),
    sortBy: z.enum(PARTNER_SORT_FIELDS).default("createdAt"),
    sortOrder: z.enum(["asc", "desc"]).default("desc"),
  })
  .strict()
  .superRefine((data, ctx) => {
    if (
      data.startDate &&
      data.endDate &&
      data.startDate.getTime() > data.endDate.getTime()
    ) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["startDate"],
        message: "startDate must be less than or equal to endDate",
      });
    }
  });

export type ListPartnersQuery = z.infer<typeof listPartnersQuerySchema>;

export const partnerIdParamSchema = z
  .object({
    partnerId: z.string().trim().uuid("Invalid partner ID"),
  })
  .strict();

export type PartnerIdParam = z.infer<typeof partnerIdParamSchema>;

export const updatePartnerSchema = z
  .object({
    firstName: optionalTrimmedString(100),
    lastName: optionalTrimmedString(100),
    businessName: optionalTrimmedString(200),
    email: optionalEmailSchema,
    phone: optionalPhoneSchema,
    taxId: optionalTrimmedString(64),
    registrationNumber: optionalTrimmedString(100),
    notes: optionalTrimmedString(5000),
  })
  .strict()
  .refine((data) => Object.keys(data).length > 0, {
    message: "At least one updatable field must be provided",
  });

export const updatePartnerStatusSchema = z
  .object({
    status: z.enum(["ACTIVE", "INACTIVE", "SUSPENDED"]),
  })
  .strict();

export type UpdatePartnerInput = z.infer<typeof updatePartnerSchema>;
export type UpdatePartnerStatusInput = z.infer<typeof updatePartnerStatusSchema>;

export const partnerAddressIdParamSchema = z
  .object({
    partnerId: z.string().trim().uuid("Invalid partner ID"),
    addressId: z.string().trim().uuid("Invalid address ID"),
  })
  .strict();

export const partnerContactIdParamSchema = z
  .object({
    partnerId: z.string().trim().uuid("Invalid partner ID"),
    contactId: z.string().trim().uuid("Invalid contact ID"),
  })
  .strict();

export const updatePartnerAddressSchema = z
  .object({
    addressType: z
      .enum(["REGISTERED", "BUSINESS", "BILLING", "SHIPPING", "OTHER"])
      .optional(),
    addressLine1: z
      .string()
      .trim()
      .min(1, "Address line 1 is required")
      .max(255, "Address line 1 must be at most 255 characters")
      .optional(),
    addressLine2: optionalTrimmedString(255),
    city: z
      .string()
      .trim()
      .min(1, "City is required")
      .max(120, "City must be at most 120 characters")
      .optional(),
    state: optionalTrimmedString(120),
    postalCode: optionalTrimmedString(30),
    country: z
      .string()
      .trim()
      .min(1, "Country is required")
      .max(100, "Country must be at most 100 characters")
      .optional(),
    isDefault: z.boolean().optional(),
  })
  .strict()
  .refine((data) => Object.keys(data).length > 0, {
    message: "At least one address field must be provided",
  });

export const updatePartnerContactSchema = z
  .object({
    firstName: z
      .string()
      .trim()
      .min(1, "Contact first name is required")
      .max(100, "Contact first name must be at most 100 characters")
      .optional(),
    lastName: z
      .string()
      .trim()
      .min(1, "Contact last name is required")
      .max(100, "Contact last name must be at most 100 characters")
      .optional(),
    email: optionalEmailSchema,
    phone: optionalPhoneSchema,
    designation: optionalTrimmedString(120),
    isPrimary: z.boolean().optional(),
  })
  .strict()
  .refine((data) => Object.keys(data).length > 0, {
    message: "At least one contact field must be provided",
  });

export type UpdatePartnerAddressInput = z.infer<typeof updatePartnerAddressSchema>;
export type UpdatePartnerContactInput = z.infer<typeof updatePartnerContactSchema>;

export const PARTNER_DOCUMENT_TYPES = [
  "IDENTITY_PROOF",
  "TAX_CERTIFICATE",
  "BUSINESS_REGISTRATION",
  "BANK_PROOF",
  "ADDRESS_PROOF",
  "AGREEMENT",
  "OTHER",
] as const;

export const ALLOWED_PARTNER_DOCUMENT_MIMES = [
  "application/pdf",
  "image/jpeg",
  "image/png",
  "image/webp",
] as const;

export const MAX_PARTNER_DOCUMENT_SIZE_BYTES = 10 * 1024 * 1024;

export const partnerDocumentIdParamSchema = z
  .object({
    partnerId: z.string().trim().uuid("Invalid partner ID"),
    documentId: z.string().trim().uuid("Invalid document ID"),
  })
  .strict();

export const registerPartnerDocumentSchema = z
  .object({
    documentType: z.enum(PARTNER_DOCUMENT_TYPES),
    name: z
      .string()
      .trim()
      .min(1, "Document name is required")
      .max(200, "Document name must be at most 200 characters"),
    mimeType: z.enum(ALLOWED_PARTNER_DOCUMENT_MIMES),
    fileSize: z
      .number()
      .int()
      .min(1, "File size must be positive")
      .max(
        MAX_PARTNER_DOCUMENT_SIZE_BYTES,
        "File size must not exceed 10 MB",
      ),
  })
  .strict();

export const updatePartnerDocumentMetadataSchema = z
  .object({
    documentType: z.enum(PARTNER_DOCUMENT_TYPES).optional(),
    name: z
      .string()
      .trim()
      .min(1, "Document name is required")
      .max(200, "Document name must be at most 200 characters")
      .optional(),
  })
  .strict()
  .refine((data) => Object.keys(data).length > 0, {
    message: "At least one updatable document field must be provided",
  });

export const reviewPartnerDocumentSchema = z
  .object({
    status: z.enum([
      "IN_REVIEW",
      "VERIFIED",
      "REJECTED",
      "PENDING",
      "RESUBMISSION_REQUIRED",
    ]),
    rejectionReason: optionalTrimmedString(500),
  })
  .strict()
  .superRefine((data, ctx) => {
    if (
      data.status === "REJECTED" &&
      (!data.rejectionReason || data.rejectionReason.trim().length === 0)
    ) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["rejectionReason"],
        message: "rejectionReason is required when rejecting a document",
      });
    }
  });

export const submitPartnerVerificationSchema = z
  .object({
    remarks: optionalTrimmedString(2000),
  })
  .strict()
  .optional()
  .default({});

export const reviewPartnerVerificationSchema = z
  .object({
    decision: z.enum(["VERIFIED", "REJECTED"]),
    rejectionReason: optionalTrimmedString(500),
    remarks: optionalTrimmedString(2000),
  })
  .strict()
  .superRefine((data, ctx) => {
    if (
      data.decision === "REJECTED" &&
      (!data.rejectionReason || data.rejectionReason.trim().length === 0)
    ) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["rejectionReason"],
        message: "rejectionReason is required when rejecting verification",
      });
    }
  });

export type RegisterPartnerDocumentInput = z.infer<
  typeof registerPartnerDocumentSchema
>;
export type UpdatePartnerDocumentMetadataInput = z.infer<
  typeof updatePartnerDocumentMetadataSchema
>;
export type ReviewPartnerDocumentInput = z.infer<
  typeof reviewPartnerDocumentSchema
>;
export type SubmitPartnerVerificationInput = z.infer<
  typeof submitPartnerVerificationSchema
>;
export type ReviewPartnerVerificationInput = z.infer<
  typeof reviewPartnerVerificationSchema
>;

const IFSC_REGEX = /^[A-Z]{4}0[A-Z0-9]{6}$/;
const ACCOUNT_NUMBER_REGEX = /^\d{9,18}$/;

export const partnerBankAccountIdParamSchema = z
  .object({
    partnerId: z.string().trim().uuid("Invalid partner ID"),
    bankAccountId: z.string().trim().uuid("Invalid bank account ID"),
  })
  .strict();

export const createPartnerBankAccountSchema = z
  .object({
    accountHolderName: z
      .string()
      .trim()
      .min(2, "Account holder name is required")
      .max(150, "Account holder name must be at most 150 characters"),
    bankName: z
      .string()
      .trim()
      .min(2, "Bank name must be at least 2 characters")
      .max(150, "Bank name must be at most 150 characters")
      .optional(),
    accountNumber: z
      .string()
      .trim()
      .regex(
        ACCOUNT_NUMBER_REGEX,
        "Account number must be between 9 and 18 digits",
      ),
    ifscCode: z
      .string()
      .trim()
      .transform((val) => val.toUpperCase())
      .refine((val) => IFSC_REGEX.test(val), {
        message: "Invalid Indian IFSC code format (e.g. HDFC0001234)",
      }),
    branchName: optionalTrimmedString(150),
    accountType: z
      .enum(["CHECKING", "SAVINGS", "CURRENT", "OTHER"])
      .default("CURRENT"),
    isPrimary: z.boolean().optional().default(false),
  })
  .strict();

export const updatePartnerBankAccountSchema = z
  .object({
    accountHolderName: z
      .string()
      .trim()
      .min(2, "Account holder name must be at least 2 characters")
      .max(150, "Account holder name must be at most 150 characters")
      .optional(),
    bankName: z
      .string()
      .trim()
      .min(2, "Bank name must be at least 2 characters")
      .max(150, "Bank name must be at most 150 characters")
      .optional(),
    accountNumber: z
      .string()
      .trim()
      .regex(
        ACCOUNT_NUMBER_REGEX,
        "Account number must be between 9 and 18 digits",
      )
      .optional(),
    ifscCode: z
      .string()
      .trim()
      .transform((val) => val.toUpperCase())
      .refine((val) => IFSC_REGEX.test(val), {
        message: "Invalid Indian IFSC code format (e.g. HDFC0001234)",
      })
      .optional(),
    branchName: optionalTrimmedString(150),
    accountType: z
      .enum(["CHECKING", "SAVINGS", "CURRENT", "OTHER"])
      .optional(),
  })
  .strict()
  .refine((data) => Object.keys(data).length > 0, {
    message: "At least one updatable bank account field must be provided",
  });

export const verifyPartnerBankAccountSchema = z
  .object({
    decision: z.enum(["VERIFIED", "REJECTED"]),
    rejectionReason: optionalTrimmedString(500),
  })
  .strict()
  .superRefine((data, ctx) => {
    if (
      data.decision === "REJECTED" &&
      (!data.rejectionReason || data.rejectionReason.trim().length === 0)
    ) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["rejectionReason"],
        message: "rejectionReason is required when rejecting a bank account",
      });
    }
  });

export type CreatePartnerBankAccountInput = z.infer<
  typeof createPartnerBankAccountSchema
>;
export type UpdatePartnerBankAccountInput = z.infer<
  typeof updatePartnerBankAccountSchema
>;
export type VerifyPartnerBankAccountInput = z.infer<
  typeof verifyPartnerBankAccountSchema
>;

export const PARTNER_ACTIVITY_TYPES = [
  "PARTNER_CREATED",
  "PARTNER_UPDATED",
  "PARTNER_STATUS_CHANGED",
  "PARTNER_SUBMITTED",
  "PARTNER_VERIFIED",
  "PARTNER_REJECTED",
  "PARTNER_SUSPENDED",
  "PARTNER_ACTIVATED",
  "PARTNER_ARCHIVED",
  "DOCUMENT_UPLOADED",
  "DOCUMENT_VERIFIED",
  "DOCUMENT_REJECTED",
  "BANK_ACCOUNT_ADDED",
  "BANK_ACCOUNT_UPDATED",
  "ADDRESS_ADDED",
  "CONTACT_ADDED",
  "PARTNER_ADDRESS_CREATED",
  "PARTNER_ADDRESS_UPDATED",
  "PARTNER_ADDRESS_DELETED",
  "PARTNER_DEFAULT_ADDRESS_CHANGED",
  "PARTNER_CONTACT_CREATED",
  "PARTNER_CONTACT_UPDATED",
  "PARTNER_CONTACT_DELETED",
  "PARTNER_PRIMARY_CONTACT_CHANGED",
  "PARTNER_DOCUMENT_ADDED",
  "PARTNER_DOCUMENT_UPDATED",
  "PARTNER_DOCUMENT_ARCHIVED",
  "PARTNER_DOCUMENT_VERIFIED",
  "PARTNER_DOCUMENT_REJECTED",
  "PARTNER_VERIFICATION_SUBMITTED",
  "PARTNER_VERIFICATION_APPROVED",
  "PARTNER_VERIFICATION_REJECTED",
  "PARTNER_VERIFICATION_RESUBMITTED",
  "PARTNER_BANK_ACCOUNT_ADDED",
  "PARTNER_BANK_ACCOUNT_UPDATED",
  "PARTNER_PRIMARY_BANK_ACCOUNT_CHANGED",
  "PARTNER_BANK_ACCOUNT_VERIFIED",
  "PARTNER_BANK_ACCOUNT_REJECTED",
  "PARTNER_BANK_ACCOUNT_DEACTIVATED",
] as const;

export const partnerActivityIdParamSchema = z
  .object({
    partnerId: z.string().trim().uuid("Invalid partner ID"),
    activityId: z.string().trim().uuid("Invalid activity ID"),
  })
  .strict();

export const listPartnerActivitiesQuerySchema = z
  .object({
    page: z.coerce.number().int().min(1).default(1),
    limit: z.coerce.number().int().min(1).max(100).default(20),
    activityType: z.enum(PARTNER_ACTIVITY_TYPES).optional(),
    actorUserId: z
      .string()
      .trim()
      .min(1, "actorUserId cannot be empty")
      .max(64, "Invalid actorUserId")
      .optional(),
    startDate: z
      .string()
      .trim()
      .min(1)
      .transform((val, ctx) => {
        const parsed = parseDateBoundary(val, "start");
        if (!parsed) {
          ctx.addIssue({
            code: z.ZodIssueCode.custom,
            message: "Invalid startDate",
          });
          return z.NEVER;
        }
        return parsed;
      })
      .optional(),
    endDate: z
      .string()
      .trim()
      .min(1)
      .transform((val, ctx) => {
        const parsed = parseDateBoundary(val, "end");
        if (!parsed) {
          ctx.addIssue({
            code: z.ZodIssueCode.custom,
            message: "Invalid endDate",
          });
          return z.NEVER;
        }
        return parsed;
      })
      .optional(),
    sortOrder: z.enum(["asc", "desc"]).default("desc"),
  })
  .strict()
  .superRefine((data, ctx) => {
    if (
      data.startDate &&
      data.endDate &&
      data.startDate.getTime() > data.endDate.getTime()
    ) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["startDate"],
        message: "startDate must be less than or equal to endDate",
      });
    }
  });

export type ListPartnerActivitiesQuery = z.infer<
  typeof listPartnerActivitiesQuerySchema
>;
