"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ArrowLeft } from "lucide-react";
import { buttonVariants } from "@/components/ui/button";
import { useCreateCustomer } from "../hooks/use-customers";
import { CustomerForm } from "./customer-form";
import type { CustomerFormValues } from "../schemas/customer.schema";

export function CreateCustomerView() {
  const router = useRouter();
  const createMutation = useCreateCustomer();
  const [feedback, setFeedback] = useState<{
    error: string | null;
    success: string | null;
  }>({ error: null, success: null });

  function handleSubmit(values: CustomerFormValues) {
    setFeedback({ error: null, success: null });
    createMutation.mutate(values, {
      onSuccess: (created) => {
        setFeedback({
          error: null,
          success: `Customer ${created.firstName} ${created.lastName} (${created.id}) created in session mock store. Redirecting...`,
        });
        setTimeout(() => {
          router.push(`/customers/${created.id}`);
        }, 500);
      },
      onError: (err) => {
        setFeedback({
          error:
            err instanceof Error
              ? err.message
              : "Unable to create customer.",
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
            href="/customers"
            className="mb-2 inline-flex items-center gap-1.5 text-xs font-medium text-slate-500 hover:text-slate-900"
          >
            <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
            Back to Customers
          </Link>
          <h1 className="text-2xl font-semibold tracking-tight text-slate-900">
            Add Customer
          </h1>
          <p className="mt-1 text-sm text-slate-500">
            Create a new enterprise or partner-referred customer account.
          </p>
        </div>

        <Link
          href="/customers"
          className={buttonVariants({ variant: "outline", size: "sm" })}
        >
          Cancel
        </Link>
      </div>

      <CustomerForm
        mode="create"
        isSubmitting={createMutation.isPending}
        submitError={feedback.error}
        submitSuccess={feedback.success}
        onSubmit={handleSubmit}
        onCancel={() => router.push("/customers")}
      />
    </div>
  );
}
