import { randomUUID } from "node:crypto";
import type { OrganizationContext } from "../../common/types/express.js";
import type { Prisma } from "../../generated/prisma/client.js";
import type {
  PartnerDocumentType,
  PartnerType,
  PartnerVerificationState,
} from "../../generated/prisma/enums.js";
import { prisma } from "../../infrastructure/database/prisma.js";
import {
  TenantResourceNotFoundError,
  createTenantScope,
} from "../../infrastructure/database/tenant-scope.js";
import type {
  RegisterPartnerDocumentInput,
  ReviewPartnerDocumentInput,
  ReviewPartnerVerificationInput,
  SubmitPartnerVerificationInput,
  UpdatePartnerDocumentMetadataInput,
} from "./partners.schemas.js";
import {
  PartnerConflictError,
  type PartnerVerificationHistoryItem,
} from "./partners.service.js";

export interface SafePartnerDocumentResponse {
  id: string;
  partnerId: string;
  organizationId: string;
  documentType: PartnerDocumentType;
  name: string;
  mimeType: string;
  fileSize: number;
  verificationStatus: PartnerVerificationState;
  uploadedBy: string | null;
  verifiedBy: string | null;
  verifiedAt: Date | null;
  rejectionReason: string | null;
  createdAt: Date;
  updatedAt: Date;
}

export interface PartnerVerificationOverview {
  partnerId: string;
  verificationStatus: PartnerVerificationState;
  history: PartnerVerificationHistoryItem[];
}

export class StorageNotConfiguredError extends Error {
  public readonly statusCode = 501;

  constructor(
    message = "Private object storage is not configured in this environment",
  ) {
    super(message);
    this.name = "StorageNotConfiguredError";
  }
}

const MANDATORY_DOCS_BY_PARTNER_TYPE: Record<
  PartnerType,
  readonly PartnerDocumentType[]
> = {
  INDIVIDUAL: [
    "IDENTITY_PROOF",
    "ADDRESS_PROOF",
    "TAX_CERTIFICATE",
    "BANK_PROOF",
  ],
  BUSINESS: [
    "BUSINESS_REGISTRATION",
    "TAX_CERTIFICATE",
    "BANK_PROOF",
    "IDENTITY_PROOF",
  ],
};

const ALLOWED_DOCUMENT_TRANSITIONS: Record<
  PartnerVerificationState,
  readonly PartnerVerificationState[]
> = {
  PENDING: ["IN_REVIEW"],
  IN_REVIEW: ["VERIFIED", "REJECTED"],
  REJECTED: ["PENDING", "RESUBMISSION_REQUIRED"],
  RESUBMISSION_REQUIRED: ["IN_REVIEW", "PENDING"],
  VERIFIED: [],
};

const documentSelect = {
  id: true,
  partnerId: true,
  organizationId: true,
  documentType: true,
  documentName: true,
  mimeType: true,
  fileSize: true,
  verificationStatus: true,
  uploadedBy: true,
  verifiedBy: true,
  verifiedAt: true,
  rejectionReason: true,
  createdAt: true,
  updatedAt: true,
} satisfies Prisma.PartnerDocumentSelect;

function mapDocumentRow(row: {
  id: string;
  partnerId: string;
  organizationId: string;
  documentType: PartnerDocumentType;
  documentName: string;
  mimeType: string;
  fileSize: number;
  verificationStatus: PartnerVerificationState;
  uploadedBy: string | null;
  verifiedBy: string | null;
  verifiedAt: Date | null;
  rejectionReason: string | null;
  createdAt: Date;
  updatedAt: Date;
}): SafePartnerDocumentResponse {
  return {
    id: row.id,
    partnerId: row.partnerId,
    organizationId: row.organizationId,
    documentType: row.documentType,
    name: row.documentName,
    mimeType: row.mimeType,
    fileSize: row.fileSize,
    verificationStatus: row.verificationStatus,
    uploadedBy: row.uploadedBy,
    verifiedBy: row.verifiedBy,
    verifiedAt: row.verifiedAt,
    rejectionReason: row.rejectionReason,
    createdAt: row.createdAt,
    updatedAt: row.updatedAt,
  };
}

async function requireNonArchivedPartnerForKyc(
  tx: Prisma.TransactionClient,
  organizationId: string,
  partnerId: string,
  isReadOnly: boolean,
) {
  const partner = await tx.partner.findFirst({
    where: { id: partnerId, organizationId },
    select: {
      id: true,
      partnerCode: true,
      partnerType: true,
      status: true,
      verificationStatus: true,
      deletedAt: true,
    },
  });

  if (!partner) {
    throw new TenantResourceNotFoundError("Partner not found");
  }

  if (partner.status === "ARCHIVED" || partner.deletedAt !== null) {
    if (isReadOnly) {
      throw new TenantResourceNotFoundError("Partner not found");
    }
    throw new PartnerConflictError(
      "Archived partners cannot modify documents or verification state",
    );
  }

  return partner;
}

export async function listPartnerDocuments(
  ctx: OrganizationContext,
  partnerId: string,
): Promise<SafePartnerDocumentResponse[]> {
  const tenant = createTenantScope(ctx);

  return prisma.$transaction(async (tx) => {
    await requireNonArchivedPartnerForKyc(
      tx,
      tenant.organizationId,
      partnerId,
      true,
    );

    const rows = await tx.partnerDocument.findMany({
      where: tenant.where({ partnerId, deletedAt: null }),
      orderBy: [{ createdAt: "desc" }, { id: "desc" }],
      select: documentSelect,
    });

    return rows.map(mapDocumentRow);
  });
}

export async function registerPartnerDocument(
  ctx: OrganizationContext,
  partnerId: string,
  input: RegisterPartnerDocumentInput,
): Promise<SafePartnerDocumentResponse> {
  const tenant = createTenantScope(ctx);

  return prisma.$transaction(async (tx) => {
    const partner = await requireNonArchivedPartnerForKyc(
      tx,
      tenant.organizationId,
      partnerId,
      false,
    );

    // Generate unpredictable internal storage key (never exposed in responses)
    const internalStorageKey = `tenants/${tenant.organizationId}/partners/${partner.id}/docs/${randomUUID()}`;

    const doc = await tx.partnerDocument.create({
      data: tenant.createData({
        partnerId: partner.id,
        documentType: input.documentType,
        documentName: input.name,
        storageKey: internalStorageKey,
        mimeType: input.mimeType,
        fileSize: input.fileSize,
        verificationStatus: "PENDING" as const,
        uploadedBy: ctx.userId,
      }),
      select: documentSelect,
    });

    await tx.partnerActivity.create({
      data: tenant.createData({
        partnerId: partner.id,
        actorUserId: ctx.userId,
        activityType: "PARTNER_DOCUMENT_ADDED" as const,
        description: `Registered ${doc.documentType} document for ${partner.partnerCode}.`,
        metadata: {
          documentId: doc.id,
          documentType: doc.documentType,
          mimeType: doc.mimeType,
          fileSize: doc.fileSize,
        },
      }),
    });

    return mapDocumentRow(doc);
  });
}

export async function getPartnerDocumentById(
  ctx: OrganizationContext,
  partnerId: string,
  documentId: string,
): Promise<SafePartnerDocumentResponse> {
  const tenant = createTenantScope(ctx);

  return prisma.$transaction(async (tx) => {
    await requireNonArchivedPartnerForKyc(
      tx,
      tenant.organizationId,
      partnerId,
      true,
    );

    const doc = await tx.partnerDocument.findFirst({
      where: tenant.where({ id: documentId, partnerId, deletedAt: null }),
      select: documentSelect,
    });

    if (!doc) {
      throw new TenantResourceNotFoundError("Partner document not found");
    }

    return mapDocumentRow(doc);
  });
}

export async function updatePartnerDocumentMetadata(
  ctx: OrganizationContext,
  partnerId: string,
  documentId: string,
  input: UpdatePartnerDocumentMetadataInput,
): Promise<SafePartnerDocumentResponse> {
  const tenant = createTenantScope(ctx);

  return prisma.$transaction(async (tx) => {
    const partner = await requireNonArchivedPartnerForKyc(
      tx,
      tenant.organizationId,
      partnerId,
      false,
    );

    const existing = await tx.partnerDocument.findFirst({
      where: tenant.where({ id: documentId, partnerId: partner.id, deletedAt: null }),
      select: documentSelect,
    });

    if (!existing) {
      throw new TenantResourceNotFoundError("Partner document not found");
    }

    if (existing.verificationStatus === "VERIFIED") {
      throw new PartnerConflictError(
        "Verified documents cannot have their metadata modified",
      );
    }

    const changedFields: string[] = [];
    const updateData: Prisma.PartnerDocumentUpdateInput = {};
    if (input.documentType !== undefined) {
      updateData.documentType = input.documentType;
      changedFields.push("documentType");
    }
    if (input.name !== undefined) {
      updateData.documentName = input.name;
      changedFields.push("name");
    }

    const updated = await tx.partnerDocument.update({
      where: { id: existing.id },
      data: updateData,
      select: documentSelect,
    });

    await tx.partnerActivity.create({
      data: tenant.createData({
        partnerId: partner.id,
        actorUserId: ctx.userId,
        activityType: "PARTNER_DOCUMENT_UPDATED" as const,
        description: `Updated document metadata for ${partner.partnerCode}.`,
        metadata: {
          documentId: updated.id,
          changedFields,
        },
      }),
    });

    return mapDocumentRow(updated);
  });
}

export async function archivePartnerDocument(
  ctx: OrganizationContext,
  partnerId: string,
  documentId: string,
): Promise<{ id: string; deletedAt: Date }> {
  const tenant = createTenantScope(ctx);

  return prisma.$transaction(async (tx) => {
    const partner = await requireNonArchivedPartnerForKyc(
      tx,
      tenant.organizationId,
      partnerId,
      false,
    );

    const existing = await tx.partnerDocument.findFirst({
      where: tenant.where({ id: documentId, partnerId: partner.id, deletedAt: null }),
      select: { id: true, documentType: true, verificationStatus: true },
    });

    if (!existing) {
      throw new TenantResourceNotFoundError("Partner document not found");
    }

    const archivedAt = new Date();
    await tx.partnerDocument.update({
      where: { id: existing.id },
      data: { deletedAt: archivedAt },
    });

    await tx.partnerActivity.create({
      data: tenant.createData({
        partnerId: partner.id,
        actorUserId: ctx.userId,
        activityType: "PARTNER_DOCUMENT_ARCHIVED" as const,
        description: `Archived ${existing.documentType} document for ${partner.partnerCode}.`,
        metadata: {
          documentId: existing.id,
          documentType: existing.documentType,
        },
      }),
    });

    return { id: existing.id, deletedAt: archivedAt };
  });
}

export async function requestPartnerDocumentDownloadUrl(
  ctx: OrganizationContext,
  partnerId: string,
  documentId: string,
): Promise<never> {
  await getPartnerDocumentById(ctx, partnerId, documentId);
  throw new StorageNotConfiguredError();
}

export async function reviewPartnerDocument(
  ctx: OrganizationContext,
  partnerId: string,
  documentId: string,
  input: ReviewPartnerDocumentInput,
): Promise<SafePartnerDocumentResponse> {
  const tenant = createTenantScope(ctx);

  return prisma.$transaction(async (tx) => {
    const partner = await requireNonArchivedPartnerForKyc(
      tx,
      tenant.organizationId,
      partnerId,
      false,
    );

    await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${`partner_doc:${documentId}`}))`;

    const existing = await tx.partnerDocument.findFirst({
      where: tenant.where({ id: documentId, partnerId: partner.id, deletedAt: null }),
      select: documentSelect,
    });

    if (!existing) {
      throw new TenantResourceNotFoundError("Partner document not found");
    }

    const allowed = ALLOWED_DOCUMENT_TRANSITIONS[existing.verificationStatus];
    if (!allowed.includes(input.status)) {
      throw new PartnerConflictError(
        `Invalid document status transition from ${existing.verificationStatus} to ${input.status}`,
      );
    }

    const now = new Date();
    const isDecision =
      input.status === "VERIFIED" || input.status === "REJECTED";

    const updated = await tx.partnerDocument.update({
      where: { id: existing.id },
      data: {
        verificationStatus: input.status,
        verifiedBy: isDecision ? ctx.userId : existing.verifiedBy,
        verifiedAt: isDecision ? now : existing.verifiedAt,
        rejectionReason:
          input.status === "REJECTED"
            ? (input.rejectionReason ?? null)
            : input.status === "VERIFIED"
              ? null
              : existing.rejectionReason,
      },
      select: documentSelect,
    });

    if (input.status === "VERIFIED" || input.status === "REJECTED") {
      await tx.partnerActivity.create({
        data: tenant.createData({
          partnerId: partner.id,
          actorUserId: ctx.userId,
          activityType:
            input.status === "VERIFIED"
              ? ("PARTNER_DOCUMENT_VERIFIED" as const)
              : ("PARTNER_DOCUMENT_REJECTED" as const),
          description: `${input.status === "VERIFIED" ? "Verified" : "Rejected"} ${updated.documentType} document for ${partner.partnerCode}.`,
          metadata: {
            documentId: updated.id,
            previousStatus: existing.verificationStatus,
            nextStatus: updated.verificationStatus,
          },
        }),
      });
    }

    return mapDocumentRow(updated);
  });
}

export async function getPartnerVerificationOverview(
  ctx: OrganizationContext,
  partnerId: string,
): Promise<PartnerVerificationOverview> {
  const tenant = createTenantScope(ctx);

  return prisma.$transaction(async (tx) => {
    const partner = await requireNonArchivedPartnerForKyc(
      tx,
      tenant.organizationId,
      partnerId,
      true,
    );

    const rows = await tx.partnerVerification.findMany({
      where: tenant.where({ partnerId: partner.id }),
      orderBy: [{ submittedAt: "desc" }, { createdAt: "desc" }, { id: "desc" }],
      select: {
        id: true,
        verificationType: true,
        status: true,
        submittedAt: true,
        reviewedAt: true,
        rejectionReason: true,
        remarks: true,
        reviewedByUser: {
          select: { id: true, firstName: true, lastName: true },
        },
      },
    });

    return {
      partnerId: partner.id,
      verificationStatus: partner.verificationStatus,
      history: rows.map((v) => ({
        id: v.id,
        verificationType: v.verificationType,
        status: v.status,
        submittedAt: v.submittedAt,
        reviewedAt: v.reviewedAt,
        rejectionReason: v.rejectionReason,
        remarks: v.remarks,
        reviewer: v.reviewedByUser,
      })),
    };
  });
}

async function assertMandatoryKycDocuments(
  tx: Prisma.TransactionClient,
  organizationId: string,
  partnerId: string,
  partnerType: PartnerType,
  requireVerified: boolean,
): Promise<void> {
  const mandatoryTypes = MANDATORY_DOCS_BY_PARTNER_TYPE[partnerType];
  const docs = await tx.partnerDocument.findMany({
    where: {
      organizationId,
      partnerId,
      deletedAt: null,
      documentType: { in: [...mandatoryTypes] },
    },
    select: {
      id: true,
      verificationStatus: true,
    },
  });

  if (docs.length === 0) {
    throw new PartnerConflictError(
      `At least one mandatory KYC document (${mandatoryTypes.join(", ")}) is required`,
    );
  }

  if (requireVerified) {
    const hasVerified = docs.some((d) => d.verificationStatus === "VERIFIED");
    const hasRejected = docs.some((d) => d.verificationStatus === "REJECTED");
    if (!hasVerified || hasRejected) {
      throw new PartnerConflictError(
        "Mandatory KYC documents must be verified with no rejected documents before approval",
      );
    }
  }
}

export async function submitPartnerVerification(
  ctx: OrganizationContext,
  partnerId: string,
  input: SubmitPartnerVerificationInput,
): Promise<PartnerVerificationOverview> {
  const tenant = createTenantScope(ctx);

  return prisma.$transaction(async (tx) => {
    await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${`partner_verif:${partnerId}`}))`;

    const partner = await requireNonArchivedPartnerForKyc(
      tx,
      tenant.organizationId,
      partnerId,
      false,
    );

    if (partner.verificationStatus !== "PENDING") {
      throw new PartnerConflictError(
        `Cannot submit verification from ${partner.verificationStatus} state`,
      );
    }

    await assertMandatoryKycDocuments(
      tx,
      tenant.organizationId,
      partner.id,
      partner.partnerType,
      false,
    );

    const submittedAt = new Date();
    const verificationType =
      partner.partnerType === "INDIVIDUAL" ? ("KYC" as const) : ("KYB" as const);

    await tx.partner.update({
      where: {
        id_organizationId: {
          id: partner.id,
          organizationId: tenant.organizationId,
        },
      },
      data: {
        verificationStatus: "IN_REVIEW",
        updatedBy: ctx.userId,
      },
    });

    await tx.partnerVerification.create({
      data: tenant.createData({
        partnerId: partner.id,
        verificationType,
        status: "IN_REVIEW" as const,
        submittedAt,
        remarks: input?.remarks ?? null,
      }),
    });

    await tx.partnerActivity.create({
      data: tenant.createData({
        partnerId: partner.id,
        actorUserId: ctx.userId,
        activityType: "PARTNER_VERIFICATION_SUBMITTED" as const,
        description: `Submitted ${partner.partnerCode} for ${verificationType} verification.`,
        metadata: { verificationType },
      }),
    });

    const rows = await tx.partnerVerification.findMany({
      where: tenant.where({ partnerId: partner.id }),
      orderBy: [{ submittedAt: "desc" }, { createdAt: "desc" }, { id: "desc" }],
      select: {
        id: true,
        verificationType: true,
        status: true,
        submittedAt: true,
        reviewedAt: true,
        rejectionReason: true,
        remarks: true,
        reviewedByUser: {
          select: { id: true, firstName: true, lastName: true },
        },
      },
    });

    return {
      partnerId: partner.id,
      verificationStatus: "IN_REVIEW",
      history: rows.map((v) => ({
        id: v.id,
        verificationType: v.verificationType,
        status: v.status,
        submittedAt: v.submittedAt,
        reviewedAt: v.reviewedAt,
        rejectionReason: v.rejectionReason,
        remarks: v.remarks,
        reviewer: v.reviewedByUser,
      })),
    };
  });
}

export async function reviewPartnerVerification(
  ctx: OrganizationContext,
  partnerId: string,
  input: ReviewPartnerVerificationInput,
): Promise<PartnerVerificationOverview> {
  const tenant = createTenantScope(ctx);

  return prisma.$transaction(async (tx) => {
    await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${`partner_verif:${partnerId}`}))`;

    const partner = await requireNonArchivedPartnerForKyc(
      tx,
      tenant.organizationId,
      partnerId,
      false,
    );

    if (partner.verificationStatus !== "IN_REVIEW") {
      throw new PartnerConflictError(
        `Cannot review verification while partner is in ${partner.verificationStatus} state`,
      );
    }

    if (input.decision === "VERIFIED") {
      await assertMandatoryKycDocuments(
        tx,
        tenant.organizationId,
        partner.id,
        partner.partnerType,
        true,
      );
    }

    const reviewedAt = new Date();
    const verificationType =
      partner.partnerType === "INDIVIDUAL" ? ("KYC" as const) : ("KYB" as const);

    await tx.partner.update({
      where: {
        id_organizationId: {
          id: partner.id,
          organizationId: tenant.organizationId,
        },
      },
      data: {
        verificationStatus: input.decision,
        updatedBy: ctx.userId,
      },
    });

    await tx.partnerVerification.create({
      data: tenant.createData({
        partnerId: partner.id,
        verificationType,
        status: input.decision,
        submittedAt: reviewedAt,
        reviewedAt,
        reviewedBy: ctx.userId,
        rejectionReason:
          input.decision === "REJECTED" ? (input.rejectionReason ?? null) : null,
        remarks: input.remarks ?? null,
      }),
    });

    await tx.partnerActivity.create({
      data: tenant.createData({
        partnerId: partner.id,
        actorUserId: ctx.userId,
        activityType:
          input.decision === "VERIFIED"
            ? ("PARTNER_VERIFICATION_APPROVED" as const)
            : ("PARTNER_VERIFICATION_REJECTED" as const),
        description: `${input.decision === "VERIFIED" ? "Approved" : "Rejected"} ${verificationType} verification for ${partner.partnerCode}.`,
        metadata: {
          verificationType,
          decision: input.decision,
        },
      }),
    });

    const rows = await tx.partnerVerification.findMany({
      where: tenant.where({ partnerId: partner.id }),
      orderBy: [{ submittedAt: "desc" }, { createdAt: "desc" }, { id: "desc" }],
      select: {
        id: true,
        verificationType: true,
        status: true,
        submittedAt: true,
        reviewedAt: true,
        rejectionReason: true,
        remarks: true,
        reviewedByUser: {
          select: { id: true, firstName: true, lastName: true },
        },
      },
    });

    return {
      partnerId: partner.id,
      verificationStatus: input.decision,
      history: rows.map((v) => ({
        id: v.id,
        verificationType: v.verificationType,
        status: v.status,
        submittedAt: v.submittedAt,
        reviewedAt: v.reviewedAt,
        rejectionReason: v.rejectionReason,
        remarks: v.remarks,
        reviewer: v.reviewedByUser,
      })),
    };
  });
}

export async function resubmitPartnerVerification(
  ctx: OrganizationContext,
  partnerId: string,
  input: SubmitPartnerVerificationInput,
): Promise<PartnerVerificationOverview> {
  const tenant = createTenantScope(ctx);

  return prisma.$transaction(async (tx) => {
    await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${`partner_verif:${partnerId}`}))`;

    const partner = await requireNonArchivedPartnerForKyc(
      tx,
      tenant.organizationId,
      partnerId,
      false,
    );

    if (
      partner.verificationStatus !== "REJECTED" &&
      partner.verificationStatus !== "RESUBMISSION_REQUIRED"
    ) {
      throw new PartnerConflictError(
        `Cannot resubmit verification from ${partner.verificationStatus} state`,
      );
    }

    await assertMandatoryKycDocuments(
      tx,
      tenant.organizationId,
      partner.id,
      partner.partnerType,
      false,
    );

    const submittedAt = new Date();
    const verificationType =
      partner.partnerType === "INDIVIDUAL" ? ("KYC" as const) : ("KYB" as const);

    await tx.partner.update({
      where: {
        id_organizationId: {
          id: partner.id,
          organizationId: tenant.organizationId,
        },
      },
      data: {
        verificationStatus: "IN_REVIEW",
        updatedBy: ctx.userId,
      },
    });

    await tx.partnerVerification.create({
      data: tenant.createData({
        partnerId: partner.id,
        verificationType,
        status: "IN_REVIEW" as const,
        submittedAt,
        remarks: input?.remarks ?? null,
      }),
    });

    await tx.partnerActivity.create({
      data: tenant.createData({
        partnerId: partner.id,
        actorUserId: ctx.userId,
        activityType: "PARTNER_VERIFICATION_RESUBMITTED" as const,
        description: `Resubmitted ${partner.partnerCode} for ${verificationType} verification.`,
        metadata: { verificationType },
      }),
    });

    const rows = await tx.partnerVerification.findMany({
      where: tenant.where({ partnerId: partner.id }),
      orderBy: [{ submittedAt: "desc" }, { createdAt: "desc" }, { id: "desc" }],
      select: {
        id: true,
        verificationType: true,
        status: true,
        submittedAt: true,
        reviewedAt: true,
        rejectionReason: true,
        remarks: true,
        reviewedByUser: {
          select: { id: true, firstName: true, lastName: true },
        },
      },
    });

    return {
      partnerId: partner.id,
      verificationStatus: "IN_REVIEW",
      history: rows.map((v) => ({
        id: v.id,
        verificationType: v.verificationType,
        status: v.status,
        submittedAt: v.submittedAt,
        reviewedAt: v.reviewedAt,
        rejectionReason: v.rejectionReason,
        remarks: v.remarks,
        reviewer: v.reviewedByUser,
      })),
    };
  });
}
