"use client";

import { useState } from "react";
import Link from "next/link";
import {
  AlertCircle,
  ArrowLeft,
  CheckCircle2,
  Eye,
  FileText,
  HelpCircle,
  XCircle,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Label } from "@/components/ui/label";
import { Skeleton } from "@/components/ui/skeleton";
import { Textarea } from "@/components/ui/textarea";
import { formatDate } from "@/lib/utils";
import { DOCUMENT_TYPE_LABELS } from "../data/partners.mock";
import {
  usePartnerDetail,
  useReviewDocument,
  useUpdateVerificationStatus,
} from "../hooks/use-partners";
import {
  DocumentReviewBadge,
  VerificationStatusBadge,
} from "./partner-badges";
import type {
  PartnerDocument,
  VerificationStatus,
} from "../types/partner.types";

export function PartnerVerificationView({ partnerId }: { partnerId: string }) {
  const { data, isLoading, isError, error } = usePartnerDetail(partnerId);
  const reviewDocMutation = useReviewDocument(partnerId);
  const verifyStatusMutation = useUpdateVerificationStatus(partnerId);

  const [previewDoc, setPreviewDoc] = useState<PartnerDocument | null>(null);
  const [docActionModal, setDocActionModal] = useState<{
    doc: PartnerDocument;
    decision: "rejected" | "additional_info_required";
  } | null>(null);
  const [partnerActionModal, setPartnerActionModal] = useState<
    "rejected" | "additional_info_required" | null
  >(null);
  const [reasonInput, setReasonInput] = useState("");
  const [modalError, setModalError] = useState<string | null>(null);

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

  const { partner, documents, verificationHistory } = data;

  function handleDocDecisionWithReason() {
    if (!docActionModal) return;
    if (!reasonInput.trim()) {
      setModalError("A reason is required for this action.");
      return;
    }
    setModalError(null);
    reviewDocMutation.mutate(
      {
        documentId: docActionModal.doc.id,
        decision: docActionModal.decision,
        reason: reasonInput,
      },
      {
        onSuccess: () => {
          setDocActionModal(null);
          setReasonInput("");
        },
        onError: (err) => {
          setModalError(err instanceof Error ? err.message : "Action failed.");
        },
      }
    );
  }

  function handlePartnerDecision(status: VerificationStatus, reason?: string) {
    verifyStatusMutation.mutate(
      { status, reason },
      {
        onSuccess: () => {
          setPartnerActionModal(null);
          setReasonInput("");
          setModalError(null);
        },
        onError: (err) => {
          setModalError(err instanceof Error ? err.message : "Action failed.");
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
            href={`/partners/${partner.id}`}
            className="mb-2 inline-flex items-center gap-1.5 text-xs font-medium text-slate-500 hover:text-slate-900"
          >
            <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
            Back to {partner.companyName}
          </Link>
          <div className="flex flex-wrap items-center gap-2.5">
            <h1 className="text-2xl font-semibold tracking-tight text-slate-900">
              KYB Verification Review
            </h1>
            <VerificationStatusBadge status={partner.verificationStatus} />
          </div>
          <p className="mt-1 text-sm text-slate-500">
            Review submitted mock documents and issue an explicit compliance decision for {partner.companyName} ({partner.id}).
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <Button
            size="sm"
            onClick={() =>
              handlePartnerDecision(
                "approved",
                "Compliance review completed and approved."
              )
            }
            disabled={verifyStatusMutation.isPending}
          >
            <CheckCircle2 className="h-4 w-4" aria-hidden="true" />
            Approve Partner
          </Button>
          <Button
            variant="outline"
            size="sm"
            onClick={() => {
              setPartnerActionModal("additional_info_required");
              setReasonInput("");
              setModalError(null);
            }}
          >
            <HelpCircle className="h-4 w-4" aria-hidden="true" />
            Request Info
          </Button>
          <Button
            variant="danger"
            size="sm"
            onClick={() => {
              setPartnerActionModal("rejected");
              setReasonInput("");
              setModalError(null);
            }}
          >
            <XCircle className="h-4 w-4" aria-hidden="true" />
            Reject
          </Button>
        </div>
      </div>

      {/* Compliance Notice */}
      <div className="flex items-start gap-2.5 rounded-xl border border-blue-200 bg-blue-50/70 px-4 py-3 text-xs text-blue-900">
        <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-blue-600" aria-hidden="true" />
        <p>
          Manual compliance control: Approving individual mock documents does not automatically approve the partner. Use <strong>Approve Partner</strong> explicitly once all checks pass.
        </p>
      </div>

      {/* Document Review List */}
      <Card>
        <CardHeader>
          <div>
            <CardTitle>Submitted Documents</CardTitle>
            <CardDescription>
              Mock KYB documents attached to {partner.companyName}.
            </CardDescription>
          </div>
        </CardHeader>
        <CardContent className="divide-y divide-slate-100">
          {documents.map((doc) => (
            <div
              key={doc.id}
              className="flex flex-col justify-between gap-4 py-4 first:pt-0 last:pb-0 lg:flex-row lg:items-center"
            >
              <div className="flex items-start gap-3">
                <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-slate-100 text-slate-600">
                  <FileText className="h-5 w-5" aria-hidden="true" />
                </div>
                <div>
                  <div className="flex flex-wrap items-center gap-2">
                    <p className="text-sm font-semibold text-slate-900">
                      {DOCUMENT_TYPE_LABELS[doc.documentType]}
                    </p>
                    <DocumentReviewBadge status={doc.reviewStatus} />
                  </div>
                  <p className="mt-0.5 font-mono text-xs text-slate-500">
                    {doc.fileName} &middot; Submitted {formatDate(doc.submittedAt)}
                  </p>
                  {doc.reviewReason ? (
                    <p className="mt-1 text-xs font-medium text-amber-700">
                      Note: {doc.reviewReason}
                    </p>
                  ) : null}
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <Button
                  variant="outline"
                  size="sm"
                  onClick={() => setPreviewDoc(doc)}
                >
                  <Eye className="h-3.5 w-3.5" aria-hidden="true" />
                  Preview
                </Button>
                <Button
                  variant="outline"
                  size="sm"
                  onClick={() =>
                    reviewDocMutation.mutate({
                      documentId: doc.id,
                      decision: "approved",
                    })
                  }
                  disabled={reviewDocMutation.isPending}
                >
                  Approve
                </Button>
                <Button
                  variant="outline"
                  size="sm"
                  onClick={() => {
                    setDocActionModal({
                      doc,
                      decision: "additional_info_required",
                    });
                    setReasonInput("");
                    setModalError(null);
                  }}
                >
                  Request Info
                </Button>
                <Button
                  variant="danger"
                  size="sm"
                  onClick={() => {
                    setDocActionModal({ doc, decision: "rejected" });
                    setReasonInput("");
                    setModalError(null);
                  }}
                >
                  Reject
                </Button>
              </div>
            </div>
          ))}
        </CardContent>
      </Card>

      {/* Verification History */}
      <Card>
        <CardHeader>
          <CardTitle>Verification History</CardTitle>
        </CardHeader>
        <CardContent>
          <ul className="divide-y divide-slate-100">
            {verificationHistory.map((entry) => (
              <li key={entry.id} className="py-3 first:pt-0 last:pb-0">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <VerificationStatusBadge status={entry.status} />
                  <span className="text-xs text-slate-400">
                    {formatDate(entry.timestamp)}
                  </span>
                </div>
                {entry.reason ? (
                  <p className="mt-1.5 text-sm text-slate-700">{entry.reason}</p>
                ) : null}
                <p className="mt-0.5 text-xs text-slate-400">
                  Reviewed by {entry.actor}
                </p>
              </li>
            ))}
          </ul>
        </CardContent>
      </Card>

      {/* Mock Document Preview Modal */}
      {previewDoc ? (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
        >
          <div
            className="fixed inset-0 bg-slate-950/50 backdrop-blur-xs"
            onClick={() => setPreviewDoc(null)}
            aria-hidden="true"
          />
          <div className="relative z-10 w-full max-w-lg rounded-xl border border-slate-200 bg-white p-6 shadow-xl">
            <h3 className="text-base font-semibold text-slate-900">
              Document Preview Placeholder
            </h3>
            <p className="mt-1 text-xs text-slate-500">
              {DOCUMENT_TYPE_LABELS[previewDoc.documentType]} &middot; {previewDoc.fileName}
            </p>
            <div className="mt-4 flex h-48 flex-col items-center justify-center rounded-lg border border-dashed border-slate-300 bg-slate-50 p-6 text-center">
              <FileText className="h-8 w-8 text-slate-400" aria-hidden="true" />
              <p className="mt-2 text-sm font-medium text-slate-700">
                Mock Document Viewer
              </p>
              <p className="mt-1 text-xs text-slate-500">
                Sensitive files are not stored or served from public URLs in mock mode.
              </p>
            </div>
            <div className="mt-4 flex justify-end">
              <Button variant="outline" size="sm" onClick={() => setPreviewDoc(null)}>
                Close Preview
              </Button>
            </div>
          </div>
        </div>
      ) : null}

      {/* Document Reject / Request Info Reason Modal */}
      {docActionModal ? (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
        >
          <div
            className="fixed inset-0 bg-slate-950/50 backdrop-blur-xs"
            onClick={() => setDocActionModal(null)}
            aria-hidden="true"
          />
          <div className="relative z-10 w-full max-w-md rounded-xl border border-slate-200 bg-white p-6 shadow-xl">
            <h3 className="text-base font-semibold text-slate-900">
              {docActionModal.decision === "rejected"
                ? "Reject Document"
                : "Request Additional Information"}
            </h3>
            <p className="mt-1 text-sm text-slate-500">
              Provide a clear reason for {DOCUMENT_TYPE_LABELS[docActionModal.doc.documentType]}.
            </p>
            <div className="mt-4 space-y-2">
              <Label htmlFor="doc-reason" required>
                Reason
              </Label>
              <Textarea
                id="doc-reason"
                value={reasonInput}
                onChange={(e) => setReasonInput(e.target.value)}
                placeholder="Explain what is missing or invalid..."
              />
              {modalError ? (
                <p role="alert" className="text-xs font-medium text-red-600">
                  {modalError}
                </p>
              ) : null}
            </div>
            <div className="mt-5 flex justify-end gap-2">
              <Button variant="outline" onClick={() => setDocActionModal(null)}>
                Cancel
              </Button>
              <Button
                variant={docActionModal.decision === "rejected" ? "danger" : "primary"}
                onClick={handleDocDecisionWithReason}
                disabled={reviewDocMutation.isPending}
              >
                Submit Decision
              </Button>
            </div>
          </div>
        </div>
      ) : null}

      {/* Partner-level Reject / Request Info Reason Modal */}
      {partnerActionModal ? (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
        >
          <div
            className="fixed inset-0 bg-slate-950/50 backdrop-blur-xs"
            onClick={() => setPartnerActionModal(null)}
            aria-hidden="true"
          />
          <div className="relative z-10 w-full max-w-md rounded-xl border border-slate-200 bg-white p-6 shadow-xl">
            <h3 className="text-base font-semibold text-slate-900">
              {partnerActionModal === "rejected"
                ? "Reject Partner Verification"
                : "Request Additional Partner Information"}
            </h3>
            <p className="mt-1 text-sm text-slate-500">
              A compliance reason is required and will be logged in verification history.
            </p>
            <div className="mt-4 space-y-2">
              <Label htmlFor="partner-ver-reason" required>
                Reason
              </Label>
              <Textarea
                id="partner-ver-reason"
                value={reasonInput}
                onChange={(e) => setReasonInput(e.target.value)}
                placeholder="Enter compliance findings or required follow-up..."
              />
              {modalError ? (
                <p role="alert" className="text-xs font-medium text-red-600">
                  {modalError}
                </p>
              ) : null}
            </div>
            <div className="mt-5 flex justify-end gap-2">
              <Button variant="outline" onClick={() => setPartnerActionModal(null)}>
                Cancel
              </Button>
              <Button
                variant={partnerActionModal === "rejected" ? "danger" : "primary"}
                onClick={() => {
                  if (!reasonInput.trim()) {
                    setModalError("A reason is required.");
                    return;
                  }
                  handlePartnerDecision(partnerActionModal, reasonInput);
                }}
                disabled={verifyStatusMutation.isPending}
              >
                Confirm Decision
              </Button>
            </div>
          </div>
        </div>
      ) : null}
    </div>
  );
}
