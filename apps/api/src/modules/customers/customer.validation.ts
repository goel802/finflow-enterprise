import { z } from "zod";
import type {
  CustomerAddressType,
  CustomerStatus,
  CustomerType,
} from "../../generated/prisma/enums.js";

const trimmedOptionalString = (maxLength: number) =>
  z
    .string()
    .trim()
    .max(maxLength)
    .transform((val) => (val.length === 0 ? null : val))
    .nullable()
    .optional();

export const customerBaseSchema = z.object({
  customerCode: z
    .string()
    .trim()
    .min(1, "Customer code is required")
    .max(64, "Customer code must be at most 64 characters")
    .regex(
      /^[A-Za-z0-9_-]+$/,
      "Customer code may only contain letters, numbers, hyphens, and underscores",
    ),
  customerType: z.enum(["INDIVIDUAL", "BUSINESS"]),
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
  status: z.enum(["ACTIVE", "INACTIVE", "ARCHIVED"]).default("ACTIVE"),
  notes: trimmedOptionalString(5000),
});

/**
 * Application-layer validation for INDIVIDUAL and BUSINESS customers.
 * - INDIVIDUAL requires non-empty firstName and lastName.
 * - BUSINESS requires non-empty businessName.
 */
export const customerProfileSchema = customerBaseSchema.superRefine(
  (data, ctx) => {
    if (data.customerType === "INDIVIDUAL") {
      if (!data.firstName || data.firstName.trim().length === 0) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ["firstName"],
          message: "firstName is required for INDIVIDUAL customers",
        });
      }
      if (!data.lastName || data.lastName.trim().length === 0) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ["lastName"],
          message: "lastName is required for INDIVIDUAL customers",
        });
      }
    }

    if (data.customerType === "BUSINESS") {
      if (!data.businessName || data.businessName.trim().length === 0) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ["businessName"],
          message: "businessName is required for BUSINESS customers",
        });
      }
    }
  },
);

export type ValidatedCustomerProfile = z.infer<typeof customerProfileSchema>;

export function validateCustomerProfile(
  input: unknown,
): ValidatedCustomerProfile {
  return customerProfileSchema.parse(input);
}

export function isCustomerEligibleForNewFinancialRecords(
  status: CustomerStatus,
  deletedAt: Date | null,
): boolean {
  return status === "ACTIVE" && deletedAt === null;
}

export function buildCustomerArchivePayload(
  actorUserId: string | null,
  now: Date = new Date(),
): {
  status: CustomerStatus;
  deletedAt: Date;
  updatedBy: string | null;
} {
  return {
    status: "ARCHIVED",
    deletedAt: now,
    updatedBy: actorUserId,
  };
}

export type { CustomerAddressType, CustomerStatus, CustomerType };
