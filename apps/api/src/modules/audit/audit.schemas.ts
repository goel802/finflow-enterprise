import { z } from "zod";

const ISO_DATE_REGEX = /^\d{4}-\d{2}-\d{2}$/;

const isoDateParam = z
  .string()
  .trim()
  .regex(ISO_DATE_REGEX, "Date must be in YYYY-MM-DD format")
  .refine((val) => !Number.isNaN(Date.parse(`${val}T00:00:00.000Z`)), {
    message: "Invalid calendar date",
  });

export const auditLogIdParamSchema = z
  .object({
    auditLogId: z.string().trim().min(1, "auditLogId is required").max(100),
  })
  .strict();

export const listAuditLogsQuerySchema = z
  .object({
    page: z.coerce.number().int().min(1).default(1),
    limit: z.coerce.number().int().min(1).max(100).default(20),
    startDate: isoDateParam.optional(),
    endDate: isoDateParam.optional(),
    actorUserId: z.string().trim().min(1).max(100).optional(),
    eventType: z.string().trim().min(1).max(80).optional(),
    action: z.string().trim().min(1).max(120).optional(),
    resourceType: z.string().trim().min(1).max(80).optional(),
    resourceId: z.string().trim().min(1).max(128).optional(),
    sortOrder: z.enum(["asc", "desc"]).default("desc"),
  })
  .strict()
  .superRefine((q, ctx) => {
    if (q.startDate && q.endDate && q.endDate < q.startDate) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["endDate"],
        message: "endDate must be on or after startDate",
      });
    }
  });

export type ListAuditLogsQuery = z.infer<typeof listAuditLogsQuerySchema>;
