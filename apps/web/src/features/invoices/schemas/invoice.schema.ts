import { z } from "zod";

export const discountTypeSchema = z.enum(["none", "percentage", "fixed"]);
export const invoiceCurrencySchema = z.enum(["USD", "EUR", "GBP"]);

export const invoiceLineItemSchema = z
  .object({
    description: z.string().trim().min(2, "Line description is required."),
    quantity: z.number().positive("Quantity must be greater than 0."),
    unitPrice: z.number().nonnegative("Unit price cannot be negative."),
    discountType: discountTypeSchema,
    discountValue: z.number().nonnegative("Discount cannot be negative."),
    taxRatePercent: z
      .number()
      .min(0, "Tax rate cannot be negative.")
      .max(100, "Tax rate cannot exceed 100%."),
  })
  .refine(
    (item) => item.discountType !== "percentage" || item.discountValue <= 100,
    {
      message: "Percentage discount cannot exceed 100%.",
      path: ["discountValue"],
    }
  )
  .refine(
    (item) =>
      item.discountType !== "fixed" ||
      item.discountValue <= item.quantity * item.unitPrice,
    {
      message: "Fixed discount cannot exceed line subtotal.",
      path: ["discountValue"],
    }
  );

export const invoiceFormSchema = z
  .object({
    customerId: z.string().trim().min(1, "Select an existing customer."),
    customerName: z.string().trim().min(2, "Customer name is required."),
    customerEmail: z.string().trim().email("Valid customer email is required."),
    contactPerson: z.string().trim().min(2, "Contact person is required."),
    billingAddress: z.string().trim().min(5, "Billing address is required."),
    invoiceDate: z.string().trim().min(1, "Invoice date is required."),
    dueDate: z.string().trim().min(1, "Due date is required."),
    paymentTerms: z.string().trim().min(2, "Payment terms are required."),
    purchaseOrderNumber: z.string().trim().optional().or(z.literal("")),
    currency: invoiceCurrencySchema,
    notes: z.string().trim().max(500).optional().or(z.literal("")),
    paymentInstructions: z.string().trim().max(500).optional().or(z.literal("")),
    templateId: z.string().trim().optional().or(z.literal("")),
    lineItems: z
      .array(invoiceLineItemSchema)
      .min(1, "Add at least one line item."),
  })
  .refine((data) => data.dueDate >= data.invoiceDate, {
    message: "Due date cannot be earlier than invoice date.",
    path: ["dueDate"],
  });

export type InvoiceFormValues = z.infer<typeof invoiceFormSchema>;

export const recordPaymentSchema = z.object({
  amount: z.number().positive("Payment amount must be greater than zero."),
  paymentDate: z.string().trim().min(1, "Payment date is required."),
  paymentMethod: z.enum(["ach", "wire", "card", "check", "mock_settlement"]),
  transactionReference: z
    .string()
    .trim()
    .min(4, "Transaction reference is required."),
  notes: z.string().trim().max(300).optional().or(z.literal("")),
});

export type RecordPaymentFormValues = z.infer<typeof recordPaymentSchema>;
