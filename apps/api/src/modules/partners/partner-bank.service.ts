import type { OrganizationContext } from "../../common/types/express.js";
import type { Prisma } from "../../generated/prisma/client.js";
import type {
  PartnerBankAccountType,
  PartnerVerificationState,
} from "../../generated/prisma/enums.js";
import {
  encryptBankAccountNumber,
  type BankEncryptionKeyConfig,
} from "../../infrastructure/crypto/bank-encryption.service.js";
import { prisma } from "../../infrastructure/database/prisma.js";
import {
  TenantResourceNotFoundError,
  createTenantScope,
} from "../../infrastructure/database/tenant-scope.js";
import type {
  CreatePartnerBankAccountInput,
  UpdatePartnerBankAccountInput,
  VerifyPartnerBankAccountInput,
} from "./partners.schemas.js";
import { PartnerConflictError } from "./partners.service.js";

export interface SafePartnerBankAccountResponse {
  id: string;
  accountHolderName: string;
  bankName: string;
  accountNumberLast4: string;
  ifscCode: string | null;
  branchName: string | null;
  accountType: PartnerBankAccountType;
  isPrimary: boolean;
  verificationStatus: PartnerVerificationState;
  verifiedAt: Date | null;
  rejectionReason: string | null;
  createdAt: Date;
  updatedAt: Date;
}

export interface PartnerBankDependencies {
  keyConfig?: BankEncryptionKeyConfig;
  hasActivePayoutDependencies?: (
    tx: Prisma.TransactionClient,
    bankAccountId: string,
  ) => Promise<boolean>;
}

const safeBankSelect = {
  id: true,
  accountHolderName: true,
  bankName: true,
  accountNumberLast4: true,
  ifscCode: true,
  branchName: true,
  accountType: true,
  isPrimary: true,
  verificationStatus: true,
  verifiedAt: true,
  rejectionReason: true,
  createdAt: true,
  updatedAt: true,
} satisfies Prisma.PartnerBankAccountSelect;

async function requireNonArchivedPartnerForBank(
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
      status: true,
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
      "Archived partners cannot modify bank accounts",
    );
  }

  return partner;
}

export async function listPartnerBankAccounts(
  ctx: OrganizationContext,
  partnerId: string,
): Promise<SafePartnerBankAccountResponse[]> {
  const tenant = createTenantScope(ctx);

  return prisma.$transaction(async (tx) => {
    await requireNonArchivedPartnerForBank(
      tx,
      tenant.organizationId,
      partnerId,
      true,
    );

    return tx.partnerBankAccount.findMany({
      where: tenant.where({ partnerId, deletedAt: null }),
      orderBy: [{ isPrimary: "desc" }, { createdAt: "asc" }, { id: "asc" }],
      select: safeBankSelect,
    });
  });
}

export async function getPartnerBankAccountById(
  ctx: OrganizationContext,
  partnerId: string,
  bankAccountId: string,
): Promise<SafePartnerBankAccountResponse> {
  const tenant = createTenantScope(ctx);

  return prisma.$transaction(async (tx) => {
    await requireNonArchivedPartnerForBank(
      tx,
      tenant.organizationId,
      partnerId,
      true,
    );

    const account = await tx.partnerBankAccount.findFirst({
      where: tenant.where({
        id: bankAccountId,
        partnerId,
        deletedAt: null,
      }),
      select: safeBankSelect,
    });

    if (!account) {
      throw new TenantResourceNotFoundError("Partner bank account not found");
    }

    return account;
  });
}

export async function createPartnerBankAccount(
  ctx: OrganizationContext,
  partnerId: string,
  input: CreatePartnerBankAccountInput,
  deps?: PartnerBankDependencies,
): Promise<SafePartnerBankAccountResponse> {
  const tenant = createTenantScope(ctx);

  // Encrypt outside or before DB write so missing key fails fast without partial writes
  const encryptedAccountNumber = encryptBankAccountNumber(
    input.accountNumber,
    { organizationId: tenant.organizationId, partnerId },
    deps?.keyConfig,
  );
  const last4 = input.accountNumber.slice(-4);
  const bankName =
    input.bankName ?? `Bank (${input.ifscCode.slice(0, 4)})`;

  return prisma.$transaction(async (tx) => {
    const partner = await requireNonArchivedPartnerForBank(
      tx,
      tenant.organizationId,
      partnerId,
      false,
    );

    let clearedPreviousPrimary = false;
    if (input.isPrimary) {
      await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${`partner_primary_bank:${partner.id}`}))`;

      const unsetResult = await tx.partnerBankAccount.updateMany({
        where: tenant.where({
          partnerId: partner.id,
          isPrimary: true,
          deletedAt: null,
        }),
        data: { isPrimary: false },
      });
      clearedPreviousPrimary = unsetResult.count > 0;
    }

    const account = await tx.partnerBankAccount.create({
      data: tenant.createData({
        partnerId: partner.id,
        accountHolderName: input.accountHolderName,
        bankName,
        accountNumberEncrypted: encryptedAccountNumber,
        accountNumberLast4: last4,
        ifscCode: input.ifscCode,
        branchName: input.branchName ?? null,
        accountType: input.accountType,
        isPrimary: input.isPrimary,
        verificationStatus: "PENDING" as const,
      }),
      select: safeBankSelect,
    });

    await tx.partnerActivity.create({
      data: tenant.createData({
        partnerId: partner.id,
        actorUserId: ctx.userId,
        activityType: "PARTNER_BANK_ACCOUNT_ADDED" as const,
        description: `Added bank account ending in ${last4} for ${partner.partnerCode}.`,
        metadata: {
          bankAccountId: account.id,
          accountType: account.accountType,
          isPrimary: account.isPrimary,
        },
      }),
    });

    if (account.isPrimary && clearedPreviousPrimary) {
      await tx.partnerActivity.create({
        data: tenant.createData({
          partnerId: partner.id,
          actorUserId: ctx.userId,
          activityType: "PARTNER_PRIMARY_BANK_ACCOUNT_CHANGED" as const,
          description: `Changed primary bank account for ${partner.partnerCode}.`,
          metadata: { bankAccountId: account.id },
        }),
      });
    }

    return account;
  });
}

export async function updatePartnerBankAccount(
  ctx: OrganizationContext,
  partnerId: string,
  bankAccountId: string,
  input: UpdatePartnerBankAccountInput,
  deps?: PartnerBankDependencies,
): Promise<SafePartnerBankAccountResponse> {
  const tenant = createTenantScope(ctx);

  const reEncryptedAccountNumber = input.accountNumber
    ? encryptBankAccountNumber(
        input.accountNumber,
        { organizationId: tenant.organizationId, partnerId },
        deps?.keyConfig,
      )
    : undefined;

  return prisma.$transaction(async (tx) => {
    const partner = await requireNonArchivedPartnerForBank(
      tx,
      tenant.organizationId,
      partnerId,
      false,
    );

    const existing = await tx.partnerBankAccount.findFirst({
      where: tenant.where({
        id: bankAccountId,
        partnerId: partner.id,
        deletedAt: null,
      }),
      select: safeBankSelect,
    });

    if (!existing) {
      throw new TenantResourceNotFoundError("Partner bank account not found");
    }

    const changedFields: string[] = [];
    const updateData: Prisma.PartnerBankAccountUpdateInput = {
      // Reset verification whenever bank details change
      verificationStatus: "PENDING",
      verifiedByUser: { disconnect: true },
      verifiedAt: null,
      rejectionReason: null,
    };

    if (input.accountHolderName !== undefined) {
      updateData.accountHolderName = input.accountHolderName;
      changedFields.push("accountHolderName");
    }
    if (input.bankName !== undefined) {
      updateData.bankName = input.bankName;
      changedFields.push("bankName");
    }
    if (reEncryptedAccountNumber && input.accountNumber) {
      updateData.accountNumberEncrypted = reEncryptedAccountNumber;
      updateData.accountNumberLast4 = input.accountNumber.slice(-4);
      changedFields.push("accountNumber");
    }
    if (input.ifscCode !== undefined) {
      updateData.ifscCode = input.ifscCode;
      changedFields.push("ifscCode");
    }
    if (input.branchName !== undefined) {
      updateData.branchName = input.branchName;
      changedFields.push("branchName");
    }
    if (input.accountType !== undefined) {
      updateData.accountType = input.accountType;
      changedFields.push("accountType");
    }

    const updated = await tx.partnerBankAccount.update({
      where: { id: existing.id },
      data: updateData,
      select: safeBankSelect,
    });

    await tx.partnerActivity.create({
      data: tenant.createData({
        partnerId: partner.id,
        actorUserId: ctx.userId,
        activityType: "PARTNER_BANK_ACCOUNT_UPDATED" as const,
        description: `Updated bank account ending in ${updated.accountNumberLast4} for ${partner.partnerCode}.`,
        metadata: {
          bankAccountId: updated.id,
          changedFields,
        },
      }),
    });

    return updated;
  });
}

export async function setPrimaryPartnerBankAccount(
  ctx: OrganizationContext,
  partnerId: string,
  bankAccountId: string,
): Promise<SafePartnerBankAccountResponse> {
  const tenant = createTenantScope(ctx);

  return prisma.$transaction(async (tx) => {
    const partner = await requireNonArchivedPartnerForBank(
      tx,
      tenant.organizationId,
      partnerId,
      false,
    );

    await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${`partner_primary_bank:${partner.id}`}))`;

    const existing = await tx.partnerBankAccount.findFirst({
      where: tenant.where({
        id: bankAccountId,
        partnerId: partner.id,
        deletedAt: null,
      }),
      select: safeBankSelect,
    });

    if (!existing) {
      throw new TenantResourceNotFoundError("Partner bank account not found");
    }

    if (existing.verificationStatus !== "VERIFIED") {
      throw new PartnerConflictError(
        "Bank account must be VERIFIED before setting as primary",
      );
    }

    await tx.partnerBankAccount.updateMany({
      where: tenant.where({
        partnerId: partner.id,
        isPrimary: true,
        deletedAt: null,
        id: { not: existing.id },
      }),
      data: { isPrimary: false },
    });

    const updated = await tx.partnerBankAccount.update({
      where: { id: existing.id },
      data: { isPrimary: true },
      select: safeBankSelect,
    });

    if (!existing.isPrimary) {
      await tx.partnerActivity.create({
        data: tenant.createData({
          partnerId: partner.id,
          actorUserId: ctx.userId,
          activityType: "PARTNER_PRIMARY_BANK_ACCOUNT_CHANGED" as const,
          description: `Set primary bank account ending in ${updated.accountNumberLast4} for ${partner.partnerCode}.`,
          metadata: { bankAccountId: updated.id },
        }),
      });
    }

    return updated;
  });
}

export async function verifyPartnerBankAccount(
  ctx: OrganizationContext,
  partnerId: string,
  bankAccountId: string,
  input: VerifyPartnerBankAccountInput,
): Promise<SafePartnerBankAccountResponse> {
  const tenant = createTenantScope(ctx);

  return prisma.$transaction(async (tx) => {
    const partner = await requireNonArchivedPartnerForBank(
      tx,
      tenant.organizationId,
      partnerId,
      false,
    );

    await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${`partner_bank_verify:${bankAccountId}`}))`;

    const existing = await tx.partnerBankAccount.findFirst({
      where: tenant.where({
        id: bankAccountId,
        partnerId: partner.id,
        deletedAt: null,
      }),
      select: safeBankSelect,
    });

    if (!existing) {
      throw new TenantResourceNotFoundError("Partner bank account not found");
    }

    if (
      existing.verificationStatus !== "PENDING" &&
      existing.verificationStatus !== "IN_REVIEW"
    ) {
      throw new PartnerConflictError(
        `Cannot review bank account from ${existing.verificationStatus} state`,
      );
    }

    const now = new Date();
    const updated = await tx.partnerBankAccount.update({
      where: { id: existing.id },
      data: {
        verificationStatus: input.decision,
        verifiedBy: ctx.userId,
        verifiedAt: now,
        rejectionReason:
          input.decision === "REJECTED" ? (input.rejectionReason ?? null) : null,
      },
      select: safeBankSelect,
    });

    await tx.partnerActivity.create({
      data: tenant.createData({
        partnerId: partner.id,
        actorUserId: ctx.userId,
        activityType:
          input.decision === "VERIFIED"
            ? ("PARTNER_BANK_ACCOUNT_VERIFIED" as const)
            : ("PARTNER_BANK_ACCOUNT_REJECTED" as const),
        description: `${input.decision === "VERIFIED" ? "Verified" : "Rejected"} bank account ending in ${updated.accountNumberLast4} for ${partner.partnerCode} via internal review.`,
        metadata: {
          bankAccountId: updated.id,
          decision: input.decision,
          reviewMode: "INTERNAL_REVIEW",
        },
      }),
    });

    return updated;
  });
}

export async function deactivatePartnerBankAccount(
  ctx: OrganizationContext,
  partnerId: string,
  bankAccountId: string,
  deps?: PartnerBankDependencies,
): Promise<{ id: string; deletedAt: Date }> {
  const tenant = createTenantScope(ctx);

  return prisma.$transaction(async (tx) => {
    const partner = await requireNonArchivedPartnerForBank(
      tx,
      tenant.organizationId,
      partnerId,
      false,
    );

    const existing = await tx.partnerBankAccount.findFirst({
      where: tenant.where({
        id: bankAccountId,
        partnerId: partner.id,
        deletedAt: null,
      }),
      select: { id: true, accountNumberLast4: true },
    });

    if (!existing) {
      throw new TenantResourceNotFoundError("Partner bank account not found");
    }

    if (deps?.hasActivePayoutDependencies) {
      const hasDeps = await deps.hasActivePayoutDependencies(tx, existing.id);
      if (hasDeps) {
        throw new PartnerConflictError(
          "Cannot deactivate bank account with active payout dependencies",
        );
      }
    }

    const deactivatedAt = new Date();
    await tx.partnerBankAccount.update({
      where: { id: existing.id },
      data: {
        deletedAt: deactivatedAt,
        isPrimary: false,
      },
    });

    await tx.partnerActivity.create({
      data: tenant.createData({
        partnerId: partner.id,
        actorUserId: ctx.userId,
        activityType: "PARTNER_BANK_ACCOUNT_DEACTIVATED" as const,
        description: `Deactivated bank account ending in ${existing.accountNumberLast4} for ${partner.partnerCode}.`,
        metadata: { bankAccountId: existing.id },
      }),
    });

    return { id: existing.id, deletedAt: deactivatedAt };
  });
}
