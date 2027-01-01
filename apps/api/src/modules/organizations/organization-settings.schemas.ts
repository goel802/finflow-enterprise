import { z } from "zod";

function isValidTimeZone(tz: string): boolean {
  try {
    Intl.DateTimeFormat(undefined, { timeZone: tz });
    return true;
  } catch {
    return false;
  }
}

export const updateOrganizationSettingsSchema = z
  .object({
    legalName: z.string().trim().min(1).max(200).nullable().optional(),
    businessEmail: z.string().trim().email().max(320).nullable().optional(),
    businessPhone: z.string().trim().min(1).max(40).nullable().optional(),
    website: z.string().trim().url().max(255).nullable().optional(),
    taxRegistrationNumber: z.string().trim().min(1).max(64).nullable().optional(),
    addressLine1: z.string().trim().min(1).max(255).nullable().optional(),
    city: z.string().trim().min(1).max(100).nullable().optional(),
    state: z.string().trim().min(1).max(100).nullable().optional(),
    postalCode: z.string().trim().min(1).max(32).nullable().optional(),
    country: z
      .string()
      .trim()
      .toUpperCase()
      .regex(/^[A-Z]{2}$/, "country must be a 2-letter ISO-3166 code")
      .nullable()
      .optional(),
    timezone: z
      .string()
      .trim()
      .refine(isValidTimeZone, {
        message: "Unsupported IANA timezone identifier",
      })
      .optional(),
    locale: z
      .string()
      .trim()
      .regex(/^[a-z]{2}(-[A-Z]{2})?$/, "locale must follow BCP-47 format (e.g. en-IN, en-US)")
      .optional(),
    dateFormat: z
      .enum(["YYYY-MM-DD", "DD/MM/YYYY", "MM/DD/YYYY", "DD-MM-YYYY"])
      .optional(),
    timeFormat: z.enum(["12h", "24h"]).optional(),
    defaultCurrency: z
      .string()
      .trim()
      .toUpperCase()
      .regex(/^[A-Z]{3}$/, "defaultCurrency must be a 3-letter ISO-4217 code")
      .optional(),
    fiscalYearStartMonth: z.number().int().min(1).max(12).optional(),
    notificationPreferences: z
      .object({
        emailEnabled: z.boolean().optional(),
        invoiceNotifications: z.boolean().optional(),
        paymentNotifications: z.boolean().optional(),
        commissionNotifications: z.boolean().optional(),
        payoutNotifications: z.boolean().optional(),
      })
      .strict()
      .optional(),
  })
  .strict()
  .superRefine((data, ctx) => {
    if (Object.keys(data).length === 0) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: "At least one settings field must be provided",
      });
    }
  });

export type UpdateOrganizationSettingsInput = z.infer<
  typeof updateOrganizationSettingsSchema
>;
