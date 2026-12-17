"use client";

import { useState, type ReactNode } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  AlertCircle,
  ArrowLeft,
  Building2,
  CreditCard,
  DollarSign,
  FileText,
  Lock,
  Pencil,
  Percent,
  ShieldCheck,
  Wallet,
} from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button, buttonVariants } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Label } from "@/components/ui/label";
import { Skeleton } from "@/components/ui/skeleton";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { Tabs, type TabItem } from "@/components/ui/tabs";
import { Textarea } from "@/components/ui/textarea";
import { EmptyState } from "@/components/shared/empty-state";
import { formatCurrency, formatDate } from "@/lib/utils";
import {
  BANK_ACCOUNT_TYPE_LABELS,
  BUSINESS_TYPE_LABELS,
  DOCUMENT_TYPE_LABELS,
  OPERATIONAL_STATUS_LABELS,
  PARTNER_TYPE_LABELS,
} from "../data/partners.mock";
import {
  usePartnerDetail,
  useUpdateOperationalStatus,
} from "../hooks/use-partners";
import {
  DocumentReviewBadge,
  OperationalStatusBadge,
  PartnerTypeBadge,
  VerificationStatusBadge,
} from "./partner-badges";
import type { OperationalStatus } from "../types/partner.types";

type PartnerTab =
  | "overview"
  | "business"
  | "documents"
  | "commissions"
  | "payouts"
  | "activity";

function InfoRow({ label, value }: { label: string; value: ReactNode }) {
  return (
    <div className="flex flex-col gap-0.5 py-2 sm:flex-row sm:items-center sm:justify-between">
      <dt className="text-xs font-medium text-slate-500">{label}</dt>
      <dd className="text-sm font-medium text-slate-900">{value}</dd>
    </div>
  );
}

export function PartnerDetailView({ partnerId }: { partnerId: string }) {
  const router = useRouter();
  const [activeTab, setActiveTab] = useState<PartnerTab>("overview");
  const [statusModal, setStatusModal] = useState<OperationalStatus | null>(null);
  const [statusReason, setStatusReason] = useState("");
  const [statusError, setStatusError] = useState<string | null>(null);

  const { data, isLoading, isError, error } = usePartnerDetail(partnerId);
  const opsMutation = useUpdateOperationalStatus(partnerId);

  if (isLoading) {
    return (
      <div className="space-y-6">
        <Skeleton className="h-20 w-full rounded-xl" />
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
          {Array.from({ length: 4 }).map((_, i) => (
            <Skeleton key={i} className="h-28 w-full rounded-xl" />
          ))}
        </div>
        <Skeleton className="h-72 w-full rounded-xl" />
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
                Partner unavailable
              </p>
              <p className="text-xs text-red-700">
                {error instanceof Error ? error.message : "Partner not found."}
              </p>
            </div>
          </div>
          <Button variant="outline" size="sm" onClick={() => router.push("/partners")}>
            Back to Partners
          </Button>
        </CardContent>
      </Card>
    );
  }

  const { partner, documents, commissionRules, payouts, activities } = data;
  const fullName = `${partner.firstName} ${partner.lastName}`;

  const tabs: TabItem<PartnerTab>[] = [
    { id: "overview", label: "Overview" },
    { id: "business", label: "Business Information" },
    { id: "documents", label: "Documents", count: documents.length },
    { id: "commissions", label: "Commissions", count: commissionRules.length },
    { id: "payouts", label: "Payout History", count: payouts.length },
    { id: "activity", label: "Activity", count: activities.length },
  ];

  function handleConfirmOperationalChange() {
    if (!statusModal) return;
    if (!statusReason.trim()) {
      setStatusError("Please provide a reason for this status change.");
      return;
    }
    setStatusError(null);
    opsMutation.mutate(
      { status: statusModal, reason: statusReason },
      {
        onSuccess: () => {
          setStatusModal(null);
          setStatusReason("");
        },
        onError: (err) => {
          setStatusError(err instanceof Error ? err.message : "Action failed.");
        },
      }
    );
  }

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col gap-4 lg:flex-row lg:items-start lg:justify-between">
        <div>
          <Link
            href="/partners"
            className="mb-2 inline-flex items-center gap-1.5 text-xs font-medium text-slate-500 hover:text-slate-900"
          >
            <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
            Back to Partners
          </Link>
          <div className="flex flex-wrap items-center gap-2.5">
            <h1 className="text-2xl font-semibold tracking-tight text-slate-900">
              {partner.companyName}
            </h1>
            <span className="rounded-md bg-slate-100 px-2 py-0.5 font-mono text-xs font-semibold text-slate-600">
              {partner.id}
            </span>
            <VerificationStatusBadge status={partner.verificationStatus} />
            <OperationalStatusBadge status={partner.operationalStatus} />
          </div>
          <p className="mt-1 text-sm text-slate-500">
            Primary Contact: {fullName} ({partner.email}) &middot;{" "}
            {PARTNER_TYPE_LABELS[partner.partnerType]} Partner
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <Link
            href={`/partners/${partner.id}/verification`}
            className={buttonVariants({ variant: "outline", size: "sm" })}
          >
            <ShieldCheck className="h-4 w-4" aria-hidden="true" />
            Verification
          </Link>
          <Link
            href={`/partners/${partner.id}/commissions`}
            className={buttonVariants({ variant: "outline", size: "sm" })}
          >
            <Percent className="h-4 w-4" aria-hidden="true" />
            Commissions
          </Link>
          <Link
            href={`/partners/${partner.id}/edit`}
            className={buttonVariants({ variant: "outline", size: "sm" })}
          >
            <Pencil className="h-4 w-4" aria-hidden="true" />
            Edit
          </Link>
          {partner.operationalStatus !== "active" ? (
            <Button
              size="sm"
              onClick={() => {
                setStatusModal("active");
                setStatusReason("");
                setStatusError(null);
              }}
            >
              Activate
            </Button>
          ) : (
            <Button
              variant="danger"
              size="sm"
              onClick={() => {
                setStatusModal("suspended");
                setStatusReason("");
                setStatusError(null);
              }}
            >
              Suspend
            </Button>
          )}
          {partner.operationalStatus !== "inactive" ? (
            <Button
              variant="outline"
              size="sm"
              onClick={() => {
                setStatusModal("inactive");
                setStatusReason("");
                setStatusError(null);
              }}
            >
              Set Inactive
            </Button>
          ) : null}
        </div>
      </div>

      {/* Overview Financial Cards (clearly marked mock analytics) */}
      <div className="space-y-2">
        <div className="flex items-center justify-between">
          <p className="text-xs font-medium text-slate-500">
            Financial Summary (Illustrative mock analytics — not live ledger records)
          </p>
        </div>
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
          {[
            {
              label: "Total Revenue",
              value: formatCurrency(partner.totalRevenue),
              icon: DollarSign,
            },
            {
              label: "Total Commission",
              value: formatCurrency(partner.totalCommission),
              icon: Percent,
            },
            {
              label: "Total Payouts",
              value: formatCurrency(partner.totalPayouts),
              icon: Wallet,
            },
            {
              label: "Pending Commission",
              value: formatCurrency(partner.pendingCommission),
              icon: CreditCard,
            },
          ].map((metric) => {
            const Icon = metric.icon;
            return (
              <Card key={metric.label}>
                <CardContent className="p-5">
                  <div className="flex items-center justify-between">
                    <p className="text-sm font-medium text-slate-500">
                      {metric.label}
                    </p>
                    <Icon className="h-4 w-4 text-blue-600" aria-hidden="true" />
                  </div>
                  <p className="mt-2 text-2xl font-semibold text-slate-900 tabular-nums">
                    {metric.value}
                  </p>
                </CardContent>
              </Card>
            );
          })}
        </div>
      </div>

      {/* Tabs */}
      <Tabs tabs={tabs} activeTab={activeTab} onChange={setActiveTab}>
        {activeTab === "overview" ? (
          <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
            <Card>
              <CardHeader>
                <CardTitle>Partner Contact &amp; Status</CardTitle>
              </CardHeader>
              <CardContent>
                <dl className="divide-y divide-slate-100">
                  <InfoRow label="Contact Name" value={fullName} />
                  <InfoRow label="Email" value={partner.email} />
                  <InfoRow label="Phone" value={partner.phone} />
                  <InfoRow
                    label="Partner Type"
                    value={<PartnerTypeBadge type={partner.partnerType} />}
                  />
                  <InfoRow
                    label="Verification"
                    value={
                      <VerificationStatusBadge
                        status={partner.verificationStatus}
                      />
                    }
                  />
                  <InfoRow
                    label="Operational Status"
                    value={
                      <OperationalStatusBadge
                        status={partner.operationalStatus}
                      />
                    }
                  />
                </dl>
              </CardContent>
            </Card>

            <Card>
              <CardHeader>
                <div className="flex items-center gap-2">
                  <Lock className="h-4 w-4 text-blue-600" aria-hidden="true" />
                  <CardTitle>Masked Payout Banking</CardTitle>
                </div>
                <CardDescription>
                  Account numbers are masked for security compliance.
                </CardDescription>
              </CardHeader>
              <CardContent>
                <dl className="divide-y divide-slate-100">
                  <InfoRow
                    label="Account Holder"
                    value={partner.banking.accountHolderName}
                  />
                  <InfoRow label="Bank Name" value={partner.banking.bankName} />
                  <InfoRow
                    label="Account Number"
                    value={
                      <span className="font-mono">
                        {partner.banking.maskedAccountNumber}
                      </span>
                    }
                  />
                  <InfoRow
                    label="IFSC / Routing"
                    value={partner.banking.ifscCode}
                  />
                  <InfoRow
                    label="Account Type"
                    value={
                      BANK_ACCOUNT_TYPE_LABELS[partner.banking.accountType]
                    }
                  />
                </dl>
              </CardContent>
            </Card>
          </div>
        ) : null}

        {activeTab === "business" ? (
          <Card>
            <CardHeader>
              <div className="flex items-center gap-2">
                <Building2 className="h-4 w-4 text-blue-600" aria-hidden="true" />
                <CardTitle>Corporate &amp; Registration Details</CardTitle>
              </div>
            </CardHeader>
            <CardContent>
              <dl className="divide-y divide-slate-100">
                <InfoRow label="Company Name" value={partner.companyName} />
                <InfoRow
                  label="Business Type"
                  value={BUSINESS_TYPE_LABELS[partner.businessType]}
                />
                <InfoRow
                  label="Registration Number"
                  value={partner.registrationNumber}
                />
                <InfoRow label="Tax ID" value={partner.taxId} />
                <InfoRow
                  label="Website"
                  value={partner.website || "Not provided"}
                />
                <InfoRow
                  label="Business Address"
                  value={`${partner.address.line1}, ${partner.address.city}, ${partner.address.state} ${partner.address.postalCode}, ${partner.address.country}`}
                />
                <InfoRow
                  label="Registered Date"
                  value={formatDate(partner.createdAt)}
                />
              </dl>
            </CardContent>
          </Card>
        ) : null}

        {activeTab === "documents" ? (
          <Card>
            <CardHeader>
              <div>
                <CardTitle>KYB Verification Documents</CardTitle>
                <CardDescription>
                  Mock compliance document records for this partner.
                </CardDescription>
              </div>
              <Link
                href={`/partners/${partner.id}/verification`}
                className={buttonVariants({ variant: "primary", size: "sm" })}
              >
                Open Verification Review
              </Link>
            </CardHeader>
            <CardContent className="px-0 pb-2">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Document Type</TableHead>
                    <TableHead>Filename</TableHead>
                    <TableHead>Submitted</TableHead>
                    <TableHead>Review Status</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {documents.map((doc) => (
                    <TableRow key={doc.id}>
                      <TableCell className="font-medium text-slate-900">
                        {DOCUMENT_TYPE_LABELS[doc.documentType]}
                      </TableCell>
                      <TableCell className="font-mono text-xs text-slate-600">
                        {doc.fileName}
                      </TableCell>
                      <TableCell className="text-slate-500">
                        {formatDate(doc.submittedAt)}
                      </TableCell>
                      <TableCell>
                        <DocumentReviewBadge status={doc.reviewStatus} />
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </CardContent>
          </Card>
        ) : null}

        {activeTab === "commissions" ? (
          <Card>
            <CardHeader>
              <div>
                <CardTitle>Commission Rules</CardTitle>
                <CardDescription>
                  Active and historical commission configurations.
                </CardDescription>
              </div>
              <Link
                href={`/partners/${partner.id}/commissions`}
                className={buttonVariants({ variant: "primary", size: "sm" })}
              >
                Configure Commissions
              </Link>
            </CardHeader>
            <CardContent className="px-0 pb-2">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Type</TableHead>
                    <TableHead>Value</TableHead>
                    <TableHead>Effective Period</TableHead>
                    <TableHead>Status</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {commissionRules.map((rule) => (
                    <TableRow key={rule.id}>
                      <TableCell className="capitalize">{rule.type}</TableCell>
                      <TableCell className="font-semibold tabular-nums">
                        {rule.type === "percentage"
                          ? `${rule.value}%`
                          : formatCurrency(rule.value)}
                      </TableCell>
                      <TableCell className="text-slate-600">
                        {rule.effectiveFrom}
                        {rule.effectiveUntil ? ` → ${rule.effectiveUntil}` : " → Ongoing"}
                      </TableCell>
                      <TableCell>
                        <Badge
                          variant={
                            rule.status === "active"
                              ? "success"
                              : rule.status === "historical"
                                ? "outline"
                                : "default"
                          }
                        >
                          {rule.status}
                        </Badge>
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </CardContent>
          </Card>
        ) : null}

        {activeTab === "payouts" ? (
          <Card>
            <CardHeader>
              <div>
                <CardTitle>Payout History</CardTitle>
                <CardDescription>
                  Mock partner disbursement records.
                </CardDescription>
              </div>
            </CardHeader>
            <CardContent className="px-0 pb-2">
              {payouts.length === 0 ? (
                <div className="px-6 pb-4">
                  <EmptyState
                    icon={Wallet}
                    title="No payout disbursements yet"
                    description="Partner payout batches will appear here once settled."
                  />
                </div>
              ) : (
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>Reference</TableHead>
                      <TableHead>Period</TableHead>
                      <TableHead>Status</TableHead>
                      <TableHead>Date</TableHead>
                      <TableHead className="text-right">Amount</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {payouts.map((pay) => (
                      <TableRow key={pay.id}>
                        <TableCell className="font-mono text-xs font-semibold">
                          {pay.reference}
                        </TableCell>
                        <TableCell>{pay.periodLabel}</TableCell>
                        <TableCell>
                          <Badge
                            variant={
                              pay.status === "paid"
                                ? "success"
                                : pay.status === "pending"
                                  ? "warning"
                                  : "default"
                            }
                          >
                            {pay.status}
                          </Badge>
                        </TableCell>
                        <TableCell className="text-slate-500">
                          {formatDate(pay.paidAt)}
                        </TableCell>
                        <TableCell className="text-right font-semibold tabular-nums">
                          {formatCurrency(pay.amount)}
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              )}
            </CardContent>
          </Card>
        ) : null}

        {activeTab === "activity" ? (
          <Card>
            <CardHeader>
              <CardTitle>Partner Activity</CardTitle>
            </CardHeader>
            <CardContent>
              {activities.length === 0 ? (
                <EmptyState
                  icon={FileText}
                  title="No activity recorded"
                  description="Onboarding, verification, and commission events will appear here."
                />
              ) : (
                <ul className="divide-y divide-slate-100">
                  {activities.map((act) => (
                    <li key={act.id} className="py-3 first:pt-0 last:pb-0">
                      <div className="flex items-center justify-between gap-2">
                        <p className="text-sm font-semibold text-slate-900">
                          {act.title}
                        </p>
                        <span className="text-xs text-slate-400">
                          {formatDate(act.timestamp)}
                        </span>
                      </div>
                      <p className="mt-0.5 text-sm text-slate-600">
                        {act.description}
                      </p>
                      <p className="mt-0.5 text-xs text-slate-400">
                        By {act.actor}
                      </p>
                    </li>
                  ))}
                </ul>
              )}
            </CardContent>
          </Card>
        ) : null}
      </Tabs>

      {/* Operational Status Transition Modal with Required Reason */}
      {statusModal ? (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="ops-status-title"
        >
          <div
            className="fixed inset-0 bg-slate-950/50 backdrop-blur-xs"
            onClick={() => setStatusModal(null)}
            aria-hidden="true"
          />
          <div className="relative z-10 w-full max-w-md rounded-xl border border-slate-200 bg-white p-6 shadow-xl">
            <h3
              id="ops-status-title"
              className="text-base font-semibold text-slate-900"
            >
              Change Operational Status to {OPERATIONAL_STATUS_LABELS[statusModal]}
            </h3>
            <p className="mt-1 text-sm text-slate-500">
              Provide an audit reason for transitioning {partner.companyName} to{" "}
              {OPERATIONAL_STATUS_LABELS[statusModal]}.
            </p>
            <div className="mt-4 space-y-2">
              <Label htmlFor="ops-reason" required>
                Transition Reason
              </Label>
              <Textarea
                id="ops-reason"
                placeholder="e.g. Compliance review completed / Pending bank re-verification..."
                value={statusReason}
                onChange={(e) => setStatusReason(e.target.value)}
              />
              {statusError ? (
                <p role="alert" className="text-xs font-medium text-red-600">
                  {statusError}
                </p>
              ) : null}
            </div>
            <div className="mt-5 flex justify-end gap-2">
              <Button
                variant="outline"
                onClick={() => setStatusModal(null)}
                disabled={opsMutation.isPending}
              >
                Cancel
              </Button>
              <Button
                variant={statusModal === "suspended" ? "danger" : "primary"}
                onClick={handleConfirmOperationalChange}
                disabled={opsMutation.isPending}
              >
                {opsMutation.isPending ? "Updating..." : "Confirm Transition"}
              </Button>
            </div>
          </div>
        </div>
      ) : null}
    </div>
  );
}
