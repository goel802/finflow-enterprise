import { z } from "zod";

export const customReportConfigSchema = z.object({
  name: z
    .string()
    .trim()
    .min(3, "Report name must be at least 3 characters.")
    .max(100),
  description: z.string().trim().min(5, "Description is required.").max(300),
  category: z.enum([
    "financial",
    "revenue",
    "invoices",
    "payments",
    "payouts",
    "commissions",
    "partners",
    "customers",
  ]),
  dataSource: z.enum([
    "invoices",
    "payments",
    "commissions",
    "payouts",
    "partners",
    "customers",
  ]),
  columns: z.array(z.string()).min(1, "Select at least one column."),
  groupBy: z.string().min(1, "Select a grouping dimension."),
  aggregation: z.enum(["sum", "avg", "count", "min", "max"]),
  metricField: z.string().min(1, "Select a metric field."),
  visualization: z.enum(["table", "bar", "line", "donut", "kpi"]),
  filterStatus: z.string().optional().or(z.literal("")),
  visibility: z.enum(["private", "organization"]),
});

export type CustomReportFormValues = z.infer<typeof customReportConfigSchema>;

export const scheduledReportSchema = z.object({
  reportName: z.string().trim().min(3, "Report name is required.").max(100),
  frequency: z.enum(["daily", "weekly", "monthly", "custom"]),
  startDate: z.string().trim().min(1, "Start date is required."),
  recipientMetadata: z
    .string()
    .trim()
    .min(3, "Enter recipient group or label (metadata only)."),
});

export type ScheduledReportFormValues = z.infer<typeof scheduledReportSchema>;
