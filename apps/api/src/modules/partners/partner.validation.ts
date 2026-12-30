import { z } from "zod";
import type {
  PartnerStatus,
  PartnerVerificationState,
} from "../../generated/prisma/enums.js";

const trimmedOptionalString = (maxLength: number) =>
  z
    .string()
    .trim()
    .max(maxLength)
    .transform((val) => (val.length === 0 ? null : val))
    .nullable()
    .optional();

export const ALLOWED_DOCUMENT_MIME_TYPES = [
  "application/pdf",
  "image/jpeg",
  "image/png",
  "image/webp",
] as const;

export const MAX_PARTNER_DOCUMENT_BYTES = 10 * 1024 * 1024; // 10 MB

export const partnerProfileSchema = z
  .object({
    partnerCode: z
      .string()
      .trim()
      .min(1, "Partner code is required")
      .max(64, "Partner code must be at most 64 characters")
      .regex(
        /^[A-Za-z0-9_-]+$/,
        "Partner code may only contain letters, numbers, hyphens, and underscores",
      ),
    partnerType: z.enum(["INDIVIDUAL", "BUSINESS"]),
    firstName: trimmedOptionalString(100),
    lastName: trimmedOptionalString(100),
    businessName: trimmedOptionalString(200),
    email: z
      .string()
      .trim()
      .email("Invalid email address")
      .max(320)
      .nullable()
      .optional()
      .or(z.literal("").transform(() => null)),
    phone: trimmedOptionalString(40),
    taxId: trimmedOptionalString(64),
    registrationNumber: trimmedOptionalString(100),
    status: z
      .enum(["DRAFT", "ACTIVE", "INACTIVE", "SUSPENDED", "ARCHIVED"])
      .default("DRAFT"),
    verificationStatus: z
      .enum(["PENDING", "IN_REVIEW", "VERIFIED", "REJECTED", "RESUBMISSION_REQUIRED"])
      .default("PENDING"),
    notes: trimmedOptionalString(5000),
  })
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
  });

export const partnerDocumentMetadataSchema = z.object({
  documentType: z.enum([
    "IDENTITY_PROOF",
    "TAX_CERTIFICATE",
    "BUSINESS_REGISTRATION",
    "BANK_PROOF",
    "ADDRESS_PROOF",
    "AGREEMENT",
    "OTHER",
  ]),
  documentName: z.string().trim().min(1).max(200),
  storageKey: z
    .string()
    .trim()
    .min(1)
    .max(500)
    .refine((val) => !/^https?:\/\//i.test(val), {
      message: "storageKey must be an internal object key, not a public URL",
    }),
  mimeType: z.enum(ALLOWED_DOCUMENT_MIME_TYPES),
  fileSize: z.number().int().min(1).max(MAX_PARTNER_DOCUMENT_BYTES),
});

export const partnerBankAccountStorageSchema = z.object({
  accountHolderName: z.string().trim().min(1).max(150),
  bankName: z.string().trim().min(1).max(150),
  accountNumberEncrypted: z
    .string()
    .trim()
    .min(10, "Encrypted account number payload is required")
    .refine((val) => !/^\d{6,24}$/.test(val), {
      message: "Plain-text bank account numbers must never be stored",
    }),
  accountNumberLast4: z
    .string()
    .trim()
    .regex(/^\d{4}$/, "accountNumberLast4 must be exactly 4 digits"),
});

export function validatePartnerProfile(input: unknown) {
  return partnerProfileSchema.parse(input);
}

export function isPartnerEligibleForPayouts(
  status: PartnerStatus,
  verificationStatus: PartnerVerificationState,
  deletedAt: Date | null,
): boolean {
  return (
    status === "ACTIVE" &&
    verificationStatus === "VERIFIED" &&
    deletedAt === null
  );
}
