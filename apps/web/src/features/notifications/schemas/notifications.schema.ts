import { z } from "zod";

export const notificationCategoryEnum = z.enum([
  "payouts",
  "commissions",
  "invoices",
  "payments",
  "partners",
  "users",
  "security",
  "system",
]);

export const notificationPreferenceRuleSchema = z.object({
  eventType: z.string().min(1),
  label: z.string().min(1),
  category: notificationCategoryEnum,
  description: z.string(),
  mandatorySecurity: z.boolean(),
  inAppEnabled: z.boolean(),
  emailEnabled: z.boolean(),
});

export const notificationPreferencesSchema = z.object({
  globalInAppEnabled: z.boolean(),
  globalEmailEnabled: z.boolean(),
  digestFrequency: z.enum(["realtime", "daily", "weekly"]),
  rules: z.array(notificationPreferenceRuleSchema),
});

export type NotificationPreferencesValues = z.infer<
  typeof notificationPreferencesSchema
>;

export const notificationTemplateSchema = z.object({
  name: z
    .string()
    .trim()
    .min(3, "Template name must be at least 3 characters.")
    .max(80, "Template name must be 80 characters or fewer."),
  category: notificationCategoryEnum,
  subject: z
    .string()
    .trim()
    .min(4, "Subject must be at least 4 characters.")
    .max(140, "Subject must be 140 characters or fewer."),
  body: z
    .string()
    .trim()
    .min(10, "Message body must be at least 10 characters.")
    .max(2000, "Message body must be 2000 characters or fewer."),
  isActive: z.boolean(),
});

export type NotificationTemplateValues = z.infer<
  typeof notificationTemplateSchema
>;
