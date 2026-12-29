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

export const createCustomerAddressSchema = z
  .object({
    addressType: z.enum(["BILLING", "BUSINESS", "SHIPPING", "OTHER"]),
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

export const createCustomerContactSchema = z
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

export const createCustomerSchema = z
  .object({
    customerType: z.enum(["INDIVIDUAL", "BUSINESS"]),
    firstName: optionalTrimmedString(100),
    lastName: optionalTrimmedString(100),
    businessName: optionalTrimmedString(200),
    email: optionalEmailSchema,
    phone: optionalPhoneSchema,
    taxId: optionalTrimmedString(64),
    notes: optionalTrimmedString(5000),
    addresses: z.array(createCustomerAddressSchema).max(20).optional().default([]),
    contacts: z.array(createCustomerContactSchema).max(20).optional().default([]),
  })
  .strict()
  .superRefine((data, ctx) => {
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

    const primaryContactCount = data.contacts.filter((c) => c.isPrimary).length;
    if (primaryContactCount > 1) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["contacts"],
        message: "At most one contact can be marked as primary",
      });
    }

    const defaultTypes = new Set<string>();
    for (let i = 0; i < data.addresses.length; i += 1) {
      const addr = data.addresses[i];
      if (addr.isDefault) {
        if (defaultTypes.has(addr.addressType)) {
          ctx.addIssue({
            code: z.ZodIssueCode.custom,
            path: ["addresses", i, "isDefault"],
            message: `At most one default ${addr.addressType} address is allowed`,
          });
        }
        defaultTypes.add(addr.addressType);
      }
    }
  });

export type CreateCustomerInput = z.infer<typeof createCustomerSchema>;
export type CreateCustomerAddressInput = z.infer<typeof createCustomerAddressSchema>;
export type CreateCustomerContactInput = z.infer<typeof createCustomerContactSchema>;
