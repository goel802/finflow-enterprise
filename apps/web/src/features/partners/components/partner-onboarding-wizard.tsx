"use client";

import { useState, type ReactNode } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import {
  AlertCircle,
  ArrowLeft,
  Check,
  CheckCircle2,
  Lock,
} from "lucide-react";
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
import {
  BANK_ACCOUNT_TYPE_LABELS,
  BUSINESS_TYPE_LABELS,
  PARTNER_TYPE_LABELS,
} from "../data/partners.mock";
import { useOnboardPartner } from "../hooks/use-partners";
import {
  partnerOnboardingSchema,
  type PartnerOnboardingFormValues,
} from "../schemas/partner.schema";
import { maskAccountNumber } from "../utils/partner.utils";
import { cn } from "@/lib/utils";

const STEPS = [
  { id: 0, title: "Personal", subtitle: "Primary contact" },
  { id: 1, title: "Business", subtitle: "Entity & address" },
  { id: 2, title: "Banking", subtitle: "Payout account" },
  { id: 3, title: "Commission", subtitle: "Rate & dates" },
  { id: 4, title: "Documents", subtitle: "KYB package" },
  { id: 5, title: "Review", subtitle: "Confirm & submit" },
] as const;

const STEP_FIELDS: Record<number, (keyof PartnerOnboardingFormValues)[]> = {
  0: ["firstName", "lastName", "email", "phone", "alternatePhone"],
  1: [
    "companyName",
    "partnerType",
    "businessType",
    "registrationNumber",
    "taxId",
    "website",
    "addressLine1",
    "city",
    "state",
    "postalCode",
    "country",
  ],
  2: [
    "accountHolderName",
    "bankName",
    "accountNumber",
    "ifscCode",
    "accountType",
  ],
  3: [
    "commissionType",
    "commissionValue",
    "effectiveFrom",
    "effectiveUntil",
    "commissionStatus",
  ],
  4: [
    "businessRegistrationDoc",
    "taxCertificateDoc",
    "identityProofDoc",
    "addressProofDoc",
    "bankVerificationDoc",
  ],
};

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

export function PartnerOnboardingWizard() {
  const router = useRouter();
  const onboardMutation = useOnboardPartner();
  const [step, setStep] = useState(0);
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [submitSuccess, setSubmitSuccess] = useState<string | null>(null);

  const {
    register,
    trigger,
    getValues,
    handleSubmit,
    formState: { errors },
  } = useForm<PartnerOnboardingFormValues>({
    resolver: zodResolver(partnerOnboardingSchema),
    defaultValues: {
      firstName: "",
      lastName: "",
      email: "",
      phone: "",
      alternatePhone: "",
      companyName: "",
      partnerType: "channel",
      businessType: "corporation",
      registrationNumber: "",
      taxId: "",
      website: "",
      addressLine1: "",
      city: "",
      state: "",
      postalCode: "",
      country: "United States",
      accountHolderName: "",
      bankName: "",
      accountNumber: "",
      ifscCode: "",
      accountType: "corporate_treasury",
      commissionType: "percentage",
      commissionValue: 10,
      effectiveFrom: "2026-12-01",
      effectiveUntil: "",
      commissionStatus: "active",
      businessRegistrationDoc: "Business_Registration_Demo.pdf",
      taxCertificateDoc: "Tax_Certificate_Demo.pdf",
      identityProofDoc: "Identity_Proof_Demo.pdf",
      addressProofDoc: "Address_Proof_Demo.pdf",
      bankVerificationDoc: "Bank_Verification_Demo.pdf",
    },
  });

  async function handleNext() {
    const fields = STEP_FIELDS[step];
    if (fields) {
      const valid = await trigger(fields);
      if (!valid) return;
    }
    setStep((prev) => Math.min(STEPS.length - 1, prev + 1));
  }

  function handlePrevious() {
    setStep((prev) => Math.max(0, prev - 1));
  }

  function onSubmit(values: PartnerOnboardingFormValues) {
    setSubmitError(null);
    setSubmitSuccess(null);
    onboardMutation.mutate(values, {
      onSuccess: (created) => {
        setSubmitSuccess(
          `Partner ${created.companyName} (${created.id}) registered in session mock store with status Pending Review.`
        );
        setTimeout(() => {
          router.push(`/partners/${created.id}`);
        }, 600);
      },
      onError: (err) => {
        setSubmitError(
          err instanceof Error ? err.message : "Failed to onboard partner."
        );
      },
    });
  }

  const values = getValues();
  const maskedPreview = maskAccountNumber(values.accountNumber || "0000").masked;

  return (
    <div className="space-y-6">
      <div>
        <Link
          href="/partners"
          className="mb-2 inline-flex items-center gap-1.5 text-xs font-medium text-slate-500 hover:text-slate-900"
        >
          <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
          Back to Partners
        </Link>
        <h1 className="text-2xl font-semibold tracking-tight text-slate-900">
          Partner Onboarding
        </h1>
        <p className="mt-1 text-sm text-slate-500">
          Complete all 5 onboarding sections and review before submitting for KYB verification.
        </p>
      </div>

      {/* Step progress indicator */}
      <nav aria-label="Onboarding steps">
        <ol className="grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-6">
          {STEPS.map((item) => {
            const isCompleted = item.id < step;
            const isCurrent = item.id === step;
            return (
              <li key={item.id}>
                <button
                  type="button"
                  onClick={() => {
                    if (item.id <= step) setStep(item.id);
                  }}
                  disabled={item.id > step}
                  className={cn(
                    "flex w-full items-center gap-2.5 rounded-xl border px-3 py-2.5 text-left transition-colors",
                    isCurrent
                      ? "border-blue-600 bg-blue-50/70 text-blue-900"
                      : isCompleted
                        ? "border-emerald-200 bg-emerald-50/60 text-emerald-900 cursor-pointer"
                        : "border-slate-200 bg-white text-slate-400"
                  )}
                >
                  <span
                    className={cn(
                      "flex h-6 w-6 shrink-0 items-center justify-center rounded-full text-xs font-semibold",
                      isCurrent
                        ? "bg-blue-600 text-white"
                        : isCompleted
                          ? "bg-emerald-600 text-white"
                          : "bg-slate-100 text-slate-500"
                    )}
                  >
                    {isCompleted ? (
                      <Check className="h-3.5 w-3.5" aria-hidden="true" />
                    ) : (
                      item.id + 1
                    )}
                  </span>
                  <div className="min-w-0">
                    <p className="truncate text-xs font-semibold">
                      {item.title}
                    </p>
                    <p className="truncate text-[11px] opacity-75">
                      {item.subtitle}
                    </p>
                  </div>
                </button>
              </li>
            );
          })}
        </ol>
      </nav>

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

      <form onSubmit={handleSubmit(onSubmit)} noValidate className="space-y-6">
        {step === 0 ? (
          <Card>
            <CardHeader>
              <div>
                <CardTitle>Section A: Personal Information</CardTitle>
                <CardDescription>
                  Primary authorized representative for the partner organization.
                </CardDescription>
              </div>
            </CardHeader>
            <CardContent className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <Field
                id="firstName"
                label="First Name"
                required
                error={errors.firstName?.message}
              >
                <Input id="firstName" {...register("firstName")} />
              </Field>
              <Field
                id="lastName"
                label="Last Name"
                required
                error={errors.lastName?.message}
              >
                <Input id="lastName" {...register("lastName")} />
              </Field>
              <Field
                id="email"
                label="Email"
                required
                error={errors.email?.message}
              >
                <Input id="email" type="email" {...register("email")} />
              </Field>
              <Field
                id="phone"
                label="Phone"
                required
                error={errors.phone?.message}
              >
                <Input id="phone" type="tel" {...register("phone")} />
              </Field>
              <Field
                id="alternatePhone"
                label="Alternate Phone"
                error={errors.alternatePhone?.message}
              >
                <Input
                  id="alternatePhone"
                  type="tel"
                  placeholder="Optional"
                  {...register("alternatePhone")}
                />
              </Field>
            </CardContent>
          </Card>
        ) : null}

        {step === 1 ? (
          <Card>
            <CardHeader>
              <div>
                <CardTitle>Section B: Business Information</CardTitle>
                <CardDescription>
                  Corporate registration, tax identifiers, and headquarters address.
                </CardDescription>
              </div>
            </CardHeader>
            <CardContent className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <Field
                id="companyName"
                label="Company Name"
                required
                error={errors.companyName?.message}
              >
                <Input id="companyName" {...register("companyName")} />
              </Field>
              <Field
                id="partnerType"
                label="Partner Type"
                required
                error={errors.partnerType?.message}
              >
                <Select id="partnerType" className="w-full" {...register("partnerType")}>
                  {Object.entries(PARTNER_TYPE_LABELS).map(([val, lbl]) => (
                    <option key={val} value={val}>
                      {lbl}
                    </option>
                  ))}
                </Select>
              </Field>
              <Field
                id="businessType"
                label="Business Type"
                required
                error={errors.businessType?.message}
              >
                <Select id="businessType" className="w-full" {...register("businessType")}>
                  {Object.entries(BUSINESS_TYPE_LABELS).map(([val, lbl]) => (
                    <option key={val} value={val}>
                      {lbl}
                    </option>
                  ))}
                </Select>
              </Field>
              <Field
                id="registrationNumber"
                label="Registration Number"
                required
                error={errors.registrationNumber?.message}
              >
                <Input id="registrationNumber" {...register("registrationNumber")} />
              </Field>
              <Field
                id="taxId"
                label="Tax Identification Number"
                required
                error={errors.taxId?.message}
              >
                <Input id="taxId" {...register("taxId")} />
              </Field>
              <Field
                id="website"
                label="Website"
                error={errors.website?.message}
              >
                <Input
                  id="website"
                  placeholder="https://company.example.com"
                  {...register("website")}
                />
              </Field>
              <div className="sm:col-span-2">
                <Field
                  id="addressLine1"
                  label="Business Address"
                  required
                  error={errors.addressLine1?.message}
                >
                  <Input id="addressLine1" {...register("addressLine1")} />
                </Field>
              </div>
              <Field
                id="city"
                label="City"
                required
                error={errors.city?.message}
              >
                <Input id="city" {...register("city")} />
              </Field>
              <Field
                id="state"
                label="State / Province"
                required
                error={errors.state?.message}
              >
                <Input id="state" {...register("state")} />
              </Field>
              <Field
                id="postalCode"
                label="Postal Code"
                required
                error={errors.postalCode?.message}
              >
                <Input id="postalCode" {...register("postalCode")} />
              </Field>
              <Field
                id="country"
                label="Country"
                required
                error={errors.country?.message}
              >
                <Input id="country" {...register("country")} />
              </Field>
            </CardContent>
          </Card>
        ) : null}

        {step === 2 ? (
          <Card>
            <CardHeader>
              <div>
                <CardTitle>Section C: Banking Information</CardTitle>
                <CardDescription>
                  Settlement account for partner payouts. Account numbers are masked in all profile views.
                </CardDescription>
              </div>
            </CardHeader>
            <CardContent className="space-y-4">
              <div className="flex items-start gap-2.5 rounded-lg border border-blue-200 bg-blue-50/70 px-3.5 py-2.5 text-xs text-blue-900">
                <Lock className="mt-0.5 h-4 w-4 shrink-0 text-blue-600" aria-hidden="true" />
                <p>
                  Security notice: Use synthetic demo values only. FinFlow masks account numbers after entry and never logs raw banking credentials.
                </p>
              </div>
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <Field
                  id="accountHolderName"
                  label="Account Holder Name"
                  required
                  error={errors.accountHolderName?.message}
                >
                  <Input id="accountHolderName" {...register("accountHolderName")} />
                </Field>
                <Field
                  id="bankName"
                  label="Bank Name"
                  required
                  error={errors.bankName?.message}
                >
                  <Input id="bankName" {...register("bankName")} />
                </Field>
                <Field
                  id="accountNumber"
                  label="Account Number (Synthetic / Demo)"
                  required
                  error={errors.accountNumber?.message}
                >
                  <Input
                    id="accountNumber"
                    autoComplete="off"
                    placeholder="DEMO00004821"
                    {...register("accountNumber")}
                  />
                </Field>
                <Field
                  id="ifscCode"
                  label="IFSC / Routing Code"
                  required
                  error={errors.ifscCode?.message}
                >
                  <Input id="ifscCode" placeholder="DEMO0001042" {...register("ifscCode")} />
                </Field>
                <Field
                  id="accountType"
                  label="Account Type"
                  required
                  error={errors.accountType?.message}
                >
                  <Select id="accountType" className="w-full" {...register("accountType")}>
                    {Object.entries(BANK_ACCOUNT_TYPE_LABELS).map(([val, lbl]) => (
                      <option key={val} value={val}>
                        {lbl}
                      </option>
                    ))}
                  </Select>
                </Field>
              </div>
            </CardContent>
          </Card>
        ) : null}

        {step === 3 ? (
          <Card>
            <CardHeader>
              <div>
                <CardTitle>Section D: Commission Configuration</CardTitle>
                <CardDescription>
                  Initial commission rule applied upon partner activation.
                </CardDescription>
              </div>
            </CardHeader>
            <CardContent className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <Field
                id="commissionType"
                label="Commission Type"
                required
                error={errors.commissionType?.message}
              >
                <Select
                  id="commissionType"
                  className="w-full"
                  {...register("commissionType")}
                >
                  <option value="percentage">Percentage (%)</option>
                  <option value="fixed">Fixed ($ USD)</option>
                </Select>
              </Field>
              <Field
                id="commissionValue"
                label="Commission Value"
                required
                error={errors.commissionValue?.message}
              >
                <Input
                  id="commissionValue"
                  type="number"
                  step="0.01"
                  {...register("commissionValue", { valueAsNumber: true })}
                />
              </Field>
              <Field
                id="effectiveFrom"
                label="Effective From"
                required
                error={errors.effectiveFrom?.message}
              >
                <Input id="effectiveFrom" type="date" {...register("effectiveFrom")} />
              </Field>
              <Field
                id="effectiveUntil"
                label="Effective Until (Optional)"
                error={errors.effectiveUntil?.message}
              >
                <Input id="effectiveUntil" type="date" {...register("effectiveUntil")} />
              </Field>
              <Field
                id="commissionStatus"
                label="Commission Status"
                required
                error={errors.commissionStatus?.message}
              >
                <Select
                  id="commissionStatus"
                  className="w-full"
                  {...register("commissionStatus")}
                >
                  <option value="active">Active</option>
                  <option value="inactive">Inactive</option>
                </Select>
              </Field>
            </CardContent>
          </Card>
        ) : null}

        {step === 4 ? (
          <Card>
            <CardHeader>
              <div>
                <CardTitle>Section E: Verification Documents (Mock)</CardTitle>
                <CardDescription>
                  Reference mock document names for KYB compliance review. Submitting documents does not auto-approve the partner.
                </CardDescription>
              </div>
            </CardHeader>
            <CardContent className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <Field
                id="businessRegistrationDoc"
                label="Business Registration Certificate"
                required
                error={errors.businessRegistrationDoc?.message}
              >
                <Input
                  id="businessRegistrationDoc"
                  {...register("businessRegistrationDoc")}
                />
              </Field>
              <Field
                id="taxCertificateDoc"
                label="Tax Certificate"
                required
                error={errors.taxCertificateDoc?.message}
              >
                <Input id="taxCertificateDoc" {...register("taxCertificateDoc")} />
              </Field>
              <Field
                id="identityProofDoc"
                label="Identity Proof"
                required
                error={errors.identityProofDoc?.message}
              >
                <Input id="identityProofDoc" {...register("identityProofDoc")} />
              </Field>
              <Field
                id="addressProofDoc"
                label="Address Proof"
                required
                error={errors.addressProofDoc?.message}
              >
                <Input id="addressProofDoc" {...register("addressProofDoc")} />
              </Field>
              <div className="sm:col-span-2">
                <Field
                  id="bankVerificationDoc"
                  label="Bank Verification Document"
                  required
                  error={errors.bankVerificationDoc?.message}
                >
                  <Input
                    id="bankVerificationDoc"
                    {...register("bankVerificationDoc")}
                  />
                </Field>
              </div>
            </CardContent>
          </Card>
        ) : null}

        {step === 5 ? (
          <Card>
            <CardHeader>
              <div>
                <CardTitle>Review &amp; Submit</CardTitle>
                <CardDescription>
                  Verify onboarding details. Partner will enter Pending Review status upon submission.
                </CardDescription>
              </div>
            </CardHeader>
            <CardContent className="grid grid-cols-1 gap-6 md:grid-cols-2">
              <div className="space-y-2 rounded-lg border border-slate-200 p-4">
                <h3 className="text-xs font-semibold tracking-wider text-slate-500 uppercase">
                  Contact &amp; Business
                </h3>
                <p className="text-sm font-semibold text-slate-900">
                  {values.firstName} {values.lastName}
                </p>
                <p className="text-xs text-slate-600">{values.email} &middot; {values.phone}</p>
                <p className="pt-1 text-sm font-medium text-slate-900">
                  {values.companyName}
                </p>
                <p className="text-xs text-slate-500">
                  {PARTNER_TYPE_LABELS[values.partnerType]} &middot; Reg: {values.registrationNumber}
                </p>
                <p className="text-xs text-slate-500">
                  {values.addressLine1}, {values.city}, {values.state} {values.postalCode}, {values.country}
                </p>
              </div>

              <div className="space-y-2 rounded-lg border border-slate-200 p-4">
                <h3 className="text-xs font-semibold tracking-wider text-slate-500 uppercase">
                  Masked Banking &amp; Commission
                </h3>
                <p className="text-sm font-semibold text-slate-900">
                  {values.bankName} ({maskedPreview})
                </p>
                <p className="text-xs text-slate-600">
                  Holder: {values.accountHolderName} &middot; Code: {values.ifscCode}
                </p>
                <p className="pt-1 text-sm font-medium text-slate-900">
                  Commission:{" "}
                  {values.commissionType === "percentage"
                    ? `${values.commissionValue}%`
                    : `$${values.commissionValue}`}{" "}
                  ({values.commissionStatus})
                </p>
                <p className="text-xs text-slate-500">
                  Effective from {values.effectiveFrom}
                  {values.effectiveUntil ? ` until ${values.effectiveUntil}` : ""}
                </p>
                <p className="text-xs text-amber-700">
                  5 mock KYB documents attached &middot; Verification starts as Pending Review
                </p>
              </div>
            </CardContent>
          </Card>
        ) : null}

        {/* Wizard footer */}
        <div className="flex flex-col-reverse items-stretch justify-between gap-3 sm:flex-row sm:items-center">
          <p className="text-xs text-slate-500">
            Mock mode: onboarding data is stored in your browser session only.
          </p>
          <div className="flex items-center justify-end gap-2.5">
            {step > 0 ? (
              <Button
                variant="outline"
                onClick={handlePrevious}
                disabled={onboardMutation.isPending}
              >
                Previous
              </Button>
            ) : (
              <Button
                variant="outline"
                onClick={() => router.push("/partners")}
                disabled={onboardMutation.isPending}
              >
                Cancel
              </Button>
            )}

            {step < STEPS.length - 1 ? (
              <Button onClick={() => void handleNext()}>Next</Button>
            ) : (
              <Button type="submit" disabled={onboardMutation.isPending}>
                {onboardMutation.isPending ? "Submitting..." : "Submit Partner"}
              </Button>
            )}
          </div>
        </div>
      </form>
    </div>
  );
}
