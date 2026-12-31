import { z } from "zod";

const ISO_DATE_REGEX = /^\d{4}-\d{2}-\d{2}$/;

const isoDateParam = z
  .string()
  .trim()
  .regex(ISO_DATE_REGEX, "Date must be in YYYY-MM-DD format")
  .refine((val) => !Number.isNaN(Date.parse(`${val}T00:00:00.000Z`)), {
    message: "Invalid calendar date",
  });

export const dashboardQuerySchema = z
  .object({
    from: isoDateParam.optional(),
    to: isoDateParam.optional(),
    currency: z
      .string()
      .trim()
      .toUpperCase()
      .regex(/^[A-Z]{3}$/, "Currency must be a 3-letter ISO-4217 code")
      .optional(),
    timezone: z
      .string()
      .trim()
      .min(1)
      .max(64)
      .default("UTC"),
  })
  .strict()
  .superRefine((q, ctx) => {
    if (q.from && q.to && q.to < q.from) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["to"],
        message: "to date must be on or after from date",
      });
    }
    if (q.from && q.to) {
      const startMs = Date.parse(`${q.from}T00:00:00.000Z`);
      const endMs = Date.parse(`${q.to}T00:00:00.000Z`);
      const daysDiff = Math.floor((endMs - startMs) / (24 * 60 * 60 * 1000));
      if (daysDiff > 3660) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ["to"],
          message: "Date range cannot exceed 10 years (3660 days)",
        });
      }
    }
  });

export type DashboardQuery = z.infer<typeof dashboardQuerySchema>;
