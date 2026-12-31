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

const positiveDecimalSchema = z
  .union([z.string().trim().min(1), z.number().finite()])
  .refine(isValidDecimalInput, { message: "Must be a valid decimal number" })
  .transform((val) => new Decimal(val).toString())
  .refine((val) => new Decimal(val).gt(0), {
    message: "Amount must be greater than 0",
  })
  .refine(
    (val) => {
      const parts = val.split(".");
      return !parts[1] || parts[1].length <= 4;
    },
    { message: "Amount cannot have more than 4 decimal places" },
  );

const dateInputSchema = z
  .string()
  .trim()
  .refine((val) => !Number.isNaN(Date.parse(val)), {
    message: "Invalid date format",
  });

export const paymentAllocationInputSchema = z
  .object({
    invoiceId: z.string().uuid("invoiceId must be a valid UUID"),
    amount: positiveDecimalSchema,
  })
  .strict();

export const createPaymentSchema = z
  .object({
    customerId: z.string().uuid("customerId must be a valid UUID"),
    amount: positiveDecimalSchema,
    currency: z
      .string()
      .trim()
      .toUpperCase()
      .regex(/^[A-Z]{3}$/, "Currency must be a 3-letter ISO code")
      .default("INR"),
    paymentMethod: z
      .enum(["BANK_TRANSFER", "UPI", "CASH", "CHEQUE", "CARD", "OTHER"])
      .default("BANK_TRANSFER"),
    paymentSource: z
      .enum(["MANUAL", "OFFLINE", "PAYMENT_GATEWAY", "SYSTEM"])
      .default("MANUAL"),
    paymentDate: dateInputSchema,
    transactionReference: z.string().trim().min(1).max(128).optional(),
    providerName: z.string().trim().min(1).max(64).optional(),
    providerReference: z.string().trim().min(1).max(128).optional(),
    notes: z.string().trim().max(5000).optional(),
    metadata: z.record(z.string(), z.unknown()).optional(),
    allocations: z.array(paymentAllocationInputSchema).max(100).default([]),
  })
  .strict()
  .superRefine((data, ctx) => {
    const seen = new Set<string>();
    let totalAllocated = new Decimal(0);

    for (let i = 0; i < data.allocations.length; i++) {
      const alloc = data.allocations[i]!;
      if (seen.has(alloc.invoiceId)) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ["allocations", i, "invoiceId"],
          message: `Duplicate invoiceId "${alloc.invoiceId}" in allocations`,
        });
      }
      seen.add(alloc.invoiceId);
      totalAllocated = totalAllocated.add(new Decimal(alloc.amount));
    }

    if (totalAllocated.gt(new Decimal(data.amount))) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["allocations"],
        message: "Total allocated amount cannot exceed payment amount",
      });
    }
  });

export type CreatePaymentInput = z.infer<typeof createPaymentSchema>;
export type PaymentAllocationInput = z.infer<typeof paymentAllocationInputSchema>;

const QUERY_DECIMAL_REGEX = /^\d+(?:\.\d{1,4})?$/;

export const paymentIdParamSchema = z
  .object({
    paymentId: z.string().uuid("paymentId must be a valid UUID"),
  })
  .strict();

export const listPaymentsQuerySchema = z
  .object({
    page: z.coerce.number().int().min(1).default(1),
    limit: z.coerce.number().int().min(1).max(100).default(20),
    search: z.string().trim().max(150).optional(),
    status: z
      .enum([
        "PENDING",
        "PROCESSING",
        "SUCCEEDED",
        "FAILED",
        "CANCELLED",
        "PARTIALLY_REFUNDED",
        "REFUNDED",
      ])
      .optional(),
    paymentMethod: z
      .enum(["BANK_TRANSFER", "UPI", "CASH", "CHEQUE", "CARD", "OTHER"])
      .optional(),
    paymentSource: z
      .enum(["MANUAL", "OFFLINE", "PAYMENT_GATEWAY", "SYSTEM"])
      .optional(),
    customerId: z.string().uuid("Invalid customerId").optional(),
    invoiceId: z.string().uuid("Invalid invoiceId").optional(),
    currency: z
      .string()
      .trim()
      .toUpperCase()
      .regex(/^[A-Z]{3}$/, "Currency must be a 3-letter ISO code")
      .optional(),
    startDate: dateInputSchema.optional(),
    endDate: dateInputSchema.optional(),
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
      .enum([
        "createdAt",
        "updatedAt",
        "paymentDate",
        "amount",
        "paymentNumber",
        "status",
      ])
      .default("createdAt"),
    sortOrder: z.enum(["asc", "desc"]).default("desc"),
  })
  .strict()
  .superRefine((q, ctx) => {
    if (q.startDate && q.endDate) {
      if (new Date(q.endDate).getTime() < new Date(q.startDate).getTime()) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ["endDate"],
          message: "endDate must be on or after startDate",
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

export const paymentSummaryQuerySchema = z
  .object({
    startDate: dateInputSchema.optional(),
    endDate: dateInputSchema.optional(),
    currency: z
      .string()
      .trim()
      .toUpperCase()
      .regex(/^[A-Z]{3}$/, "Currency must be a 3-letter ISO code")
      .optional(),
    customerId: z.string().uuid("Invalid customerId").optional(),
  })
  .strict()
  .superRefine((q, ctx) => {
    if (q.startDate && q.endDate) {
      if (new Date(q.endDate).getTime() < new Date(q.startDate).getTime()) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ["endDate"],
          message: "endDate must be on or after startDate",
        });
      }
    }
  });

export type ListPaymentsQuery = z.infer<typeof listPaymentsQuerySchema>;
export type PaymentSummaryQuery = z.infer<typeof paymentSummaryQuerySchema>;

export const updatePaymentSchema = z
  .object({
    version: z.number().int().min(1).optional(),
    paymentDate: dateInputSchema.optional(),
    paymentMethod: z
      .enum(["BANK_TRANSFER", "UPI", "CASH", "CHEQUE", "CARD", "OTHER"])
      .optional(),
    transactionReference: z.string().trim().min(1).max(128).nullable().optional(),
    notes: z.string().trim().max(5000).nullable().optional(),
    reason: z.string().trim().min(1).max(500).optional(),
  })
  .strict()
  .superRefine((data, ctx) => {
    const editableKeys = Object.keys(data).filter(
      (k) => k !== "version" && k !== "reason",
    );
    if (editableKeys.length === 0) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: "At least one updatable field must be provided",
      });
    }
  });

export type UpdatePaymentInput = z.infer<typeof updatePaymentSchema>;

export const allocatePaymentSchema = z
  .object({
    allocations: z
      .array(paymentAllocationInputSchema)
      .min(1, "At least one invoice allocation is required")
      .max(100, "Cannot exceed 100 allocations per request"),
    reason: z.string().trim().min(1).max(500).optional(),
  })
  .strict()
  .superRefine((data, ctx) => {
    const seen = new Set<string>();
    for (let i = 0; i < data.allocations.length; i++) {
      const alloc = data.allocations[i]!;
      if (seen.has(alloc.invoiceId)) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ["allocations", i, "invoiceId"],
          message: `Duplicate invoiceId "${alloc.invoiceId}" in allocations`,
        });
      }
      seen.add(alloc.invoiceId);
    }
  });

export type AllocatePaymentInput = z.infer<typeof allocatePaymentSchema>;

export const refundIdParamSchema = z
  .object({
    refundId: z.string().uuid("refundId must be a valid UUID"),
  })
  .strict();

export const paymentAllocationParamSchema = z
  .object({
    paymentId: z.string().uuid("paymentId must be a valid UUID"),
    allocationId: z.string().uuid("allocationId must be a valid UUID"),
  })
  .strict();

export const createRefundSchema = z
  .object({
    amount: positiveDecimalSchema,
    currency: z
      .string()
      .trim()
      .toUpperCase()
      .regex(/^[A-Z]{3}$/, "Currency must be a 3-letter ISO code")
      .optional(),
    reason: z
      .string()
      .trim()
      .min(1, "Refund reason is required")
      .max(500, "Refund reason must be at most 500 characters"),
    providerReference: z.string().trim().min(1).max(128).optional(),
  })
  .strict();

export const listRefundsQuerySchema = z
  .object({
    page: z.coerce.number().int().min(1).default(1),
    limit: z.coerce.number().int().min(1).max(100).default(20),
    status: z
      .enum(["PENDING", "PROCESSING", "SUCCEEDED", "FAILED", "CANCELLED"])
      .optional(),
    startDate: dateInputSchema.optional(),
    endDate: dateInputSchema.optional(),
  })
  .strict()
  .superRefine((q, ctx) => {
    if (q.startDate && q.endDate) {
      if (new Date(q.endDate).getTime() < new Date(q.startDate).getTime()) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ["endDate"],
          message: "endDate must be on or after startDate",
        });
      }
    }
  });

export const reverseAllocationSchema = z
  .object({
    reason: z
      .string()
      .trim()
      .min(1, "Reversal reason is required")
      .max(500, "Reversal reason must be at most 500 characters"),
  })
  .strict();

export type CreateRefundInput = z.infer<typeof createRefundSchema>;
export type ListRefundsQuery = z.infer<typeof listRefundsQuerySchema>;
export type ReverseAllocationInput = z.infer<typeof reverseAllocationSchema>;

export const paymentTransitionSchema = z
  .object({
    toStatus: z.enum(["PROCESSING", "SUCCEEDED", "FAILED", "CANCELLED"]),
    reason: z.string().trim().min(1).max(500).optional(),
    reference: z.string().trim().min(1).max(128).optional(),
    version: z.number().int().min(1).optional(),
  })
  .strict()
  .superRefine((data, ctx) => {
    if (
      (data.toStatus === "FAILED" || data.toStatus === "CANCELLED") &&
      !data.reason
    ) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["reason"],
        message: `reason is required when transitioning payment to ${data.toStatus}`,
      });
    }
  });

export const refundTransitionSchema = z
  .object({
    toStatus: z.enum(["PROCESSING", "SUCCEEDED", "FAILED", "CANCELLED"]),
    reason: z.string().trim().min(1).max(500).optional(),
    providerReference: z.string().trim().min(1).max(128).optional(),
  })
  .strict()
  .superRefine((data, ctx) => {
    if (
      (data.toStatus === "FAILED" || data.toStatus === "CANCELLED") &&
      !data.reason
    ) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["reason"],
        message: `reason is required when transitioning refund to ${data.toStatus}`,
      });
    }
  });

export type PaymentTransitionInput = z.infer<typeof paymentTransitionSchema>;
export type RefundTransitionInput = z.infer<typeof refundTransitionSchema>;
