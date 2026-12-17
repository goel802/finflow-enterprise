"use client";

import type { ReactNode } from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { AlertCircle, CheckCircle2 } from "lucide-react";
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
import {
  CUSTOMER_SOURCE_LABELS,
  CUSTOMER_STATUS_LABELS,
  CUSTOMER_TYPE_LABELS,
  SALES_REPS,
} from "../data/customers.mock";
import {
  customerFormSchema,
  type CustomerFormValues,
} from "../schemas/customer.schema";

interface FormFieldProps {
  id: string;
  label: string;
  required?: boolean;
  error?: string;
  children: ReactNode;
}

function FormField({ id, label, required, error, children }: FormFieldProps) {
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

interface CustomerFormProps {
  mode: "create" | "edit";
  defaultValues?: Partial<CustomerFormValues>;
  isSubmitting: boolean;
  submitError?: string | null;
  submitSuccess?: string | null;
  onSubmit: (values: CustomerFormValues) => void;
  onCancel: () => void;
}

const EMPTY_DEFAULTS: CustomerFormValues = {
  firstName: "",
  lastName: "",
  email: "",
  phone: "",
  companyName: "",
  customerType: "enterprise",
  addressLine1: "",
  addressLine2: "",
  city: "",
  state: "",
  postalCode: "",
  country: "United States",
  assignedRep: SALES_REPS[0],
  status: "active",
  source: "direct_sales",
  notes: "",
};

export function CustomerForm({
  mode,
  defaultValues,
  isSubmitting,
  submitError,
  submitSuccess,
  onSubmit,
  onCancel,
}: CustomerFormProps) {
  const {
    register,
    handleSubmit,
    formState: { errors },
  } = useForm<CustomerFormValues>({
    resolver: zodResolver(customerFormSchema),
    defaultValues: { ...EMPTY_DEFAULTS, ...defaultValues },
  });

  return (
    <form
      onSubmit={handleSubmit(onSubmit)}
      noValidate
      className="space-y-6"
    >
      {submitError ? (
        <div
          role="alert"
          className="flex items-start gap-3 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-800"
        >
          <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-red-600" aria-hidden="true" />
          <p>{submitError}</p>
        </div>
      ) : null}

      {submitSuccess ? (
        <div
          role="status"
          className="flex items-start gap-3 rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-900"
        >
          <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600" aria-hidden="true" />
          <p>{submitSuccess}</p>
        </div>
      ) : null}

      {/* Section 1: Basic Information */}
      <Card>
        <CardHeader>
          <div>
            <CardTitle>Basic Information</CardTitle>
            <CardDescription>
              Primary contact details and organization classification.
            </CardDescription>
          </div>
        </CardHeader>
        <CardContent className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <FormField
            id="firstName"
            label="First Name"
            required
            error={errors.firstName?.message}
          >
            <Input
              id="firstName"
              placeholder="e.g. Claire"
              aria-invalid={Boolean(errors.firstName)}
              {...register("firstName")}
            />
          </FormField>

          <FormField
            id="lastName"
            label="Last Name"
            required
            error={errors.lastName?.message}
          >
            <Input
              id="lastName"
              placeholder="e.g. Montgomery"
              aria-invalid={Boolean(errors.lastName)}
              {...register("lastName")}
            />
          </FormField>

          <FormField
            id="email"
            label="Email"
            required
            error={errors.email?.message}
          >
            <Input
              id="email"
              type="email"
              placeholder="claire@company.com"
              aria-invalid={Boolean(errors.email)}
              {...register("email")}
            />
          </FormField>

          <FormField
            id="phone"
            label="Phone"
            required
            error={errors.phone?.message}
          >
            <Input
              id="phone"
              type="tel"
              placeholder="+1 (312) 555-0142"
              aria-invalid={Boolean(errors.phone)}
              {...register("phone")}
            />
          </FormField>

          <FormField
            id="companyName"
            label="Company Name"
            required
            error={errors.companyName?.message}
          >
            <Input
              id="companyName"
              placeholder="Northstar Logistics Inc."
              aria-invalid={Boolean(errors.companyName)}
              {...register("companyName")}
            />
          </FormField>

          <FormField
            id="customerType"
            label="Customer Type"
            required
            error={errors.customerType?.message}
          >
            <Select
              id="customerType"
              className="w-full"
              aria-invalid={Boolean(errors.customerType)}
              {...register("customerType")}
            >
              {Object.entries(CUSTOMER_TYPE_LABELS).map(([value, label]) => (
                <option key={value} value={value}>
                  {label}
                </option>
              ))}
            </Select>
          </FormField>
        </CardContent>
      </Card>

      {/* Section 2: Address Information */}
      <Card>
        <CardHeader>
          <div>
            <CardTitle>Address Information</CardTitle>
            <CardDescription>
              Registered corporate billing and headquarters address.
            </CardDescription>
          </div>
        </CardHeader>
        <CardContent className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <div className="sm:col-span-2">
            <FormField
              id="addressLine1"
              label="Address Line 1"
              required
              error={errors.addressLine1?.message}
            >
              <Input
                id="addressLine1"
                placeholder="400 N Michigan Ave"
                aria-invalid={Boolean(errors.addressLine1)}
                {...register("addressLine1")}
              />
            </FormField>
          </div>

          <div className="sm:col-span-2">
            <FormField
              id="addressLine2"
              label="Address Line 2"
              error={errors.addressLine2?.message}
            >
              <Input
                id="addressLine2"
                placeholder="Suite, floor, or building (optional)"
                aria-invalid={Boolean(errors.addressLine2)}
                {...register("addressLine2")}
              />
            </FormField>
          </div>

          <FormField
            id="city"
            label="City"
            required
            error={errors.city?.message}
          >
            <Input
              id="city"
              placeholder="Chicago"
              aria-invalid={Boolean(errors.city)}
              {...register("city")}
            />
          </FormField>

          <FormField
            id="state"
            label="State / Province"
            required
            error={errors.state?.message}
          >
            <Input
              id="state"
              placeholder="IL"
              aria-invalid={Boolean(errors.state)}
              {...register("state")}
            />
          </FormField>

          <FormField
            id="postalCode"
            label="Postal Code"
            required
            error={errors.postalCode?.message}
          >
            <Input
              id="postalCode"
              placeholder="60611"
              aria-invalid={Boolean(errors.postalCode)}
              {...register("postalCode")}
            />
          </FormField>

          <FormField
            id="country"
            label="Country"
            required
            error={errors.country?.message}
          >
            <Input
              id="country"
              placeholder="United States"
              aria-invalid={Boolean(errors.country)}
              {...register("country")}
            />
          </FormField>
        </CardContent>
      </Card>

      {/* Section 3: Business Information */}
      <Card>
        <CardHeader>
          <div>
            <CardTitle>Business Information</CardTitle>
            <CardDescription>
              Account ownership, lifecycle status, and acquisition source.
            </CardDescription>
          </div>
        </CardHeader>
        <CardContent className="grid grid-cols-1 gap-4 sm:grid-cols-3">
          <FormField
            id="assignedRep"
            label="Assigned Sales Representative"
            required
            error={errors.assignedRep?.message}
          >
            <Select
              id="assignedRep"
              className="w-full"
              aria-invalid={Boolean(errors.assignedRep)}
              {...register("assignedRep")}
            >
              {SALES_REPS.map((rep) => (
                <option key={rep} value={rep}>
                  {rep}
                </option>
              ))}
            </Select>
          </FormField>

          <FormField
            id="status"
            label="Customer Status"
            required
            error={errors.status?.message}
          >
            <Select
              id="status"
              className="w-full"
              aria-invalid={Boolean(errors.status)}
              {...register("status")}
            >
              {Object.entries(CUSTOMER_STATUS_LABELS).map(([value, label]) => (
                <option key={value} value={value}>
                  {label}
                </option>
              ))}
            </Select>
          </FormField>

          <FormField
            id="source"
            label="Source"
            required
            error={errors.source?.message}
          >
            <Select
              id="source"
              className="w-full"
              aria-invalid={Boolean(errors.source)}
              {...register("source")}
            >
              {Object.entries(CUSTOMER_SOURCE_LABELS).map(([value, label]) => (
                <option key={value} value={value}>
                  {label}
                </option>
              ))}
            </Select>
          </FormField>

          <div className="sm:col-span-3">
            <FormField
              id="notes"
              label="Notes"
              error={errors.notes?.message}
            >
              <Textarea
                id="notes"
                placeholder="Billing terms, compliance requirements, or onboarding context..."
                aria-invalid={Boolean(errors.notes)}
                {...register("notes")}
              />
            </FormField>
          </div>
        </CardContent>
      </Card>

      {/* Actions */}
      <div className="flex flex-col-reverse items-stretch justify-between gap-3 sm:flex-row sm:items-center">
        <p className="text-xs text-slate-500">
          Mock mode: changes are stored in your active browser session only.
        </p>
        <div className="flex items-center justify-end gap-2.5">
          <Button
            variant="outline"
            onClick={onCancel}
            disabled={isSubmitting}
          >
            Cancel
          </Button>
          <Button type="submit" disabled={isSubmitting}>
            {isSubmitting
              ? "Saving..."
              : mode === "create"
                ? "Save Customer"
                : "Save Changes"}
          </Button>
        </div>
      </div>
    </form>
  );
}
