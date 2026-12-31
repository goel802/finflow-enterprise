import { z } from "zod";
import { Prisma } from "../../generated/prisma/client.js";

const Decimal = Prisma.Decimal;

function isValidDecimalInput(val: string | number): boolean {
  try {
    const d = new Decimal(val);
    return d.isFinite();
  } catch {
    return false;
  }
}

const decimalValueSchema = z
  .union([z.string().trim().min(1), z.number().finite()])
  .refine(isValidDecimalInput, { message: "Must be a valid decimal number" })
  .transform((val) => new Decimal(val).toString());

const positiveDecimalSchema = decimalValueSchema.refine(
  (val) => new Decimal(val).gt(0),
  { message: "Must be greater than 0" },
);

const nonNegativeDecimalSchema = decimalValueSchema.refine(
  (val) => new Decimal(val).gte(0),
  { message: "Must be greater than or equal to 0" },
);

const dateInputSchema = z
  .string()
  .trim()
  .refine((val) => !Number.isNaN(Date.parse(val)), {
    message: "Invalid date format",
  });

export const invoiceTaxInputSchema = z.object({
  taxName: z.string().trim().min(1).max(100),
  taxCode: z.string().trim().min(1).max(64).optional(),
  taxType: z
    .enum([
      "GST",
      "CGST",
      "SGST",
      "IGST",
      "UTGST",
      "CESS",
      "VAT",
      "SALES_TAX",
      "OTHER",
    ])
    .default("OTHER"),
  taxRate: nonNegativeDecimalSchema.refine(
    (val) => new Decimal(val).lte(100),
    { message: "Tax rate cannot exceed 100%" },
  ),
});

export const invoiceDiscountInputSchema = z
  .object({
    discountName: z.string().trim().min(1).max(120).default("Discount"),
    discountType: z.enum(["FIXED_AMOUNT", "PERCENTAGE"]),
    discountValue: nonNegativeDecimalSchema,
  })
  .superRefine((data, ctx) => {
    const val = new Decimal(data.discountValue);
    if (data.discountType === "PERCENTAGE" && val.gt(100)) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["discountValue"],
        message: "Percentage discount cannot exceed 100%",
      });
    }
  });

export const invoiceItemInputSchema = z.object({
  description: z.string().trim().min(1).max(500),
  itemType: z
    .enum(["PRODUCT", "SERVICE", "FEE", "EXPENSE", "OTHER"])
    .default("SERVICE"),
  itemCode: z.string().trim().min(1).max(64).optional(),
  quantity: positiveDecimalSchema,
  unitOfMeasure: z.string().trim().min(1).max(32).optional(),
  unitPrice: nonNegativeDecimalSchema,
  discount: invoiceDiscountInputSchema.optional(),
  taxes: z.array(invoiceTaxInputSchema).max(10).default([]),
  metadata: z.record(z.string(), z.unknown()).optional(),
});

export const createInvoiceSchema = z
  .object({
    customerId: z.string().uuid("customerId must be a valid UUID"),
    currency: z
      .string()
      .trim()
      .toUpperCase()
      .regex(/^[A-Z]{3}$/, "Currency must be a 3-letter ISO code")
      .default("INR"),
    issueDate: dateInputSchema.optional(),
    dueDate: dateInputSchema.optional(),
    supplyDate: dateInputSchema.optional(),
    placeOfSupply: z.string().trim().min(1).max(120).optional(),
    billingAddressId: z.string().uuid().optional(),
    shippingAddressId: z.string().uuid().optional(),
    notes: z.string().trim().max(5000).optional(),
    termsAndConditions: z.string().trim().max(5000).optional(),
    discounts: z.array(invoiceDiscountInputSchema).max(10).default([]),
    items: z
      .array(invoiceItemInputSchema)
      .min(1, "At least one invoice item is required")
      .max(200, "Cannot exceed 200 items per invoice"),
  })
  .superRefine((data, ctx) => {
    if (data.issueDate && data.dueDate) {
      const issue = new Date(data.issueDate);
      const due = new Date(data.dueDate);
      if (due.getTime() < issue.getTime()) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ["dueDate"],
          message: "dueDate cannot be earlier than issueDate",
        });
      }
    }
  });

export type CreateInvoiceInput = z.infer<typeof createInvoiceSchema>;
export type InvoiceItemInput = z.infer<typeof invoiceItemInputSchema>;
export type InvoiceDiscountInput = z.infer<typeof invoiceDiscountInputSchema>;
export type InvoiceTaxInput = z.infer<typeof invoiceTaxInputSchema>;

const QUERY_DECIMAL_REGEX = /^\d+(?:\.\d{1,4})?$/;

export const invoiceIdParamSchema = z
  .object({
    invoiceId: z.string().uuid("invoiceId must be a valid UUID"),
  })
  .strict();

export const listInvoicesQuerySchema = z
  .object({
    page: z.coerce.number().int().min(1).default(1),
    limit: z.coerce.number().int().min(1).max(100).default(20),
    search: z.string().trim().max(150).optional(),
    status: z
      .enum([
        "DRAFT",
        "PENDING_APPROVAL",
        "APPROVED",
        "REJECTED",
        "ISSUED",
        "PARTIALLY_PAID",
        "PAID",
        "CANCELLED",
        "VOID",
      ])
      .optional(),
    customerId: z.string().uuid("Invalid customerId").optional(),
    currency: z
      .string()
      .trim()
      .toUpperCase()
      .regex(/^[A-Z]{3}$/, "Currency must be a 3-letter ISO code")
      .optional(),
    issueDateFrom: dateInputSchema.optional(),
    issueDateTo: dateInputSchema.optional(),
    dueDateFrom: dateInputSchema.optional(),
    dueDateTo: dateInputSchema.optional(),
    minAmount: z
      .string()
      .trim()
      .regex(QUERY_DECIMAL_REGEX, "Invalid minAmount")
      .optional(),
    maxAmount: z
      .string()
      .trim()
      .regex(QUERY_DECIMAL_REGEX, "Invalid maxAmount")
      .optional(),
    overdue: z
      .enum(["true", "false"])
      .transform((v) => v === "true")
      .optional(),
    sortBy: z
      .enum([
        "issueDate",
        "dueDate",
        "totalAmount",
        "createdAt",
        "status",
        "invoiceNumber",
      ])
      .default("createdAt"),
    sortOrder: z.enum(["asc", "desc"]).default("desc"),
  })
  .strict()
  .superRefine((q, ctx) => {
    if (q.issueDateFrom && q.issueDateTo) {
      if (new Date(q.issueDateTo).getTime() < new Date(q.issueDateFrom).getTime()) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ["issueDateTo"],
          message: "issueDateTo must be on or after issueDateFrom",
        });
      }
    }
    if (q.dueDateFrom && q.dueDateTo) {
      if (new Date(q.dueDateTo).getTime() < new Date(q.dueDateFrom).getTime()) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ["dueDateTo"],
          message: "dueDateTo must be on or after dueDateFrom",
        });
      }
    }
    if (q.minAmount && q.maxAmount) {
      if (new Decimal(q.maxAmount).lt(new Decimal(q.minAmount))) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ["maxAmount"],
          message: "maxAmount must be greater than or equal to minAmount",
        });
      }
    }
  });

export const invoiceSummaryQuerySchema = z
  .object({
    currency: z
      .string()
      .trim()
      .toUpperCase()
      .regex(/^[A-Z]{3}$/, "Currency must be a 3-letter ISO code")
      .optional(),
    customerId: z.string().uuid("Invalid customerId").optional(),
    issueDateFrom: dateInputSchema.optional(),
    issueDateTo: dateInputSchema.optional(),
  })
  .strict()
  .superRefine((q, ctx) => {
    if (q.issueDateFrom && q.issueDateTo) {
      if (new Date(q.issueDateTo).getTime() < new Date(q.issueDateFrom).getTime()) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ["issueDateTo"],
          message: "issueDateTo must be on or after issueDateFrom",
        });
      }
    }
  });

export type ListInvoicesQuery = z.infer<typeof listInvoicesQuerySchema>;
export type InvoiceSummaryQuery = z.infer<typeof invoiceSummaryQuerySchema>;

export const updateInvoiceSchema = z
  .object({
    version: z.number().int().min(1).optional(),
    customerId: z.string().uuid("customerId must be a valid UUID").optional(),
    currency: z
      .string()
      .trim()
      .toUpperCase()
      .regex(/^[A-Z]{3}$/, "Currency must be a 3-letter ISO code")
      .optional(),
    issueDate: dateInputSchema.nullable().optional(),
    dueDate: dateInputSchema.nullable().optional(),
    supplyDate: dateInputSchema.nullable().optional(),
    placeOfSupply: z.string().trim().min(1).max(120).nullable().optional(),
    billingAddressId: z.string().uuid().nullable().optional(),
    shippingAddressId: z.string().uuid().nullable().optional(),
    notes: z.string().trim().max(5000).nullable().optional(),
    termsAndConditions: z.string().trim().max(5000).nullable().optional(),
  })
  .strict()
  .superRefine((data, ctx) => {
    const editableKeys = Object.keys(data).filter((k) => k !== "version");
    if (editableKeys.length === 0) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: "At least one updatable field must be provided",
      });
    }
    if (data.issueDate && data.dueDate) {
      if (new Date(data.dueDate).getTime() < new Date(data.issueDate).getTime()) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ["dueDate"],
          message: "dueDate cannot be earlier than issueDate",
        });
      }
    }
  });

export const updateInvoiceItemsSchema = z
  .object({
    version: z.number().int().min(1).optional(),
    discounts: z.array(invoiceDiscountInputSchema).max(10).optional(),
    items: z
      .array(invoiceItemInputSchema)
      .min(1, "At least one invoice item is required")
      .max(200, "Cannot exceed 200 items per invoice"),
  })
  .strict();

export type UpdateInvoiceInput = z.infer<typeof updateInvoiceSchema>;
export type UpdateInvoiceItemsInput = z.infer<typeof updateInvoiceItemsSchema>;

export const lifecycleVersionSchema = z
  .object({
    version: z.number().int().min(1).optional(),
    comments: z.string().trim().max(500).optional(),
  })
  .strict();

export const rejectInvoiceSchema = z
  .object({
    version: z.number().int().min(1).optional(),
    reason: z
      .string()
      .trim()
      .min(1, "Rejection reason is required")
      .max(500, "Rejection reason must be at most 500 characters"),
    comments: z.string().trim().max(500).optional(),
  })
  .strict();

export const approvalQueueQuerySchema = z
  .object({
    page: z.coerce.number().int().min(1).default(1),
    limit: z.coerce.number().int().min(1).max(100).default(20),
    search: z.string().trim().max(150).optional(),
    currency: z
      .string()
      .trim()
      .toUpperCase()
      .regex(/^[A-Z]{3}$/, "Currency must be a 3-letter ISO code")
      .optional(),
    submittedById: z.string().trim().min(1).optional(),
    submittedDateFrom: dateInputSchema.optional(),
    submittedDateTo: dateInputSchema.optional(),
    minAmount: z
      .string()
      .trim()
      .regex(QUERY_DECIMAL_REGEX, "Invalid minAmount")
      .optional(),
    maxAmount: z
      .string()
      .trim()
      .regex(QUERY_DECIMAL_REGEX, "Invalid maxAmount")
      .optional(),
    sortBy: z
      .enum(["submittedAt", "totalAmount", "createdAt", "dueDate"])
      .default("submittedAt"),
    sortOrder: z.enum(["asc", "desc"]).default("asc"),
  })
  .strict()
  .superRefine((q, ctx) => {
    if (q.submittedDateFrom && q.submittedDateTo) {
      if (
        new Date(q.submittedDateTo).getTime() <
        new Date(q.submittedDateFrom).getTime()
      ) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ["submittedDateTo"],
          message: "submittedDateTo must be on or after submittedDateFrom",
        });
      }
    }
    if (q.minAmount && q.maxAmount) {
      if (new Decimal(q.maxAmount).lt(new Decimal(q.minAmount))) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ["maxAmount"],
          message: "maxAmount must be greater than or equal to minAmount",
        });
      }
    }
  });

export type LifecycleActionInput = z.infer<typeof lifecycleVersionSchema>;
export type RejectInvoiceInput = z.infer<typeof rejectInvoiceSchema>;
export type ApprovalQueueQuery = z.infer<typeof approvalQueueQuerySchema>;

export const generateInvoicePdfSchema = z
  .object({
    mode: z.enum(["PREVIEW", "OFFICIAL"]).optional(),
  })
  .strict();

export const invoiceDocumentParamSchema = z
  .object({
    invoiceId: z.string().uuid("invoiceId must be a valid UUID"),
    documentId: z.string().uuid("documentId must be a valid UUID"),
  })
  .strict();

export const listInvoiceDocumentsQuerySchema = z
  .object({
    page: z.coerce.number().int().min(1).default(1),
    limit: z.coerce.number().int().min(1).max(100).default(20),
  })
  .strict();
