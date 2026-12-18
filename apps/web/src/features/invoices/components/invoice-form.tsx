"use client";

import type { ReactNode } from "react";
import { useFieldArray, useForm, useWatch } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { AlertCircle, CheckCircle2, Plus, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select } from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import { useCustomers } from "@/features/customers/hooks/use-customers";
import { formatCurrency } from "@/lib/utils";
import {
  invoiceFormSchema,
  type InvoiceFormValues,
} from "../schemas/invoice.schema";
import { calculateInvoiceTotals } from "../utils/invoice.utils";

function Field({
  id,
  label,
  required,
  error,
  children,
}: {
  id: string;
  label: string;
  required?: boolean;
  error?: string;
  children: ReactNode;
}) {
  return (
    <div className="space-y-1.5">
      <Label htmlFor={id} required={required}>
        {label}
      </Label>
      {children}
      {error ? (
        <p role="alert" className="text-xs font-medium text-red-600">
          {error}
        </p>
      ) : null}
    </div>
  );
}

interface InvoiceFormProps {
  mode: "create" | "edit";
  defaultValues?: Partial<InvoiceFormValues>;
  isSubmitting: boolean;
  submitError?: string | null;
  submitSuccess?: string | null;
  onSubmit: (values: InvoiceFormValues) => void;
  onCancel: () => void;
}

const EMPTY_DEFAULTS: InvoiceFormValues = {
  customerId: "",
  customerName: "",
  customerEmail: "",
  contactPerson: "",
  billingAddress: "",
  invoiceDate: "2026-12-18",
  dueDate: "2027-01-17",
  paymentTerms: "Net 30",
  purchaseOrderNumber: "",
  currency: "USD",
  notes: "",
  paymentInstructions: "Remit via ACH / Wire to FinFlow Mock Treasury.",
  templateId: "",
  lineItems: [
    {
      description: "Enterprise Platform Subscription",
      quantity: 1,
      unitPrice: 5000,
      discountType: "none",
      discountValue: 0,
      taxRatePercent: 8,
    },
  ],
};

export function InvoiceForm({
  mode,
  defaultValues,
  isSubmitting,
  submitError,
  submitSuccess,
  onSubmit,
  onCancel,
}: InvoiceFormProps) {
  const { data: customerData } = useCustomers({ pageSize: 50 });
  const customers = customerData?.items ?? [];

  const {
    register,
    control,
    setValue,
    handleSubmit,
    formState: { errors },
  } = useForm<InvoiceFormValues>({
    resolver: zodResolver(invoiceFormSchema),
    defaultValues: { ...EMPTY_DEFAULTS, ...defaultValues },
  });

  const { fields, append, remove } = useFieldArray({
    control,
    name: "lineItems",
  });

  const watchedLineItems = useWatch({ control, name: "lineItems" }) ?? [];
  const watchedCurrency = useWatch({ control, name: "currency" }) ?? "USD";

  let liveTotals = {
    subtotal: 0,
    discountTotal: 0,
    taxTotal: 0,
    invoiceTotal: 0,
  };
  try {
    if (watchedLineItems.length > 0) {
      liveTotals = calculateInvoiceTotals(
        watchedLineItems.map((li) => ({
          description: li.description || "Item",
          quantity: Number(li.quantity) > 0 ? Number(li.quantity) : 1,
          unitPrice: Number(li.unitPrice) >= 0 ? Number(li.unitPrice) : 0,
          discountType: li.discountType ?? "none",
          discountValue:
            Number(li.discountValue) >= 0 ? Number(li.discountValue) : 0,
          taxRatePercent:
            Number(li.taxRatePercent) >= 0 && Number(li.taxRatePercent) <= 100
              ? Number(li.taxRatePercent)
              : 0,
        }))
      );
    }
  } catch {
    // Keep last safe fallback if mid-typing an invalid combination
  }

  function handleCustomerSelect(selectedId: string) {
    setValue("customerId", selectedId, { shouldValidate: true });
    const found = customers.find((c) => c.id === selectedId);
    if (found) {
      setValue("customerName", found.companyName, { shouldValidate: true });
      setValue("customerEmail", found.email, { shouldValidate: true });
      setValue(
        "contactPerson",
        `${found.firstName} ${found.lastName}`,
        { shouldValidate: true }
      );
      setValue(
        "billingAddress",
        `${found.address.line1}${found.address.line2 ? `, ${found.address.line2}` : ""}, ${found.address.city}, ${found.address.state} ${found.address.postalCode}, ${found.address.country}`,
        { shouldValidate: true }
      );
    }
  }

  return (
    <form onSubmit={handleSubmit(onSubmit)} noValidate className="space-y-6">
      {submitError ? (
        <div
          role="alert"
          className="flex items-start gap-2.5 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-800"
        >
          <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-red-600" aria-hidden="true" />
          <p>{submitError}</p>
        </div>
      ) : null}

      {submitSuccess ? (
        <div
          role="status"
          className="flex items-start gap-2.5 rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-900"
        >
          <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600" aria-hidden="true" />
          <p>{submitSuccess}</p>
        </div>
      ) : null}

      {/* Customer Information */}
      <Card>
        <CardHeader>
          <div>
            <CardTitle>Customer Information</CardTitle>
            <CardDescription>
              Select an existing customer from the Customer Management directory.
            </CardDescription>
          </div>
        </CardHeader>
        <CardContent className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <Field
            id="customerId"
            label="Existing Customer"
            required
            error={errors.customerId?.message}
          >
            <Select
              id="customerId"
              className="w-full"
              value={useWatch({ control, name: "customerId" }) ?? ""}
              onChange={(e) => handleCustomerSelect(e.target.value)}
            >
              <option value="">Select a customer...</option>
              {customers.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.companyName} ({c.id})
                </option>
              ))}
            </Select>
          </Field>

          <Field
            id="contactPerson"
            label="Contact Person"
            required
            error={errors.contactPerson?.message}
          >
            <Input id="contactPerson" {...register("contactPerson")} />
          </Field>

          <Field
            id="customerEmail"
            label="Customer Email"
            required
            error={errors.customerEmail?.message}
          >
            <Input id="customerEmail" type="email" {...register("customerEmail")} />
          </Field>

          <Field
            id="billingAddress"
            label="Billing Address"
            required
            error={errors.billingAddress?.message}
          >
            <Input id="billingAddress" {...register("billingAddress")} />
          </Field>
        </CardContent>
      </Card>

      {/* Invoice Details */}
      <Card>
        <CardHeader>
          <div>
            <CardTitle>Invoice Information</CardTitle>
            <CardDescription>
              Official invoice numbers are generated only when an approved invoice is issued.
            </CardDescription>
          </div>
        </CardHeader>
        <CardContent className="grid grid-cols-1 gap-4 sm:grid-cols-3">
          <Field
            id="invoiceDate"
            label="Invoice Date"
            required
            error={errors.invoiceDate?.message}
          >
            <Input id="invoiceDate" type="date" {...register("invoiceDate")} />
          </Field>

          <Field
            id="dueDate"
            label="Due Date"
            required
            error={errors.dueDate?.message}
          >
            <Input id="dueDate" type="date" {...register("dueDate")} />
          </Field>

          <Field
            id="currency"
            label="Currency"
            required
            error={errors.currency?.message}
          >
            <Select id="currency" className="w-full" {...register("currency")}>
              <option value="USD">USD ($)</option>
              <option value="EUR">EUR (€)</option>
              <option value="GBP">GBP (£)</option>
            </Select>
          </Field>

          <Field
            id="paymentTerms"
            label="Payment Terms"
            required
            error={errors.paymentTerms?.message}
          >
            <Input id="paymentTerms" placeholder="Net 30" {...register("paymentTerms")} />
          </Field>

          <Field
            id="purchaseOrderNumber"
            label="Purchase Order Number"
            error={errors.purchaseOrderNumber?.message}
          >
            <Input id="purchaseOrderNumber" placeholder="Optional PO #" {...register("purchaseOrderNumber")} />
          </Field>
        </CardContent>
      </Card>

      {/* Line Items */}
      <Card>
        <CardHeader>
          <div>
            <CardTitle>Line Items &amp; Configurable Tax</CardTitle>
            <CardDescription>
              Add line items with configurable per-line discounts and tax rates.
            </CardDescription>
          </div>
          <Button
            variant="outline"
            size="sm"
            onClick={() =>
              append({
                description: "",
                quantity: 1,
                unitPrice: 0,
                discountType: "none",
                discountValue: 0,
                taxRatePercent: 0,
              })
            }
          >
            <Plus className="h-3.5 w-3.5" aria-hidden="true" />
            Add Line Item
          </Button>
        </CardHeader>
        <CardContent className="space-y-4">
          {errors.lineItems?.message ? (
            <p role="alert" className="text-xs font-medium text-red-600">
              {errors.lineItems.message}
            </p>
          ) : null}

          {fields.map((field, index) => {
            const itemErr = errors.lineItems?.[index];
            return (
              <div
                key={field.id}
                className="grid grid-cols-1 gap-3 rounded-xl border border-slate-200 bg-slate-50/50 p-4 lg:grid-cols-12"
              >
                <div className="lg:col-span-4">
                  <Field
                    id={`li-desc-${index}`}
                    label="Description"
                    required
                    error={itemErr?.description?.message}
                  >
                    <Input
                      id={`li-desc-${index}`}
                      placeholder="Service or product description"
                      {...register(`lineItems.${index}.description`)}
                    />
                  </Field>
                </div>

                <div className="lg:col-span-1">
                  <Field
                    id={`li-qty-${index}`}
                    label="Qty"
                    required
                    error={itemErr?.quantity?.message}
                  >
                    <Input
                      id={`li-qty-${index}`}
                      type="number"
                      min={1}
                      step="1"
                      {...register(`lineItems.${index}.quantity`, {
                        valueAsNumber: true,
                      })}
                    />
                  </Field>
                </div>

                <div className="lg:col-span-2">
                  <Field
                    id={`li-price-${index}`}
                    label="Unit Price"
                    required
                    error={itemErr?.unitPrice?.message}
                  >
                    <Input
                      id={`li-price-${index}`}
                      type="number"
                      min={0}
                      step="0.01"
                      {...register(`lineItems.${index}.unitPrice`, {
                        valueAsNumber: true,
                      })}
                    />
                  </Field>
                </div>

                <div className="lg:col-span-2">
                  <Field
                    id={`li-dtype-${index}`}
                    label="Discount Type"
                    error={itemErr?.discountType?.message}
                  >
                    <Select
                      id={`li-dtype-${index}`}
                      className="w-full"
                      {...register(`lineItems.${index}.discountType`)}
                    >
                      <option value="none">None</option>
                      <option value="percentage">Percent (%)</option>
                      <option value="fixed">Fixed</option>
                    </Select>
                  </Field>
                </div>

                <div className="lg:col-span-1">
                  <Field
                    id={`li-dval-${index}`}
                    label="Disc."
                    error={itemErr?.discountValue?.message}
                  >
                    <Input
                      id={`li-dval-${index}`}
                      type="number"
                      min={0}
                      step="0.01"
                      {...register(`lineItems.${index}.discountValue`, {
                        valueAsNumber: true,
                      })}
                    />
                  </Field>
                </div>

                <div className="lg:col-span-1">
                  <Field
                    id={`li-tax-${index}`}
                    label="Tax %"
                    error={itemErr?.taxRatePercent?.message}
                  >
                    <Input
                      id={`li-tax-${index}`}
                      type="number"
                      min={0}
                      max={100}
                      step="0.1"
                      {...register(`lineItems.${index}.taxRatePercent`, {
                        valueAsNumber: true,
                      })}
                    />
                  </Field>
                </div>

                <div className="flex items-end justify-end lg:col-span-1">
                  <Button
                    variant="ghost"
                    size="icon"
                    disabled={fields.length <= 1}
                    onClick={() => remove(index)}
                    aria-label={`Remove line item ${index + 1}`}
                    className="text-red-600 hover:bg-red-50"
                  >
                    <Trash2 className="h-4 w-4" aria-hidden="true" />
                  </Button>
                </div>
              </div>
            );
          })}

          {/* Totals Summary */}
          <div className="flex justify-end">
            <dl className="w-full max-w-xs space-y-2 rounded-xl border border-slate-200 bg-white p-4 text-sm">
              <div className="flex justify-between">
                <dt className="text-slate-500">Subtotal</dt>
                <dd className="font-medium tabular-nums">
                  {formatCurrency(liveTotals.subtotal, { currency: watchedCurrency })}
                </dd>
              </div>
              <div className="flex justify-between">
                <dt className="text-slate-500">Discount</dt>
                <dd className="text-slate-600 tabular-nums">
                  -{formatCurrency(liveTotals.discountTotal, { currency: watchedCurrency })}
                </dd>
              </div>
              <div className="flex justify-between">
                <dt className="text-slate-500">Tax</dt>
                <dd className="text-slate-600 tabular-nums">
                  {formatCurrency(liveTotals.taxTotal, { currency: watchedCurrency })}
                </dd>
              </div>
              <div className="flex justify-between border-t border-slate-200 pt-2">
                <dt className="font-semibold text-slate-900">Invoice Total</dt>
                <dd className="text-base font-semibold text-blue-700 tabular-nums">
                  {formatCurrency(liveTotals.invoiceTotal, { currency: watchedCurrency })}
                </dd>
              </div>
            </dl>
          </div>
        </CardContent>
      </Card>

      {/* Notes & Instructions */}
      <Card>
        <CardHeader>
          <CardTitle>Notes &amp; Payment Instructions</CardTitle>
        </CardHeader>
        <CardContent className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <Field id="paymentInstructions" label="Payment Instructions" error={errors.paymentInstructions?.message}>
            <Textarea id="paymentInstructions" {...register("paymentInstructions")} />
          </Field>
          <Field id="notes" label="Customer Notes" error={errors.notes?.message}>
            <Textarea id="notes" {...register("notes")} />
          </Field>
        </CardContent>
      </Card>

      <div className="flex flex-col-reverse items-stretch justify-between gap-3 sm:flex-row sm:items-center">
        <p className="text-xs text-slate-500">
          Mock mode: draft invoices are stored in your active browser session only.
        </p>
        <div className="flex items-center justify-end gap-2.5">
          <Button variant="outline" onClick={onCancel} disabled={isSubmitting}>
            Cancel
          </Button>
          <Button type="submit" disabled={isSubmitting}>
            {isSubmitting
              ? "Saving..."
              : mode === "create"
                ? "Save Draft Invoice"
                : "Save Draft Changes"}
          </Button>
        </div>
      </div>
    </form>
  );
}
