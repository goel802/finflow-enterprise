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

export const CUSTOMER_SORT_FIELDS = [
  "createdAt",
  "updatedAt",
  "customerCode",
  "firstName",
  "businessName",
] as const;

export const listCustomersQuerySchema = z
  .object({
    page: z.coerce.number().int().min(1).default(1),
    limit: z.coerce.number().int().min(1).max(100).default(10),
    search: z
      .string()
      .trim()
      .max(100, "Search query must be at most 100 characters")
      .transform((val) => (val.length === 0 ? undefined : val))
      .optional(),
    customerType: z.enum(["INDIVIDUAL", "BUSINESS"]).optional(),
    status: z.enum(["ACTIVE", "INACTIVE", "ARCHIVED"]).optional(),
    sortBy: z.enum(CUSTOMER_SORT_FIELDS).default("createdAt"),
    sortOrder: z.enum(["asc", "desc"]).default("desc"),
    createdFrom: z
      .string()
      .trim()
      .min(1)
      .transform((val, ctx) => {
        const parsed = parseDateBoundary(val, "start");
        if (!parsed) {
          ctx.addIssue({
            code: z.ZodIssueCode.custom,
            message: "Invalid createdFrom date",
          });
          return z.NEVER;
        }
        return parsed;
      })
      .optional(),
    createdTo: z
      .string()
      .trim()
      .min(1)
      .transform((val, ctx) => {
        const parsed = parseDateBoundary(val, "end");
        if (!parsed) {
          ctx.addIssue({
            code: z.ZodIssueCode.custom,
            message: "Invalid createdTo date",
          });
          return z.NEVER;
        }
        return parsed;
      })
      .optional(),
  })
  .strict()
  .superRefine((data, ctx) => {
    if (
      data.createdFrom &&
      data.createdTo &&
      data.createdFrom.getTime() > data.createdTo.getTime()
    ) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["createdFrom"],
        message: "createdFrom must be less than or equal to createdTo",
      });
    }
  });

export type ListCustomersQuery = z.infer<typeof listCustomersQuerySchema>;

export const customerIdParamSchema = z
  .object({
    customerId: z.string().trim().uuid("Invalid customer ID"),
  })
  .strict();

export type CustomerIdParam = z.infer<typeof customerIdParamSchema>;

export const updateCustomerSchema = z
  .object({
    firstName: optionalTrimmedString(100),
    lastName: optionalTrimmedString(100),
    businessName: optionalTrimmedString(200),
    email: optionalEmailSchema,
    phone: optionalPhoneSchema,
    taxId: optionalTrimmedString(64),
    notes: optionalTrimmedString(5000),
  })
  .strict()
  .refine((data) => Object.keys(data).length > 0, {
    message: "At least one updatable field must be provided",
  });

export const updateCustomerStatusSchema = z
  .object({
    status: z.enum(["ACTIVE", "INACTIVE"]),
  })
  .strict();

export type UpdateCustomerInput = z.infer<typeof updateCustomerSchema>;
export type UpdateCustomerStatusInput = z.infer<typeof updateCustomerStatusSchema>;

export const customerAddressIdParamSchema = z
  .object({
    customerId: z.string().trim().uuid("Invalid customer ID"),
    addressId: z.string().trim().uuid("Invalid address ID"),
  })
  .strict();

export const customerContactIdParamSchema = z
  .object({
    customerId: z.string().trim().uuid("Invalid customer ID"),
    contactId: z.string().trim().uuid("Invalid contact ID"),
  })
  .strict();

export const updateCustomerAddressSchema = z
  .object({
    addressType: z.enum(["BILLING", "BUSINESS", "SHIPPING", "OTHER"]).optional(),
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

export const updateCustomerContactSchema = z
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

export type UpdateCustomerAddressInput = z.infer<
  typeof updateCustomerAddressSchema
>;
export type UpdateCustomerContactInput = z.infer<
  typeof updateCustomerContactSchema
>;

export const CUSTOMER_ACTIVITY_TYPES = [
  "CUSTOMER_CREATED",
  "CUSTOMER_UPDATED",
  "CUSTOMER_STATUS_CHANGED",
  "CUSTOMER_ARCHIVED",
  "CUSTOMER_RESTORED",
  "CUSTOMER_CONTACT_ADDED",
  "CUSTOMER_CONTACT_UPDATED",
  "CUSTOMER_CONTACT_REMOVED",
  "CUSTOMER_ADDRESS_ADDED",
  "CUSTOMER_ADDRESS_UPDATED",
  "CUSTOMER_ADDRESS_REMOVED",
  "DEFAULT_ADDRESS_CHANGED",
  "PRIMARY_CONTACT_CHANGED",
] as const;

export const customerActivityIdParamSchema = z
  .object({
    customerId: z.string().trim().uuid("Invalid customer ID"),
    activityId: z.string().trim().uuid("Invalid activity ID"),
  })
  .strict();

export const listCustomerActivitiesQuerySchema = z
  .object({
    page: z.coerce.number().int().min(1).default(1),
    limit: z.coerce.number().int().min(1).max(100).default(20),
    activityType: z.enum(CUSTOMER_ACTIVITY_TYPES).optional(),
    actorUserId: z
      .string()
      .trim()
      .min(1, "actorUserId cannot be empty")
      .max(64, "Invalid actorUserId")
      .optional(),
    createdFrom: z
      .string()
      .trim()
      .min(1)
      .transform((val, ctx) => {
        const parsed = parseDateBoundary(val, "start");
        if (!parsed) {
          ctx.addIssue({
            code: z.ZodIssueCode.custom,
            message: "Invalid createdFrom date",
          });
          return z.NEVER;
        }
        return parsed;
      })
      .optional(),
    createdTo: z
      .string()
      .trim()
      .min(1)
      .transform((val, ctx) => {
        const parsed = parseDateBoundary(val, "end");
        if (!parsed) {
          ctx.addIssue({
            code: z.ZodIssueCode.custom,
            message: "Invalid createdTo date",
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
      data.createdFrom &&
      data.createdTo &&
      data.createdFrom.getTime() > data.createdTo.getTime()
    ) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["createdFrom"],
        message: "createdFrom must be less than or equal to createdTo",
      });
    }
  });

export type ListCustomerActivitiesQuery = z.infer<
  typeof listCustomerActivitiesQuerySchema
>;
