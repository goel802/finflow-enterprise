import { z } from "zod";

export const paymentMethodTypeSchema = z.enum([
  "bank_transfer",
  "upi",
  "credit_card",
  "debit_card",
  "cheque",
  "cash",
  "other",
]);

export const recordManualPaymentSchema = z.object({
  invoiceId: z.string().trim().min(1, "Select an invoice."),
  amount: z.number().positive("Payment amount must be greater than zero."),
  currency: z.enum(["USD", "EUR", "GBP"]),
  paymentDate: z.string().trim().min(1, "Payment date is required."),
  paymentMethod: paymentMethodTypeSchema,
  transactionReference: z
    .string()
    .trim()
    .min(4, "Transaction reference must be at least 4 characters.")
    .max(60, "Transaction reference is too long."),
  notes: z.string().trim().max(300).optional().or(z.literal("")),
  attachmentReference: z.string().trim().max(120).optional().or(z.literal("")),
});

export type RecordManualPaymentValues = z.infer<
  typeof recordManualPaymentSchema
>;

export const requestRefundSchema = z.object({
  refundAmount: z.number().positive("Refund amount must be greater than zero."),
  refundReason: z
    .string()
    .trim()
    .min(5, "Provide a clear refund reason (at least 5 characters).")
    .max(300, "Refund reason is too long."),
});

export type RequestRefundValues = z.infer<typeof requestRefundSchema>;
