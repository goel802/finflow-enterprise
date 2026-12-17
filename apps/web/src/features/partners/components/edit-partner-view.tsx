"use client";

import { useState, type ReactNode } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { AlertCircle, ArrowLeft, CheckCircle2 } from "lucide-react";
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
import { Skeleton } from "@/components/ui/skeleton";
import {
  BUSINESS_TYPE_LABELS,
  PARTNER_TYPE_LABELS,
} from "../data/partners.mock";
import { usePartnerDetail, useUpdatePartner } from "../hooks/use-partners";
import {
  partnerEditSchema,
  type PartnerEditFormValues,
} from "../schemas/partner.schema";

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

function EditPartnerForm({
  partnerId,
  defaultValues,
}: {
  partnerId: string;
  defaultValues: PartnerEditFormValues;
}) {
  const router = useRouter();
  const updateMutation = useUpdatePartner(partnerId);
  const [feedback, setFeedback] = useState<{
    error: string | null;
    success: string | null;
  }>({ error: null, success: null });

  const {
    register,
    handleSubmit,
    formState: { errors },
  } = useForm<PartnerEditFormValues>({
    resolver: zodResolver(partnerEditSchema),
    defaultValues,
  });

  function onSubmit(values: PartnerEditFormValues) {
    setFeedback({ error: null, success: null });
    updateMutation.mutate(values, {
      onSuccess: () => {
        setFeedback({
          error: null,
          success: "Partner profile updated in session mock store. Redirecting...",
        });
        setTimeout(() => {
          router.push(`/partners/${partnerId}`);
        }, 500);
      },
      onError: (err) => {
        setFeedback({
          error: err instanceof Error ? err.message : "Update failed.",
          success: null,
        });
      },
    });
  }

  return (
    <form onSubmit={handleSubmit(onSubmit)} noValidate className="space-y-6">
      {feedback.error ? (
        <div
          role="alert"
          className="flex items-start gap-3 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-800"
        >
          <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-red-600" aria-hidden="true" />
          <p>{feedback.error}</p>
        </div>
      ) : null}
      {feedback.success ? (
        <div
          role="status"
          className="flex items-start gap-3 rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-900"
        >
          <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600" aria-hidden="true" />
          <p>{feedback.success}</p>
        </div>
      ) : null}

      <Card>
        <CardHeader>
          <div>
            <CardTitle>Personal &amp; Contact Information</CardTitle>
            <CardDescription>Primary partner representative.</CardDescription>
          </div>
        </CardHeader>
        <CardContent className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <Field id="firstName" label="First Name" required error={errors.firstName?.message}>
            <Input id="firstName" {...register("firstName")} />
          </Field>
          <Field id="lastName" label="Last Name" required error={errors.lastName?.message}>
            <Input id="lastName" {...register("lastName")} />
          </Field>
          <Field id="email" label="Email" required error={errors.email?.message}>
            <Input id="email" type="email" {...register("email")} />
          </Field>
          <Field id="phone" label="Phone" required error={errors.phone?.message}>
            <Input id="phone" type="tel" {...register("phone")} />
          </Field>
          <Field id="alternatePhone" label="Alternate Phone" error={errors.alternatePhone?.message}>
            <Input id="alternatePhone" type="tel" {...register("alternatePhone")} />
          </Field>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <div>
            <CardTitle>Business Information</CardTitle>
            <CardDescription>Entity registration and headquarters address.</CardDescription>
          </div>
        </CardHeader>
        <CardContent className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <Field id="companyName" label="Company Name" required error={errors.companyName?.message}>
            <Input id="companyName" {...register("companyName")} />
          </Field>
          <Field id="partnerType" label="Partner Type" required error={errors.partnerType?.message}>
            <Select id="partnerType" className="w-full" {...register("partnerType")}>
              {Object.entries(PARTNER_TYPE_LABELS).map(([val, lbl]) => (
                <option key={val} value={val}>
                  {lbl}
                </option>
              ))}
            </Select>
          </Field>
          <Field id="businessType" label="Business Type" required error={errors.businessType?.message}>
            <Select id="businessType" className="w-full" {...register("businessType")}>
              {Object.entries(BUSINESS_TYPE_LABELS).map(([val, lbl]) => (
                <option key={val} value={val}>
                  {lbl}
                </option>
              ))}
            </Select>
          </Field>
          <Field id="registrationNumber" label="Registration Number" required error={errors.registrationNumber?.message}>
            <Input id="registrationNumber" {...register("registrationNumber")} />
          </Field>
          <Field id="taxId" label="Tax Identification Number" required error={errors.taxId?.message}>
            <Input id="taxId" {...register("taxId")} />
          </Field>
          <Field id="website" label="Website" error={errors.website?.message}>
            <Input id="website" {...register("website")} />
          </Field>
          <div className="sm:col-span-2">
            <Field id="addressLine1" label="Business Address" required error={errors.addressLine1?.message}>
              <Input id="addressLine1" {...register("addressLine1")} />
            </Field>
          </div>
          <Field id="city" label="City" required error={errors.city?.message}>
            <Input id="city" {...register("city")} />
          </Field>
          <Field id="state" label="State / Province" required error={errors.state?.message}>
            <Input id="state" {...register("state")} />
          </Field>
          <Field id="postalCode" label="Postal Code" required error={errors.postalCode?.message}>
            <Input id="postalCode" {...register("postalCode")} />
          </Field>
          <Field id="country" label="Country" required error={errors.country?.message}>
            <Input id="country" {...register("country")} />
          </Field>
        </CardContent>
      </Card>

      <div className="flex items-center justify-end gap-2.5">
        <Button
          variant="outline"
          onClick={() => router.push(`/partners/${partnerId}`)}
          disabled={updateMutation.isPending}
        >
          Cancel
        </Button>
        <Button type="submit" disabled={updateMutation.isPending}>
          {updateMutation.isPending ? "Saving..." : "Save Changes"}
        </Button>
      </div>
    </form>
  );
}

export function EditPartnerView({ partnerId }: { partnerId: string }) {
  const { data, isLoading, isError, error } = usePartnerDetail(partnerId);

  if (isLoading) {
    return <Skeleton className="h-96 w-full rounded-xl" />;
  }

  if (isError || !data) {
    return (
      <Card className="border-red-200 bg-red-50/50">
        <CardContent className="p-6 text-sm text-red-800">
          {error instanceof Error ? error.message : "Partner not found."}
        </CardContent>
      </Card>
    );
  }

  const { partner } = data;
  const defaultValues: PartnerEditFormValues = {
    firstName: partner.firstName,
    lastName: partner.lastName,
    email: partner.email,
    phone: partner.phone,
    alternatePhone: partner.alternatePhone ?? "",
    companyName: partner.companyName,
    partnerType: partner.partnerType,
    businessType: partner.businessType,
    registrationNumber: partner.registrationNumber,
    taxId: partner.taxId,
    website: partner.website ?? "",
    addressLine1: partner.address.line1,
    city: partner.address.city,
    state: partner.address.state,
    postalCode: partner.address.postalCode,
    country: partner.address.country,
  };

  return (
    <div className="space-y-6">
      <div>
        <Link
          href={`/partners/${partner.id}`}
          className="mb-2 inline-flex items-center gap-1.5 text-xs font-medium text-slate-500 hover:text-slate-900"
        >
          <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
          Back to {partner.companyName}
        </Link>
        <h1 className="text-2xl font-semibold tracking-tight text-slate-900">
          Edit Partner
        </h1>
        <p className="mt-1 text-sm text-slate-500">
          Update profile and business details for {partner.id}.
        </p>
      </div>

      <EditPartnerForm partnerId={partner.id} defaultValues={defaultValues} />
    </div>
  );
}
