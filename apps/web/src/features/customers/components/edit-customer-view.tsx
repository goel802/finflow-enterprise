"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { AlertCircle, ArrowLeft } from "lucide-react";
import { Button, buttonVariants } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { useCustomerDetail, useUpdateCustomer } from "../hooks/use-customers";
import { CustomerForm } from "./customer-form";
import type { CustomerFormValues } from "../schemas/customer.schema";

interface EditCustomerViewProps {
  customerId: string;
}

export function EditCustomerView({ customerId }: EditCustomerViewProps) {
  const router = useRouter();
  const { data, isLoading, isError, error } = useCustomerDetail(customerId);
  const updateMutation = useUpdateCustomer(customerId);
  const [feedback, setFeedback] = useState<{
    error: string | null;
    success: string | null;
  }>({ error: null, success: null });

  if (isLoading) {
    return (
      <div className="space-y-6">
        <Skeleton className="h-14 w-64 rounded-xl" />
        <Skeleton className="h-64 w-full rounded-xl" />
        <Skeleton className="h-64 w-full rounded-xl" />
      </div>
    );
  }

  if (isError || !data) {
    return (
      <Card className="border-red-200 bg-red-50/50">
        <CardContent className="flex flex-col items-start justify-between gap-4 p-6 sm:flex-row sm:items-center">
          <div className="flex items-center gap-3">
            <AlertCircle className="h-5 w-5 text-red-600" aria-hidden="true" />
            <div>
              <p className="text-sm font-semibold text-red-900">
                Customer not found
              </p>
              <p className="text-xs text-red-700">
                {error instanceof Error
                  ? error.message
                  : "Unable to load customer for editing."}
              </p>
            </div>
          </div>
          <Button
            variant="outline"
            size="sm"
            onClick={() => router.push("/customers")}
          >
            Back to Customers
          </Button>
        </CardContent>
      </Card>
    );
  }

  const { customer } = data;

  const defaultValues: CustomerFormValues = {
    firstName: customer.firstName,
    lastName: customer.lastName,
    email: customer.email,
    phone: customer.phone,
    companyName: customer.companyName,
    customerType: customer.customerType,
    addressLine1: customer.address.line1,
    addressLine2: customer.address.line2 ?? "",
    city: customer.address.city,
    state: customer.address.state,
    postalCode: customer.address.postalCode,
    country: customer.address.country,
    assignedRep: customer.assignedRep,
    status: customer.status,
    source: customer.source,
    notes: customer.notes,
  };

  function handleSubmit(values: CustomerFormValues) {
    setFeedback({ error: null, success: null });
    updateMutation.mutate(values, {
      onSuccess: (updated) => {
        setFeedback({
          error: null,
          success: `Updated ${updated.firstName} ${updated.lastName} (${updated.id}) in session mock store. Redirecting...`,
        });
        setTimeout(() => {
          router.push(`/customers/${updated.id}`);
        }, 500);
      },
      onError: (err) => {
        setFeedback({
          error:
            err instanceof Error
              ? err.message
              : "Unable to update customer.",
          success: null,
        });
      },
    });
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <Link
            href={`/customers/${customer.id}`}
            className="mb-2 inline-flex items-center gap-1.5 text-xs font-medium text-slate-500 hover:text-slate-900"
          >
            <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
            Back to {customer.firstName} {customer.lastName}
          </Link>
          <h1 className="text-2xl font-semibold tracking-tight text-slate-900">
            Edit Customer
          </h1>
          <p className="mt-1 text-sm text-slate-500">
            Update profile, billing address, and ownership for {customer.id}.
          </p>
        </div>

        <Link
          href={`/customers/${customer.id}`}
          className={buttonVariants({ variant: "outline", size: "sm" })}
        >
          Cancel
        </Link>
      </div>

      <CustomerForm
        mode="edit"
        defaultValues={defaultValues}
        isSubmitting={updateMutation.isPending}
        submitError={feedback.error}
        submitSuccess={feedback.success}
        onSubmit={handleSubmit}
        onCancel={() => router.push(`/customers/${customer.id}`)}
      />
    </div>
  );
}
