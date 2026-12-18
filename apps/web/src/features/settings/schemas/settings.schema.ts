import { z } from "zod";

export const organizationProfileSchema = z.object({
  organizationName: z.string().trim().min(2, "Organization name is required."),
  legalEntityName: z.string().trim().min(2, "Legal entity name is required."),
  primaryEmail: z.string().trim().email("Enter a valid primary email."),
  supportPhone: z.string().trim().min(6, "Support phone is required."),
  headquartersCountry: z.string().trim().min(2, "Country is required."),
});

export type OrganizationProfileValues = z.infer<
  typeof organizationProfileSchema
>;

export const generalPreferencesSchema = z.object({
  defaultLanguage: z.enum(["en-US", "en-GB", "de-DE"]),
  timezone: z.string().min(2, "Timezone is required."),
  dateFormat: z.enum(["YYYY-MM-DD", "MM/DD/YYYY", "DD/MM/YYYY"]),
  defaultPageSize: z.number().int().min(10).max(50),
});

export type GeneralPreferencesValues = z.infer<
  typeof generalPreferencesSchema
>;

export const securitySettingsSchema = z.object({
  enforceMfa: z.boolean(),
  sessionTimeoutMinutes: z
    .number()
    .int()
    .min(15, "Minimum session timeout is 15 minutes.")
    .max(480, "Maximum session timeout is 480 minutes."),
  ssoEnabled: z.boolean(),
  ssoProviderLabel: z.string().trim().max(80),
  ssoDomain: z.string().trim().max(120),
  ipAllowlistEnabled: z.boolean(),
  ipAllowlistCidr: z.string().trim().max(120),
});

export type SecuritySettingsValues = z.infer<typeof securitySettingsSchema>;

export const notificationPreferencesSchema = z.object({
  payoutApprovalAlerts: z.boolean(),
  failedPaymentAlerts: z.boolean(),
  invoiceOverdueAlerts: z.boolean(),
  roleChangeAlerts: z.boolean(),
  weeklyExecutiveDigest: z.boolean(),
  digestRecipientEmail: z
    .string()
    .trim()
    .email("Enter a valid digest recipient email."),
});

export type NotificationPreferencesValues = z.infer<
  typeof notificationPreferencesSchema
>;

export const financialPreferencesSchema = z.object({
  defaultCurrency: z.enum(["USD", "EUR", "GBP"]),
  fiscalYearStartMonth: z.string().min(3),
  defaultInvoiceTermsDays: z
    .number()
    .int()
    .min(1, "Terms must be at least 1 day.")
    .max(180, "Terms cannot exceed 180 days."),
  dualPayoutApprovalRequired: z.boolean(),
  payoutApprovalThresholdUsd: z
    .number()
    .min(0, "Threshold cannot be negative.")
    .max(10000000, "Threshold exceeds limit."),
  webhookEndpointUrl: z
    .string()
    .trim()
    .url("Enter a valid HTTPS webhook URL."),
});

export type FinancialPreferencesValues = z.infer<
  typeof financialPreferencesSchema
>;
