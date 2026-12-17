import { z } from "zod";

export const customerTypeSchema = z.enum([
  "enterprise",
  "mid_market",
  "smb",
  "partner_referred",
]);

export const customerStatusSchema = z.enum([
  "active",
  "inactive",
  "pending",
  "archived",
]);

export const customerSourceSchema = z.enum([
  "direct_sales",
  "partner_referral",
  "inbound_web",
  "enterprise_rfp",
  "event",
]);

export const customerFormSchema = z.object({
  // Basic Information
  firstName: z
    .string()
    .trim()
    .min(2, "First name must be at least 2 characters.")
    .max(60, "First name must be 60 characters or fewer."),
  lastName: z
    .string()
    .trim()
    .min(2, "Last name must be at least 2 characters.")
    .max(60, "Last name must be 60 characters or fewer."),
  email: z
    .string()
    .trim()
    .email("Enter a valid business email address."),
  phone: z
    .string()
    .trim()
    .min(7, "Phone number must be at least 7 characters.")
    .max(30, "Phone number is too long."),
  companyName: z
    .string()
    .trim()
    .min(2, "Company name is required.")
    .max(120, "Company name must be 120 characters or fewer."),
  customerType: customerTypeSchema,

  // Address Information
  addressLine1: z
    .string()
    .trim()
    .min(3, "Address line 1 is required.")
    .max(120, "Address line 1 is too long."),
  addressLine2: z
    .string()
    .trim()
    .max(120, "Address line 2 is too long.")
    .optional()
    .or(z.literal("")),
  city: z
    .string()
    .trim()
    .min(2, "City is required.")
    .max(80, "City name is too long."),
  state: z
    .string()
    .trim()
    .min(2, "State / Province is required.")
    .max(80, "State / Province is too long."),
  postalCode: z
    .string()
    .trim()
    .min(3, "Postal code is required.")
    .max(20, "Postal code is too long."),
  country: z
    .string()
    .trim()
    .min(2, "Country is required.")
    .max(80, "Country name is too long."),

  // Business Information
  assignedRep: z
    .string()
    .trim()
    .min(2, "Please assign a sales representative."),
  status: customerStatusSchema,
  source: customerSourceSchema,
  notes: z
    .string()
    .trim()
    .max(1000, "Notes must be 1,000 characters or fewer.")
    .optional()
    .or(z.literal("")),
});

export type CustomerFormValues = z.infer<typeof customerFormSchema>;
