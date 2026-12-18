"use client";

import { useState } from "react";
import Link from "next/link";
import {
  AlertCircle,
  CheckCircle2,
  Eye,
  Shield,
  XCircle,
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
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import { Label } from "@/components/ui/label";
import { Select } from "@/components/ui/select";
import { Skeleton } from "@/components/ui/skeleton";
import { Textarea } from "@/components/ui/textarea";
import { EmptyState } from "@/components/shared/empty-state";
import { formatCurrency } from "@/lib/utils";
import {
  useApproveInvoice,
  useInvoices,
  useRejectInvoice,
} from "../hooks/use-invoices";
import { InvoiceStatusBadge } from "./invoice-badges";
import { InvoiceSubnav } from "./invoice-subnav";
import type { FinanceApproverRole, Invoice } from "../types/invoice.types";

export function InvoiceApprovalsView() {
  const { data, isLoading } = useInvoices({
    status: "pending_approval",
    pageSize: 50,
  });
  const approveMutation = useApproveInvoice();
  const rejectMutation = useRejectInvoice();

  const [role, setRole] = useState<FinanceApproverRole>("finance_manager");
  const [actorName, setActorName] = useState("Elena Vance (Finance Manager)");
  const [approveTarget, setApproveTarget] = useState<Invoice | null>(null);
  const [rejectTarget, setRejectTarget] = useState<Invoice | null>(null);
  const [rejectReason, setRejectReason] = useState("");
  const [actionError, setActionError] = useState<string | null>(null);

  const pendingInvoices = data?.items ?? [];

  function handleRoleChange(nextRole: FinanceApproverRole) {
    setRole(nextRole);
    setActorName(
      nextRole === "finance_manager"
        ? "Elena Vance (Finance Manager)"
        : "Marcus Holloway (Billing Analyst)"
    );
    setActionError(null);
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-slate-900">
            Invoice Approvals
          </h1>
          <p className="mt-1 text-sm text-slate-500">
            Review submitted invoices before issuance. Creators cannot self-approve their own invoices.
          </p>
        </div>

        <div className="flex items-center gap-2">
          <Shield className="h-4 w-4 text-slate-500" aria-hidden="true" />
          <Select
            aria-label="Simulated approver role"
            value={role}
            onChange={(e) =>
              handleRoleChange(e.target.value as FinanceApproverRole)
            }
          >
            <option value="finance_manager">Role: Finance Manager</option>
            <option value="billing_analyst">Role: Billing Analyst</option>
          </Select>
        </div>
      </div>

      <InvoiceSubnav />

      {actionError ? (
        <div
          role="alert"
          className="flex items-center gap-2.5 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-800"
        >
          <AlertCircle className="h-4 w-4 shrink-0 text-red-600" aria-hidden="true" />
          <p>{actionError}</p>
        </div>
      ) : null}

      {isLoading ? (
        <Skeleton className="h-64 w-full rounded-xl" />
      ) : pendingInvoices.length === 0 ? (
        <Card>
          <CardContent className="p-6">
            <EmptyState
              icon={CheckCircle2}
              title="No invoices awaiting approval"
              description="All submitted invoices have been reviewed."
            />
          </CardContent>
        </Card>
      ) : (
        <div className="space-y-4">
          {pendingInvoices.map((inv) => {
            const isSelfCreated = inv.createdBy === actorName;
            return (
              <Card key={inv.id}>
                <CardHeader>
                  <div>
                    <div className="flex flex-wrap items-center gap-2">
                      <CardTitle>{inv.draftNumber}</CardTitle>
                      <InvoiceStatusBadge status={inv.status} />
                      {isSelfCreated ? (
                        <Badge variant="warning">Self-created (Blocked)</Badge>
                      ) : null}
                    </div>
                    <CardDescription>
                      {inv.customerName} &middot; Created by {inv.createdBy} &middot; Due{" "}
                      {inv.dueDate}
                    </CardDescription>
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    <Link
                      href={`/invoices/${inv.id}/preview`}
                      className={buttonVariants({ variant: "outline", size: "sm" })}
                    >
                      <Eye className="h-3.5 w-3.5" aria-hidden="true" />
                      Preview
                    </Link>
                    <Button
                      size="sm"
                      onClick={() => {
                        setActionError(null);
                        setApproveTarget(inv);
                      }}
                    >
                      <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
                      Approve
                    </Button>
                    <Button
                      variant="danger"
                      size="sm"
                      onClick={() => {
                        setActionError(null);
                        setRejectReason("");
                        setRejectTarget(inv);
                      }}
                    >
                      <XCircle className="h-3.5 w-3.5" aria-hidden="true" />
                      Reject
                    </Button>
                  </div>
                </CardHeader>

                <CardContent className="grid grid-cols-1 gap-4 border-t border-slate-100 pt-4 sm:grid-cols-3">
                  <div>
                    <p className="text-xs text-slate-500">Contact</p>
                    <p className="mt-1 text-sm font-medium text-slate-900">
                      {inv.contactPerson} ({inv.customerEmail})
                    </p>
                  </div>
                  <div>
                    <p className="text-xs text-slate-500">Line Items</p>
                    <p className="mt-1 text-sm font-medium text-slate-900">
                      {inv.lineItems.length} item(s) &middot; {inv.paymentTerms}
                    </p>
                  </div>
                  <div>
                    <p className="text-xs text-slate-500">Invoice Total</p>
                    <p className="mt-1 text-base font-semibold text-blue-700 tabular-nums">
                      {formatCurrency(inv.invoiceTotal, { currency: inv.currency })}
                    </p>
                  </div>
                </CardContent>
              </Card>
            );
          })}
        </div>
      )}

      <ConfirmDialog
        open={Boolean(approveTarget)}
        title="Approve invoice for issuance?"
        description={
          approveTarget
            ? `Approve ${approveTarget.draftNumber} (${formatCurrency(approveTarget.invoiceTotal, { currency: approveTarget.currency })}) as ${actorName}?`
            : ""
        }
        confirmLabel="Approve Invoice"
        variant="primary"
        isLoading={approveMutation.isPending}
        onConfirm={() => {
          if (!approveTarget) return;
          approveMutation.mutate(
            { id: approveTarget.id, actorName, actorRole: role },
            {
              onSuccess: () => setApproveTarget(null),
              onError: (err) => {
                setActionError(
                  err instanceof Error ? err.message : "Approval failed."
                );
                setApproveTarget(null);
              },
            }
          );
        }}
        onCancel={() => setApproveTarget(null)}
      />

      {rejectTarget ? (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
        >
          <div
            className="fixed inset-0 bg-slate-950/50 backdrop-blur-xs"
            onClick={() => setRejectTarget(null)}
            aria-hidden="true"
          />
          <div className="relative z-10 w-full max-w-md rounded-xl border border-slate-200 bg-white p-6 shadow-xl">
            <h3 className="text-base font-semibold text-slate-900">
              Reject Invoice {rejectTarget.draftNumber}
            </h3>
            <p className="mt-1 text-sm text-slate-500">
              A rejection reason is required and will be logged in audit history.
            </p>
            <div className="mt-4 space-y-2">
              <Label htmlFor="inv-reject-reason" required>
                Rejection Reason
              </Label>
              <Textarea
                id="inv-reject-reason"
                value={rejectReason}
                onChange={(e) => setRejectReason(e.target.value)}
                placeholder="Reason for rejecting this invoice..."
              />
            </div>
            <div className="mt-5 flex justify-end gap-2">
              <Button variant="outline" onClick={() => setRejectTarget(null)}>
                Cancel
              </Button>
              <Button
                variant="danger"
                disabled={rejectMutation.isPending}
                onClick={() => {
                  if (!rejectReason.trim()) {
                    setActionError("A rejection reason is required.");
                    return;
                  }
                  rejectMutation.mutate(
                    {
                      id: rejectTarget.id,
                      actorName,
                      actorRole: role,
                      reason: rejectReason,
                    },
                    {
                      onSuccess: () => setRejectTarget(null),
                      onError: (err) => {
                        setActionError(
                          err instanceof Error ? err.message : "Rejection failed."
                        );
                        setRejectTarget(null);
                      },
                    }
                  );
                }}
              >
                Confirm Reject
              </Button>
            </div>
          </div>
        </div>
      ) : null}
    </div>
  );
}
