import type { Request, RequestHandler, Response } from "express";
import {
  TenantResourceNotFoundError,
  requireOrganizationContext,
} from "../../infrastructure/database/tenant-scope.js";
import {
  defaultSecurityAuditLogger,
  type SecurityAuditEventType,
} from "../auth/security-audit.service.js";
import {
  partnerDocumentIdParamSchema,
  partnerIdParamSchema,
  registerPartnerDocumentSchema,
  reviewPartnerDocumentSchema,
  reviewPartnerVerificationSchema,
  submitPartnerVerificationSchema,
  updatePartnerDocumentMetadataSchema,
} from "./partners.schemas.js";
import { PartnerConflictError } from "./partners.service.js";
import {
  StorageNotConfiguredError,
  archivePartnerDocument,
  getPartnerDocumentById,
  getPartnerVerificationOverview,
  listPartnerDocuments,
  registerPartnerDocument,
  requestPartnerDocumentDownloadUrl,
  resubmitPartnerVerification,
  reviewPartnerDocument,
  reviewPartnerVerification,
  submitPartnerVerification,
  updatePartnerDocumentMetadata,
} from "./partner-kyc.service.js";

function handleKycError(
  error: unknown,
  res: Response,
  next: (err?: unknown) => void,
): void {
  if (error instanceof TenantResourceNotFoundError) {
    res.status(404).json({ success: false, message: error.message });
    return;
  }
  if (error instanceof PartnerConflictError) {
    res.status(409).json({ success: false, message: error.message });
    return;
  }
  if (error instanceof StorageNotConfiguredError) {
    res.status(501).json({ success: false, message: error.message });
    return;
  }
  next(error);
}

function recordKycSecurityAudit(
  req: Request,
  eventType: SecurityAuditEventType,
  userId: string,
  organizationId: string,
  action: string,
  resourceId: string,
): void {
  const reqIdHeader = req.get("x-request-id");
  const requestId =
    typeof req.id === "string"
      ? req.id
      : typeof req.id === "number"
        ? String(req.id)
        : reqIdHeader ?? null;
  const userAgent = req.get("user-agent");

  defaultSecurityAuditLogger.record({
    eventType,
    userId,
    organizationId,
    action,
    resource: resourceId,
    requestId,
    ipAddress: req.ip ? req.ip.slice(0, 45) : null,
    userAgent: userAgent ? userAgent.slice(0, 512) : null,
    outcome: "success",
  });
}

export const listPartnerDocumentsController: RequestHandler = async (
  req,
  res,
  next,
) => {
  try {
    const ctx = requireOrganizationContext(req);
    const parsedParams = partnerIdParamSchema.safeParse(req.params);
    if (!parsedParams.success) {
      res.status(400).json({
        success: false,
        message: "Invalid partner ID",
        errors: parsedParams.error.flatten().fieldErrors,
      });
      return;
    }

    const items = await listPartnerDocuments(ctx, parsedParams.data.partnerId);
    res.status(200).json({
      success: true,
      message: "Partner documents retrieved successfully",
      data: { items },
    });
  } catch (error) {
    handleKycError(error, res, next);
  }
};

export const registerPartnerDocumentController: RequestHandler = async (
  req,
  res,
  next,
) => {
  try {
    const ctx = requireOrganizationContext(req);
    const parsedParams = partnerIdParamSchema.safeParse(req.params);
    if (!parsedParams.success) {
      res.status(400).json({
        success: false,
        message: "Invalid partner ID",
        errors: parsedParams.error.flatten().fieldErrors,
      });
      return;
    }

    const parsedBody = registerPartnerDocumentSchema.safeParse(req.body);
    if (!parsedBody.success) {
      res.status(400).json({
        success: false,
        message: "Invalid partner document payload",
        errors: parsedBody.error.flatten().fieldErrors,
      });
      return;
    }

    const doc = await registerPartnerDocument(
      ctx,
      parsedParams.data.partnerId,
      parsedBody.data,
    );
    res.status(201).json({
      success: true,
      message: "Partner document registered successfully",
      data: doc,
    });
  } catch (error) {
    handleKycError(error, res, next);
  }
};

export const getPartnerDocumentController: RequestHandler = async (
  req,
  res,
  next,
) => {
  try {
    const ctx = requireOrganizationContext(req);
    const parsedParams = partnerDocumentIdParamSchema.safeParse(req.params);
    if (!parsedParams.success) {
      res.status(400).json({
        success: false,
        message: "Invalid partner or document ID",
        errors: parsedParams.error.flatten().fieldErrors,
      });
      return;
    }

    const doc = await getPartnerDocumentById(
      ctx,
      parsedParams.data.partnerId,
      parsedParams.data.documentId,
    );
    res.status(200).json({
      success: true,
      message: "Partner document retrieved successfully",
      data: doc,
    });
  } catch (error) {
    handleKycError(error, res, next);
  }
};

export const updatePartnerDocumentMetadataController: RequestHandler = async (
  req,
  res,
  next,
) => {
  try {
    const ctx = requireOrganizationContext(req);
    const parsedParams = partnerDocumentIdParamSchema.safeParse(req.params);
    if (!parsedParams.success) {
      res.status(400).json({
        success: false,
        message: "Invalid partner or document ID",
        errors: parsedParams.error.flatten().fieldErrors,
      });
      return;
    }

    const parsedBody = updatePartnerDocumentMetadataSchema.safeParse(req.body);
    if (!parsedBody.success) {
      res.status(400).json({
        success: false,
        message: "Invalid partner document update payload",
        errors: parsedBody.error.flatten().fieldErrors,
      });
      return;
    }

    const doc = await updatePartnerDocumentMetadata(
      ctx,
      parsedParams.data.partnerId,
      parsedParams.data.documentId,
      parsedBody.data,
    );
    res.status(200).json({
      success: true,
      message: "Partner document updated successfully",
      data: doc,
    });
  } catch (error) {
    handleKycError(error, res, next);
  }
};

export const archivePartnerDocumentController: RequestHandler = async (
  req,
  res,
  next,
) => {
  try {
    const ctx = requireOrganizationContext(req);
    const parsedParams = partnerDocumentIdParamSchema.safeParse(req.params);
    if (!parsedParams.success) {
      res.status(400).json({
        success: false,
        message: "Invalid partner or document ID",
        errors: parsedParams.error.flatten().fieldErrors,
      });
      return;
    }

    const result = await archivePartnerDocument(
      ctx,
      parsedParams.data.partnerId,
      parsedParams.data.documentId,
    );
    res.status(200).json({
      success: true,
      message: "Partner document archived successfully",
      data: result,
    });
  } catch (error) {
    handleKycError(error, res, next);
  }
};

export const requestPartnerDocumentDownloadUrlController: RequestHandler = async (
  req,
  res,
  next,
) => {
  try {
    const ctx = requireOrganizationContext(req);
    const parsedParams = partnerDocumentIdParamSchema.safeParse(req.params);
    if (!parsedParams.success) {
      res.status(400).json({
        success: false,
        message: "Invalid partner or document ID",
        errors: parsedParams.error.flatten().fieldErrors,
      });
      return;
    }

    await requestPartnerDocumentDownloadUrl(
      ctx,
      parsedParams.data.partnerId,
      parsedParams.data.documentId,
    );
  } catch (error) {
    handleKycError(error, res, next);
  }
};

export const reviewPartnerDocumentController: RequestHandler = async (
  req,
  res,
  next,
) => {
  try {
    const ctx = requireOrganizationContext(req);
    const parsedParams = partnerDocumentIdParamSchema.safeParse(req.params);
    if (!parsedParams.success) {
      res.status(400).json({
        success: false,
        message: "Invalid partner or document ID",
        errors: parsedParams.error.flatten().fieldErrors,
      });
      return;
    }

    const parsedBody = reviewPartnerDocumentSchema.safeParse(req.body);
    if (!parsedBody.success) {
      res.status(400).json({
        success: false,
        message: "Invalid document review payload",
        errors: parsedBody.error.flatten().fieldErrors,
      });
      return;
    }

    const doc = await reviewPartnerDocument(
      ctx,
      parsedParams.data.partnerId,
      parsedParams.data.documentId,
      parsedBody.data,
    );

    if (doc.verificationStatus === "VERIFIED") {
      recordKycSecurityAudit(
        req,
        "PARTNER_DOCUMENT_VERIFIED",
        ctx.userId,
        ctx.organizationId,
        "partners.verify",
        doc.id,
      );
    } else if (doc.verificationStatus === "REJECTED") {
      recordKycSecurityAudit(
        req,
        "PARTNER_DOCUMENT_REJECTED",
        ctx.userId,
        ctx.organizationId,
        "partners.verify",
        doc.id,
      );
    }

    res.status(200).json({
      success: true,
      message: "Partner document reviewed successfully",
      data: doc,
    });
  } catch (error) {
    handleKycError(error, res, next);
  }
};

export const getPartnerVerificationController: RequestHandler = async (
  req,
  res,
  next,
) => {
  try {
    const ctx = requireOrganizationContext(req);
    const parsedParams = partnerIdParamSchema.safeParse(req.params);
    if (!parsedParams.success) {
      res.status(400).json({
        success: false,
        message: "Invalid partner ID",
        errors: parsedParams.error.flatten().fieldErrors,
      });
      return;
    }

    const overview = await getPartnerVerificationOverview(
      ctx,
      parsedParams.data.partnerId,
    );
    res.status(200).json({
      success: true,
      message: "Partner verification retrieved successfully",
      data: overview,
    });
  } catch (error) {
    handleKycError(error, res, next);
  }
};

export const submitPartnerVerificationController: RequestHandler = async (
  req,
  res,
  next,
) => {
  try {
    const ctx = requireOrganizationContext(req);
    const parsedParams = partnerIdParamSchema.safeParse(req.params);
    if (!parsedParams.success) {
      res.status(400).json({
        success: false,
        message: "Invalid partner ID",
        errors: parsedParams.error.flatten().fieldErrors,
      });
      return;
    }

    const parsedBody = submitPartnerVerificationSchema.safeParse(req.body ?? {});
    if (!parsedBody.success) {
      res.status(400).json({
        success: false,
        message: "Invalid verification submission payload",
        errors: parsedBody.error.flatten().fieldErrors,
      });
      return;
    }

    const overview = await submitPartnerVerification(
      ctx,
      parsedParams.data.partnerId,
      parsedBody.data,
    );
    res.status(200).json({
      success: true,
      message: "Partner submitted for verification successfully",
      data: overview,
    });
  } catch (error) {
    handleKycError(error, res, next);
  }
};

export const reviewPartnerVerificationController: RequestHandler = async (
  req,
  res,
  next,
) => {
  try {
    const ctx = requireOrganizationContext(req);
    const parsedParams = partnerIdParamSchema.safeParse(req.params);
    if (!parsedParams.success) {
      res.status(400).json({
        success: false,
        message: "Invalid partner ID",
        errors: parsedParams.error.flatten().fieldErrors,
      });
      return;
    }

    const parsedBody = reviewPartnerVerificationSchema.safeParse(req.body);
    if (!parsedBody.success) {
      res.status(400).json({
        success: false,
        message: "Invalid verification review payload",
        errors: parsedBody.error.flatten().fieldErrors,
      });
      return;
    }

    const overview = await reviewPartnerVerification(
      ctx,
      parsedParams.data.partnerId,
      parsedBody.data,
    );

    recordKycSecurityAudit(
      req,
      overview.verificationStatus === "VERIFIED"
        ? "PARTNER_VERIFICATION_APPROVED"
        : "PARTNER_VERIFICATION_REJECTED",
      ctx.userId,
      ctx.organizationId,
      "partners.verify",
      overview.partnerId,
    );

    res.status(200).json({
      success: true,
      message: "Partner verification reviewed successfully",
      data: overview,
    });
  } catch (error) {
    handleKycError(error, res, next);
  }
};

export const resubmitPartnerVerificationController: RequestHandler = async (
  req,
  res,
  next,
) => {
  try {
    const ctx = requireOrganizationContext(req);
    const parsedParams = partnerIdParamSchema.safeParse(req.params);
    if (!parsedParams.success) {
      res.status(400).json({
        success: false,
        message: "Invalid partner ID",
        errors: parsedParams.error.flatten().fieldErrors,
      });
      return;
    }

    const parsedBody = submitPartnerVerificationSchema.safeParse(req.body ?? {});
    if (!parsedBody.success) {
      res.status(400).json({
        success: false,
        message: "Invalid verification resubmission payload",
        errors: parsedBody.error.flatten().fieldErrors,
      });
      return;
    }

    const overview = await resubmitPartnerVerification(
      ctx,
      parsedParams.data.partnerId,
      parsedBody.data,
    );
    res.status(200).json({
      success: true,
      message: "Partner verification resubmitted successfully",
      data: overview,
    });
  } catch (error) {
    handleKycError(error, res, next);
  }
};
