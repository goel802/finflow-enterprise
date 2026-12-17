"use client";

import { useState, type ReactNode } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import {
  AlertCircle,
  Archive,
  ArrowLeft,
  Building2,
  FileText,
  Mail,
  MapPin,
  MessageSquare,
  Pencil,
  Phone,
  Shield,
  UserCheck,
} from "lucide-react";
import { Button, buttonVariants } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import { Skeleton } from "@/components/ui/skeleton";
import { Tabs, type TabItem } from "@/components/ui/tabs";
import { Textarea } from "@/components/ui/textarea";
import { EmptyState } from "@/components/shared/empty-state";
import { formatCurrency, formatDate } from "@/lib/utils";
import {
  CUSTOMER_SOURCE_LABELS,
  CUSTOMER_TYPE_LABELS,
} from "../data/customers.mock";
import {
  useAddCustomerNote,
  useArchiveCustomer,
  useCustomerDetail,
} from "../hooks/use-customers";
import { CustomerActivityTimeline } from "./customer-activity-timeline";
import {
  CustomerStatusBadge,
  CustomerTypeBadge,
} from "./customer-badges";

type CustomerDetailTab = "overview" | "activity" | "notes" | "documents";

const noteSchema = z.object({
  content: z
    .string()
    .trim()
    .min(3, "Note must be at least 3 characters.")
    .max(500, "Note must be 500 characters or fewer."),
});

type NoteFormValues = z.infer<typeof noteSchema>;

function InfoRow({
  label,
  value,
}: {
  label: string;
  value: ReactNode;
}) {
  return (
    <div className="flex flex-col gap-0.5 py-2 sm:flex-row sm:items-center sm:justify-between">
      <dt className="text-xs font-medium text-slate-500">{label}</dt>
      <dd className="text-sm font-medium text-slate-900">{value}</dd>
    </div>
  );
}

interface CustomerDetailViewProps {
  customerId: string;
}

export function CustomerDetailView({ customerId }: CustomerDetailViewProps) {
  const router = useRouter();
  const [activeTab, setActiveTab] = useState<CustomerDetailTab>("overview");
  const [archiveOpen, setArchiveOpen] = useState(false);

  const { data, isLoading, isError, error } = useCustomerDetail(customerId);
  const archiveMutation = useArchiveCustomer(customerId);
  const addNoteMutation = useAddCustomerNote(customerId);

  const {
    register,
    handleSubmit,
    reset,
    formState: { errors },
  } = useForm<NoteFormValues>({
    resolver: zodResolver(noteSchema),
    defaultValues: { content: "" },
  });

  if (isLoading) {
    return (
      <div className="space-y-6">
        <Skeleton className="h-20 w-full rounded-xl" />
        <Skeleton className="h-10 w-80 rounded-lg" />
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
          <Skeleton className="h-64 w-full rounded-xl" />
          <Skeleton className="h-64 w-full rounded-xl" />
        </div>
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
                Customer record unavailable
              </p>
              <p className="text-xs text-red-700">
                {error instanceof Error
                  ? error.message
                  : "Unable to load customer details."}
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

  const { customer, activities, noteRecords, documents } = data;
  const fullName = `${customer.firstName} ${customer.lastName}`;
  const isArchived = customer.status === "archived";

  const tabs: TabItem<CustomerDetailTab>[] = [
    { id: "overview", label: "Overview" },
    { id: "activity", label: "Activity", count: activities.length },
    { id: "notes", label: "Notes", count: noteRecords.length },
    { id: "documents", label: "Documents", count: documents.length },
  ];

  function handleAddNote(values: NoteFormValues) {
    addNoteMutation.mutate(values.content, {
      onSuccess: () => {
        reset();
      },
    });
  }

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
        <div>
          <Link
            href="/customers"
            className="mb-2 inline-flex items-center gap-1.5 text-xs font-medium text-slate-500 hover:text-slate-900"
          >
            <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
            Back to Customers
          </Link>
          <div className="flex flex-wrap items-center gap-2.5">
            <h1 className="text-2xl font-semibold tracking-tight text-slate-900">
              {fullName}
            </h1>
            <span className="rounded-md bg-slate-100 px-2 py-0.5 font-mono text-xs font-semibold text-slate-600">
              {customer.id}
            </span>
            <CustomerStatusBadge status={customer.status} />
          </div>
          <p className="mt-1 text-sm text-slate-500">
            {customer.companyName} &middot;{" "}
            {CUSTOMER_TYPE_LABELS[customer.customerType]}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <Link
            href={`/customers/${customer.id}/edit`}
            className={buttonVariants({ variant: "outline" })}
          >
            <Pencil className="h-4 w-4" aria-hidden="true" />
            Edit
          </Link>
          <Button
            variant="danger"
            disabled={isArchived}
            onClick={() => setArchiveOpen(true)}
          >
            <Archive className="h-4 w-4" aria-hidden="true" />
            {isArchived ? "Archived" : "Archive"}
          </Button>
        </div>
      </div>

      <Tabs tabs={tabs} activeTab={activeTab} onChange={setActiveTab}>
        {activeTab === "overview" ? (
          <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
            {/* Personal Information */}
            <Card>
              <CardHeader>
                <div className="flex items-center gap-2">
                  <Mail className="h-4 w-4 text-blue-600" aria-hidden="true" />
                  <CardTitle>Personal Information</CardTitle>
                </div>
              </CardHeader>
              <CardContent>
                <dl className="divide-y divide-slate-100">
                  <InfoRow label="Full Name" value={fullName} />
                  <InfoRow label="Email" value={customer.email} />
                  <InfoRow
                    label="Phone"
                    value={
                      <span className="inline-flex items-center gap-1.5 tabular-nums">
                        <Phone className="h-3.5 w-3.5 text-slate-400" aria-hidden="true" />
                        {customer.phone}
                      </span>
                    }
                  />
                </dl>
              </CardContent>
            </Card>

            {/* Company Information */}
            <Card>
              <CardHeader>
                <div className="flex items-center gap-2">
                  <Building2 className="h-4 w-4 text-blue-600" aria-hidden="true" />
                  <CardTitle>Company Information</CardTitle>
                </div>
              </CardHeader>
              <CardContent>
                <dl className="divide-y divide-slate-100">
                  <InfoRow label="Company Name" value={customer.companyName} />
                  <InfoRow
                    label="Customer Type"
                    value={<CustomerTypeBadge type={customer.customerType} />}
                  />
                  <InfoRow
                    label="Annual Contract Value"
                    value={
                      <span className="tabular-nums">
                        {formatCurrency(customer.annualContractValue)}
                      </span>
                    }
                  />
                </dl>
              </CardContent>
            </Card>

            {/* Address */}
            <Card>
              <CardHeader>
                <div className="flex items-center gap-2">
                  <MapPin className="h-4 w-4 text-blue-600" aria-hidden="true" />
                  <CardTitle>Address</CardTitle>
                </div>
              </CardHeader>
              <CardContent>
                <dl className="divide-y divide-slate-100">
                  <InfoRow label="Address Line 1" value={customer.address.line1} />
                  {customer.address.line2 ? (
                    <InfoRow
                      label="Address Line 2"
                      value={customer.address.line2}
                    />
                  ) : null}
                  <InfoRow
                    label="City / State"
                    value={`${customer.address.city}, ${customer.address.state}`}
                  />
                  <InfoRow
                    label="Postal Code"
                    value={customer.address.postalCode}
                  />
                  <InfoRow label="Country" value={customer.address.country} />
                </dl>
              </CardContent>
            </Card>

            {/* Account & Assigned Representative */}
            <Card>
              <CardHeader>
                <div className="flex items-center gap-2">
                  <Shield className="h-4 w-4 text-blue-600" aria-hidden="true" />
                  <CardTitle>Account & Ownership</CardTitle>
                </div>
              </CardHeader>
              <CardContent>
                <dl className="divide-y divide-slate-100">
                  <InfoRow
                    label="Assigned Representative"
                    value={
                      <span className="inline-flex items-center gap-1.5">
                        <UserCheck className="h-3.5 w-3.5 text-emerald-600" aria-hidden="true" />
                        {customer.assignedRep}
                      </span>
                    }
                  />
                  <InfoRow
                    label="Acquisition Source"
                    value={CUSTOMER_SOURCE_LABELS[customer.source]}
                  />
                  <InfoRow
                    label="Created Date"
                    value={formatDate(customer.createdAt)}
                  />
                  <InfoRow
                    label="Last Updated"
                    value={formatDate(customer.updatedAt)}
                  />
                </dl>
              </CardContent>
            </Card>
          </div>
        ) : null}

        {activeTab === "activity" ? (
          <Card>
            <CardHeader>
              <div>
                <CardTitle>Activity Timeline</CardTitle>
                <CardDescription>
                  Audit history of profile creation, edits, status transitions, and notes.
                </CardDescription>
              </div>
            </CardHeader>
            <CardContent>
              <CustomerActivityTimeline activities={activities} />
            </CardContent>
          </Card>
        ) : null}

        {activeTab === "notes" ? (
          <div className="space-y-6">
            <Card>
              <CardHeader>
                <div>
                  <CardTitle>Add Internal Note</CardTitle>
                  <CardDescription>
                    Notes are stored in your active browser session only.
                  </CardDescription>
                </div>
              </CardHeader>
              <CardContent>
                <form
                  onSubmit={handleSubmit(handleAddNote)}
                  className="space-y-3"
                >
                  <Textarea
                    aria-label="Customer note"
                    placeholder="Add account context, renewal updates, or billing instructions..."
                    {...register("content")}
                  />
                  {errors.content ? (
                    <p role="alert" className="text-xs font-medium text-red-600">
                      {errors.content.message}
                    </p>
                  ) : null}
                  <div className="flex justify-end">
                    <Button
                      type="submit"
                      size="sm"
                      disabled={addNoteMutation.isPending}
                    >
                      {addNoteMutation.isPending ? "Adding..." : "Add Note"}
                    </Button>
                  </div>
                </form>
              </CardContent>
            </Card>

            <Card>
              <CardHeader>
                <CardTitle>Saved Notes</CardTitle>
              </CardHeader>
              <CardContent>
                {noteRecords.length === 0 ? (
                  <EmptyState
                    icon={MessageSquare}
                    title="No notes yet"
                    description="Add an internal note above to track account context."
                  />
                ) : (
                  <ul className="divide-y divide-slate-100">
                    {noteRecords.map((note) => (
                      <li key={note.id} className="py-3.5 first:pt-0 last:pb-0">
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-xs font-semibold text-slate-900">
                            {note.author}
                          </span>
                          <span className="text-xs text-slate-400">
                            {formatDate(note.createdAt)}
                          </span>
                        </div>
                        <p className="mt-1 text-sm text-slate-600">
                          {note.content}
                        </p>
                      </li>
                    ))}
                  </ul>
                )}
              </CardContent>
            </Card>
          </div>
        ) : null}

        {activeTab === "documents" ? (
          <Card>
            <CardHeader>
              <div>
                <CardTitle>Customer Documents</CardTitle>
                <CardDescription>
                  Executed agreements, tax certificates, and compliance files.
                </CardDescription>
              </div>
            </CardHeader>
            <CardContent>
              {documents.length === 0 ? (
                <EmptyState
                  icon={FileText}
                  title="No documents uploaded"
                  description="Master service agreements and tax forms will appear here once attached."
                />
              ) : (
                <ul className="divide-y divide-slate-100">
                  {documents.map((doc) => (
                    <li
                      key={doc.id}
                      className="flex flex-wrap items-center justify-between gap-3 py-3.5 first:pt-0 last:pb-0"
                    >
                      <div className="flex items-center gap-3">
                        <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-blue-50 text-blue-600">
                          <FileText className="h-4 w-4" aria-hidden="true" />
                        </div>
                        <div>
                          <p className="text-sm font-medium text-slate-900">
                            {doc.name}
                          </p>
                          <p className="text-xs text-slate-500">
                            {doc.category} &middot; {doc.sizeLabel} &middot; Uploaded by{" "}
                            {doc.uploadedBy}
                          </p>
                        </div>
                      </div>
                      <span className="text-xs text-slate-400">
                        {formatDate(doc.uploadedAt)}
                      </span>
                    </li>
                  ))}
                </ul>
              )}
            </CardContent>
          </Card>
        ) : null}
      </Tabs>

      <ConfirmDialog
        open={archiveOpen}
        title="Archive this customer?"
        description={`Archiving ${fullName} (${customer.companyName}) changes the status to Archived and prevents accidental deletion. All historical records remain preserved.`}
        confirmLabel="Archive Customer"
        isLoading={archiveMutation.isPending}
        onConfirm={() => {
          archiveMutation.mutate(undefined, {
            onSuccess: () => setArchiveOpen(false),
          });
        }}
        onCancel={() => setArchiveOpen(false)}
      />
    </div>
  );
}
