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
