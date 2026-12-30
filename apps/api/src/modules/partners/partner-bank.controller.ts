import type { Request, RequestHandler, Response } from "express";
import { BankEncryptionNotConfiguredError } from "../../infrastructure/crypto/bank-encryption.service.js";
import {
  TenantResourceNotFoundError,
  requireOrganizationContext,
} from "../../infrastructure/database/tenant-scope.js";
import {
  defaultSecurityAuditLogger,
  type SecurityAuditEventType,
} from "../auth/security-audit.service.js";
import {
  createPartnerBankAccountSchema,
  partnerBankAccountIdParamSchema,
  partnerIdParamSchema,
  updatePartnerBankAccountSchema,
  verifyPartnerBankAccountSchema,
} from "./partners.schemas.js";
import { PartnerConflictError } from "./partners.service.js";
import {
  createPartnerBankAccount,
  deactivatePartnerBankAccount,
  getPartnerBankAccountById,
  listPartnerBankAccounts,
  setPrimaryPartnerBankAccount,
  updatePartnerBankAccount,
  verifyPartnerBankAccount,
} from "./partner-bank.service.js";

function handleBankError(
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
  if (error instanceof BankEncryptionNotConfiguredError) {
    res.status(503).json({ success: false, message: error.message });
    return;
  }
  next(error);
}

function recordBankSecurityAudit(
  req: Request,
  eventType: SecurityAuditEventType,
  userId: string,
  organizationId: string,
  action: string,
  bankAccountId: string,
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
    resource: bankAccountId,
    requestId,
    ipAddress: req.ip ? req.ip.slice(0, 45) : null,
    userAgent: userAgent ? userAgent.slice(0, 512) : null,
    outcome: "success",
  });
}

export const listPartnerBankAccountsController: RequestHandler = async (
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

    const items = await listPartnerBankAccounts(ctx, parsedParams.data.partnerId);
    res.status(200).json({
      success: true,
      message: "Partner bank accounts retrieved successfully",
      data: { items },
    });
  } catch (error) {
    handleBankError(error, res, next);
  }
};

export const createPartnerBankAccountController: RequestHandler = async (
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

    const parsedBody = createPartnerBankAccountSchema.safeParse(req.body);
    if (!parsedBody.success) {
      res.status(400).json({
        success: false,
        message: "Invalid bank account payload",
        errors: parsedBody.error.flatten().fieldErrors,
      });
      return;
    }

    const account = await createPartnerBankAccount(
      ctx,
      parsedParams.data.partnerId,
      parsedBody.data,
    );
    res.status(201).json({
      success: true,
      message: "Partner bank account added successfully",
      data: account,
    });
  } catch (error) {
    handleBankError(error, res, next);
  }
};

export const getPartnerBankAccountController: RequestHandler = async (
  req,
  res,
  next,
) => {
  try {
    const ctx = requireOrganizationContext(req);
    const parsedParams = partnerBankAccountIdParamSchema.safeParse(req.params);
    if (!parsedParams.success) {
      res.status(400).json({
        success: false,
        message: "Invalid partner or bank account ID",
        errors: parsedParams.error.flatten().fieldErrors,
      });
      return;
    }

    const account = await getPartnerBankAccountById(
      ctx,
      parsedParams.data.partnerId,
      parsedParams.data.bankAccountId,
    );
    res.status(200).json({
      success: true,
      message: "Partner bank account retrieved successfully",
      data: account,
    });
  } catch (error) {
    handleBankError(error, res, next);
  }
};

export const updatePartnerBankAccountController: RequestHandler = async (
  req,
  res,
  next,
) => {
  try {
    const ctx = requireOrganizationContext(req);
    const parsedParams = partnerBankAccountIdParamSchema.safeParse(req.params);
    if (!parsedParams.success) {
      res.status(400).json({
        success: false,
        message: "Invalid partner or bank account ID",
        errors: parsedParams.error.flatten().fieldErrors,
      });
      return;
    }

    const parsedBody = updatePartnerBankAccountSchema.safeParse(req.body);
    if (!parsedBody.success) {
      res.status(400).json({
        success: false,
        message: "Invalid bank account update payload",
        errors: parsedBody.error.flatten().fieldErrors,
      });
      return;
    }

    const account = await updatePartnerBankAccount(
      ctx,
      parsedParams.data.partnerId,
      parsedParams.data.bankAccountId,
      parsedBody.data,
    );
    res.status(200).json({
      success: true,
      message: "Partner bank account updated successfully",
      data: account,
    });
  } catch (error) {
    handleBankError(error, res, next);
  }
};

export const setPrimaryPartnerBankAccountController: RequestHandler = async (
  req,
  res,
  next,
) => {
  try {
    const ctx = requireOrganizationContext(req);
    const parsedParams = partnerBankAccountIdParamSchema.safeParse(req.params);
    if (!parsedParams.success) {
      res.status(400).json({
        success: false,
        message: "Invalid partner or bank account ID",
        errors: parsedParams.error.flatten().fieldErrors,
      });
      return;
    }

    const account = await setPrimaryPartnerBankAccount(
      ctx,
      parsedParams.data.partnerId,
      parsedParams.data.bankAccountId,
    );
    res.status(200).json({
      success: true,
      message: "Primary partner bank account updated successfully",
      data: account,
    });
  } catch (error) {
    handleBankError(error, res, next);
  }
};

export const verifyPartnerBankAccountController: RequestHandler = async (
  req,
  res,
  next,
) => {
  try {
    const ctx = requireOrganizationContext(req);
    const parsedParams = partnerBankAccountIdParamSchema.safeParse(req.params);
    if (!parsedParams.success) {
      res.status(400).json({
        success: false,
        message: "Invalid partner or bank account ID",
        errors: parsedParams.error.flatten().fieldErrors,
      });
      return;
    }

    const parsedBody = verifyPartnerBankAccountSchema.safeParse(req.body);
    if (!parsedBody.success) {
      res.status(400).json({
        success: false,
        message: "Invalid bank account verification payload",
        errors: parsedBody.error.flatten().fieldErrors,
      });
      return;
    }

    const account = await verifyPartnerBankAccount(
      ctx,
      parsedParams.data.partnerId,
      parsedParams.data.bankAccountId,
      parsedBody.data,
    );

    recordBankSecurityAudit(
      req,
      account.verificationStatus === "VERIFIED"
        ? "PARTNER_BANK_ACCOUNT_VERIFIED"
        : "PARTNER_BANK_ACCOUNT_REJECTED",
      ctx.userId,
      ctx.organizationId,
      "partners.verify",
      account.id,
    );

    res.status(200).json({
      success: true,
      message: "Partner bank account verification recorded successfully",
      data: account,
    });
  } catch (error) {
    handleBankError(error, res, next);
  }
};

export const deactivatePartnerBankAccountController: RequestHandler = async (
  req,
  res,
  next,
) => {
  try {
    const ctx = requireOrganizationContext(req);
    const parsedParams = partnerBankAccountIdParamSchema.safeParse(req.params);
    if (!parsedParams.success) {
      res.status(400).json({
        success: false,
        message: "Invalid partner or bank account ID",
        errors: parsedParams.error.flatten().fieldErrors,
      });
      return;
    }

    const result = await deactivatePartnerBankAccount(
      ctx,
      parsedParams.data.partnerId,
      parsedParams.data.bankAccountId,
    );

    recordBankSecurityAudit(
      req,
      "PARTNER_BANK_ACCOUNT_DEACTIVATED",
      ctx.userId,
      ctx.organizationId,
      "partners.update",
      result.id,
    );

    res.status(200).json({
      success: true,
      message: "Partner bank account deactivated successfully",
      data: result,
    });
  } catch (error) {
    handleBankError(error, res, next);
  }
};
