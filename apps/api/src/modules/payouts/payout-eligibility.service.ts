import type { OrganizationContext } from "../../common/types/express.js";
import { Prisma } from "../../generated/prisma/client.js";
import { prisma } from "../../infrastructure/database/prisma.js";
import {
  TenantResourceNotFoundError,
  createTenantScope,
} from "../../infrastructure/database/tenant-scope.js";
import { isPartnerEligibleForPayouts } from "../partners/partner.validation.js";
import { SUPPORTED_PAYOUT_CURRENCIES } from "./payout-batches.schemas.js";
import type {
  EligibilitySelectionInput,
  ListEligibleCommissionsQuery,
} from "./payout-eligibility.schemas.js";

const Decimal = Prisma.Decimal;
const ZERO = new Decimal(0);

export class PayoutBatchError extends Error {
  public readonly statusCode: number;
  public readonly code: string;

  constructor(code: string, message: string, statusCode = 422) {
    super(message);
    this.name = "PayoutBatchError";
    this.code = code;
    this.statusCode = statusCode;
  }
}

export interface EligibleCommissionForPayout {
  id: string;
  commissionReference: string;
  partnerId: string;
  currency: string;
  commissionAmount: Prisma.Decimal;
  adjustmentAmount: Prisma.Decimal;
  payableAmount: Prisma.Decimal;
}

function formatPartnerName(partner: {
  partnerType: string;
  firstName: string | null;
  lastName: string | null;
  businessName: string | null;
}): string {
  if (partner.partnerType === "BUSINESS" && partner.businessName) {
    return partner.businessName;
  }
  const full = [partner.firstName, partner.lastName]
    .filter((v): v is string => Boolean(v && v.trim()))
    .join(" ");
  return full || partner.businessName || "Unknown Partner";
}

function computeAdjustmentsAndPayable(
  commissionAmount: Prisma.Decimal,
  paidAmount: Prisma.Decimal,
  adjustments: Array<{
    adjustmentType: string;
    amount: Prisma.Decimal;
  }>,
) {
  let adjustmentAmount = ZERO;
  for (const adj of adjustments) {
    if (adj.adjustmentType === "ADDITION") {
      adjustmentAmount = adjustmentAmount.add(adj.amount);
    } else {
      adjustmentAmount = adjustmentAmount.sub(adj.amount);
    }
  }
  const payableAmount = commissionAmount
    .add(adjustmentAmount)
    .sub(paidAmount);
  return { adjustmentAmount, payableAmount };
}

function evaluateCommissionRecord(comm: {
  commissionReference: string;
  status: string;
  currency: string;
  commissionAmount: Prisma.Decimal;
  paidAmount: Prisma.Decimal;
  partner: {
    status: "DRAFT" | "PENDING" | "ACTIVE" | "INACTIVE" | "SUSPENDED" | "ARCHIVED";
    verificationStatus:
      | "PENDING"
      | "IN_REVIEW"
      | "VERIFIED"
      | "REJECTED"
      | "RESUBMISSION_REQUIRED";
    deletedAt: Date | null;
  };
  adjustments: Array<{ adjustmentType: string; amount: Prisma.Decimal }>;
  payoutItems: Array<{ id: string; payableAmount: Prisma.Decimal }>;
}) {
  const reasons: string[] = [];

  if (comm.status !== "APPROVED") {
    reasons.push(
      `Commission status is ${comm.status}; only APPROVED commissions are eligible`,
    );
  }

  if (
    !isPartnerEligibleForPayouts(
      comm.partner.status,
      comm.partner.verificationStatus,
      comm.partner.deletedAt,
    )
  ) {
    reasons.push("Partner is not active and verified for payouts");
  }

  if (
    !(SUPPORTED_PAYOUT_CURRENCIES as readonly string[]).includes(comm.currency)
  ) {
    reasons.push(`Unsupported currency ${comm.currency}`);
  }

  if (comm.payoutItems.length > 0) {
    reasons.push("Commission already allocated to an active payout");
  }

  const { adjustmentAmount, payableAmount } = computeAdjustmentsAndPayable(
    comm.commissionAmount,
    comm.paidAmount,
    comm.adjustments,
  );

  if (payableAmount.lte(ZERO)) {
    reasons.push("Remaining payable amount must be greater than zero");
  }

  let allocatedAmount = ZERO;
  for (const item of comm.payoutItems) {
    allocatedAmount = allocatedAmount.add(item.payableAmount);
  }

  return {
    eligible: reasons.length === 0,
    reasons,
    adjustmentAmount,
    allocatedAmount,
    remainingPayableAmount: payableAmount,
  };
}

/**
 * Shared, transaction-safe commission eligibility validator for Payout Batch Creation (Phase 8.3).
 */
export async function validateAndLockEligibleCommissions(
  tx: Prisma.TransactionClient,
  organizationId: string,
  expectedCurrency: string,
  commissionIds: string[],
): Promise<EligibleCommissionForPayout[]> {
  if (commissionIds.length === 0) {
    throw new PayoutBatchError(
      "EMPTY_COMMISSION_SELECTION",
      "At least one commissionId must be provided",
      400,
    );
  }

  await tx.$executeRaw`
    SELECT id FROM "partner_commissions"
    WHERE "organizationId" = ${organizationId}
      AND "id"::text = ANY(${commissionIds})
    FOR UPDATE
  `;

  const commissions = await tx.partnerCommission.findMany({
    where: {
      organizationId,
      id: { in: commissionIds },
    },
    select: {
      id: true,
      commissionReference: true,
      partnerId: true,
      currency: true,
      status: true,
      commissionAmount: true,
      paidAmount: true,
      partner: {
        select: {
          id: true,
          status: true,
          verificationStatus: true,
          deletedAt: true,
        },
      },
      adjustments: {
        where: { status: "APPROVED" },
        select: {
          adjustmentType: true,
          amount: true,
        },
      },
      payoutItems: {
        where: { isActive: true },
        select: { id: true, payableAmount: true },
      },
    },
  });

  if (commissions.length !== commissionIds.length) {
    throw new PayoutBatchError(
      "COMMISSION_NOT_FOUND",
      "One or more selected commissions were not found in this organization",
      404,
    );
  }

  const results: EligibleCommissionForPayout[] = [];

  for (const comm of commissions) {
    if (comm.status !== "APPROVED") {
      throw new PayoutBatchError(
        "INELIGIBLE_COMMISSION_STATUS",
        `Commission ${comm.commissionReference} has status ${comm.status}; only APPROVED commissions can be batched`,
        409,
      );
    }

    if (comm.currency !== expectedCurrency) {
      throw new PayoutBatchError(
        "CURRENCY_MISMATCH",
        `Commission ${comm.commissionReference} currency ${comm.currency} does not match batch currency ${expectedCurrency}`,
        422,
      );
    }

    if (
      !isPartnerEligibleForPayouts(
        comm.partner.status,
        comm.partner.verificationStatus,
        comm.partner.deletedAt,
      )
    ) {
      throw new PayoutBatchError(
        "INELIGIBLE_PARTNER",
        `Partner for commission ${comm.commissionReference} is not active and verified`,
        422,
      );
    }

    if (comm.payoutItems.length > 0) {
      throw new PayoutBatchError(
        "COMMISSION_ALREADY_ALLOCATED",
        `Commission ${comm.commissionReference} is already allocated to an active payout`,
        409,
      );
    }

    const { adjustmentAmount, payableAmount } = computeAdjustmentsAndPayable(
      comm.commissionAmount,
      comm.paidAmount,
      comm.adjustments,
    );

    if (payableAmount.lte(ZERO)) {
      throw new PayoutBatchError(
        "NON_POSITIVE_PAYABLE_AMOUNT",
        `Commission ${comm.commissionReference} has non-positive payable amount (${payableAmount.toFixed(4)})`,
        422,
      );
    }

    results.push({
      id: comm.id,
      commissionReference: comm.commissionReference,
      partnerId: comm.partnerId,
      currency: comm.currency,
      commissionAmount: comm.commissionAmount,
      adjustmentAmount,
      payableAmount,
    });
  }

  return results;
}

export async function listEligibleCommissions(
  ctx: OrganizationContext,
  query: ListEligibleCommissionsQuery,
) {
  const scope = createTenantScope(ctx);
  const where: Prisma.PartnerCommissionWhereInput = {
    organizationId: scope.organizationId,
    status: "APPROVED",
    payoutItems: { none: { isActive: true } },
    partner: {
      is: {
        organizationId: scope.organizationId,
        status: "ACTIVE",
        verificationStatus: "VERIFIED",
        deletedAt: null,
      },
    },
  };

  if (query.partnerId) {
    where.partnerId = query.partnerId;
  }
  if (query.commissionPlanId) {
    where.commissionPlanId = query.commissionPlanId;
  }
  if (query.currency) {
    where.currency = query.currency;
  }
  if (query.dateFrom || query.dateTo) {
    where.earnedAt = {
      ...(query.dateFrom ? { gte: new Date(query.dateFrom) } : {}),
      ...(query.dateTo ? { lte: new Date(query.dateTo) } : {}),
    };
  }
  if (query.minAmount || query.maxAmount) {
    where.commissionAmount = {
      ...(query.minAmount ? { gte: query.minAmount } : {}),
      ...(query.maxAmount ? { lte: query.maxAmount } : {}),
    };
  }
  if (query.search && query.search.length > 0) {
    where.OR = [
      { commissionReference: { contains: query.search, mode: "insensitive" } },
      { sourceReferenceId: { contains: query.search, mode: "insensitive" } },
      { sourceReferenceCode: { contains: query.search, mode: "insensitive" } },
      {
        partner: {
          is: {
            organizationId: scope.organizationId,
            OR: [
              { partnerCode: { contains: query.search, mode: "insensitive" } },
              { businessName: { contains: query.search, mode: "insensitive" } },
              { firstName: { contains: query.search, mode: "insensitive" } },
              { lastName: { contains: query.search, mode: "insensitive" } },
            ],
          },
        },
      },
    ];
  }

  const skip = (query.page - 1) * query.limit;
  const orderBy: Prisma.PartnerCommissionOrderByWithRelationInput[] = [
    { [query.sortBy]: query.sortOrder },
    { id: query.sortOrder },
  ];

  const [rows, total] = await Promise.all([
    prisma.partnerCommission.findMany({
      where,
      skip,
      take: query.limit,
      orderBy,
      select: {
        id: true,
        commissionReference: true,
        sourceType: true,
        sourceReferenceId: true,
        sourceReferenceCode: true,
        commissionAmount: true,
        paidAmount: true,
        currency: true,
        approvedAt: true,
        earnedAt: true,
        partner: {
          select: {
            id: true,
            partnerCode: true,
            partnerType: true,
            firstName: true,
            lastName: true,
            businessName: true,
          },
        },
        commissionPlan: {
          select: { id: true, planCode: true, name: true },
        },
        adjustments: {
          where: { status: "APPROVED" },
          select: { adjustmentType: true, amount: true },
        },
      },
    }),
    prisma.partnerCommission.count({ where }),
  ]);

  const totalPages = total === 0 ? 0 : Math.ceil(total / query.limit);

  return {
    items: rows.map((row) => {
      const { adjustmentAmount, payableAmount } = computeAdjustmentsAndPayable(
        row.commissionAmount,
        row.paidAmount,
        row.adjustments,
      );
      return {
        commissionId: row.id,
        commissionReference: row.commissionReference,
        partnerId: row.partner.id,
        partnerCode: row.partner.partnerCode,
        partnerName: formatPartnerName(row.partner),
        commissionPlan: row.commissionPlan,
        originalCommissionAmount: row.commissionAmount.toFixed(4),
        approvedAdjustmentAmount: adjustmentAmount.toFixed(4),
        previouslyAllocatedAmount: row.paidAmount.toFixed(4),
        remainingPayableAmount: payableAmount.toFixed(4),
        currency: row.currency,
        approvedAt: row.approvedAt,
        earnedAt: row.earnedAt,
        sourceType: row.sourceType,
        sourceReferenceId: row.sourceReferenceId,
        sourceReferenceCode: row.sourceReferenceCode,
        eligible: payableAmount.gt(ZERO),
      };
    }),
    pagination: {
      page: query.page,
      limit: query.limit,
      total,
      totalPages,
      hasNextPage: query.page < totalPages,
      hasPreviousPage: query.page > 1 && totalPages > 0,
    },
  };
}

export async function getEligibleCommissionDetails(
  ctx: OrganizationContext,
  commissionId: string,
) {
  const scope = createTenantScope(ctx);

  const comm = await prisma.partnerCommission.findUnique({
    where: {
      id_organizationId: {
        id: commissionId,
        organizationId: scope.organizationId,
      },
    },
    select: {
      id: true,
      commissionReference: true,
      sourceType: true,
      sourceReferenceId: true,
      sourceReferenceCode: true,
      baseAmount: true,
      commissionAmount: true,
      paidAmount: true,
      currency: true,
      status: true,
      calculationSnapshot: true,
      approvedAt: true,
      earnedAt: true,
      partner: {
        select: {
          id: true,
          partnerCode: true,
          partnerType: true,
          firstName: true,
          lastName: true,
          businessName: true,
          status: true,
          verificationStatus: true,
          deletedAt: true,
          bankAccounts: {
            where: { deletedAt: null },
            select: {
              id: true,
              isPrimary: true,
              verificationStatus: true,
            },
          },
        },
      },
      commissionPlan: {
        select: { id: true, planCode: true, name: true },
      },
      adjustments: {
        where: { status: "APPROVED" },
        select: {
          id: true,
          adjustmentReference: true,
          adjustmentType: true,
          amount: true,
          reason: true,
        },
      },
      payoutItems: {
        orderBy: [{ createdAt: "desc" }],
        select: {
          id: true,
          payableAmount: true,
          isActive: true,
          createdAt: true,
          payout: {
            select: {
              id: true,
              payoutReference: true,
              status: true,
            },
          },
        },
      },
    },
  });

  if (!comm) {
    throw new TenantResourceNotFoundError("Partner commission not found");
  }

  const evaluation = evaluateCommissionRecord({
    commissionReference: comm.commissionReference,
    status: comm.status,
    currency: comm.currency,
    commissionAmount: comm.commissionAmount,
    paidAmount: comm.paidAmount,
    partner: comm.partner,
    adjustments: comm.adjustments,
    payoutItems: comm.payoutItems.filter((i) => i.isActive),
  });

  const hasActiveBankAccount = comm.partner.bankAccounts.length > 0;
  const hasVerifiedBankAccount = comm.partner.bankAccounts.some(
    (b) => b.verificationStatus === "VERIFIED",
  );

  return {
    commission: {
      id: comm.id,
      commissionReference: comm.commissionReference,
      status: comm.status,
      currency: comm.currency,
      baseAmount: comm.baseAmount.toFixed(4),
      commissionAmount: comm.commissionAmount.toFixed(4),
      paidAmount: comm.paidAmount.toFixed(4),
      approvedAt: comm.approvedAt,
      earnedAt: comm.earnedAt,
      calculationSnapshot: comm.calculationSnapshot,
    },
    partner: {
      id: comm.partner.id,
      partnerCode: comm.partner.partnerCode,
      partnerType: comm.partner.partnerType,
      name: formatPartnerName(comm.partner),
      status: comm.partner.status,
      verificationStatus: comm.partner.verificationStatus,
      hasActiveBankAccount,
      hasVerifiedBankAccount,
    },
    commissionPlan: comm.commissionPlan,
    approvedAdjustments: comm.adjustments.map((a) => ({
      id: a.id,
      adjustmentReference: a.adjustmentReference,
      adjustmentType: a.adjustmentType,
      amount: a.amount.toFixed(4),
      reason: a.reason,
    })),
    payoutAllocations: comm.payoutItems.map((i) => ({
      id: i.id,
      payableAmount: i.payableAmount.toFixed(4),
      isActive: i.isActive,
      payout: i.payout,
      createdAt: i.createdAt,
    })),
    remainingPayableAmount: evaluation.remainingPayableAmount.toFixed(4),
    eligibility: {
      eligible: evaluation.eligible,
      reasons: evaluation.reasons,
      warnings: hasVerifiedBankAccount
        ? []
        : ["Partner does not have a verified bank account on file"],
    },
  };
}

export async function validateCommissionSelection(
  ctx: OrganizationContext,
  input: EligibilitySelectionInput,
) {
  const scope = createTenantScope(ctx);
  const rows = await prisma.partnerCommission.findMany({
    where: {
      organizationId: scope.organizationId,
      id: { in: input.commissionIds },
    },
    select: {
      id: true,
      commissionReference: true,
      status: true,
      currency: true,
      commissionAmount: true,
      paidAmount: true,
      partner: {
        select: {
          status: true,
          verificationStatus: true,
          deletedAt: true,
        },
      },
      adjustments: {
        where: { status: "APPROVED" },
        select: { adjustmentType: true, amount: true },
      },
      payoutItems: {
        where: { isActive: true },
        select: { id: true, payableAmount: true },
      },
    },
  });

  const byId = new Map(rows.map((r) => [r.id, r]));
  const currenciesDetected = new Set<string>();
  let referenceCurrency: string | null = null;
  let eligibleCount = 0;
  let ineligibleCount = 0;

  const items = input.commissionIds.map((commissionId) => {
    const comm = byId.get(commissionId);
    if (!comm) {
      ineligibleCount += 1;
      return {
        commissionId,
        eligible: false,
        reason: "Commission not found",
      };
    }

    currenciesDetected.add(comm.currency);
    if (referenceCurrency === null) {
      referenceCurrency = comm.currency;
    }

    const evaluation = evaluateCommissionRecord(comm);
    if (!evaluation.eligible) {
      ineligibleCount += 1;
      return {
        commissionId,
        eligible: false,
        reason: evaluation.reasons[0]!,
      };
    }

    if (comm.currency !== referenceCurrency) {
      ineligibleCount += 1;
      return {
        commissionId,
        eligible: false,
        reason: `Currency ${comm.currency} does not match ${referenceCurrency} for single-currency batching`,
      };
    }

    eligibleCount += 1;
    return {
      commissionId,
      eligible: true,
      reason: null,
    };
  });

  return {
    valid: ineligibleCount === 0 && currenciesDetected.size <= 1,
    currency: currenciesDetected.size === 1 ? referenceCurrency : null,
    currenciesDetected: Array.from(currenciesDetected).sort(),
    eligibleCount,
    ineligibleCount,
    items,
  };
}

export async function previewCommissionSelection(
  ctx: OrganizationContext,
  input: EligibilitySelectionInput,
) {
  const scope = createTenantScope(ctx);
  const rows = await prisma.partnerCommission.findMany({
    where: {
      organizationId: scope.organizationId,
      id: { in: input.commissionIds },
    },
    select: {
      id: true,
      commissionReference: true,
      partnerId: true,
      status: true,
      currency: true,
      commissionAmount: true,
      paidAmount: true,
      partner: {
        select: {
          id: true,
          partnerCode: true,
          partnerType: true,
          firstName: true,
          lastName: true,
          businessName: true,
          status: true,
          verificationStatus: true,
          deletedAt: true,
          bankAccounts: {
            where: { deletedAt: null },
            select: { verificationStatus: true },
          },
        },
      },
      adjustments: {
        where: { status: "APPROVED" },
        select: { adjustmentType: true, amount: true },
      },
      payoutItems: {
        where: { isActive: true },
        select: { id: true, payableAmount: true },
      },
    },
  });

  const byId = new Map(rows.map((r) => [r.id, r]));
  let eligibleCount = 0;
  let ineligibleCount = 0;
  const ineligibleItems: Array<{ commissionId: string; reason: string }> = [];
  const warnings = new Set<string>();

  const currencyTotals = new Map<
    string,
    { gross: Prisma.Decimal; adjustments: Prisma.Decimal; net: Prisma.Decimal }
  >();
  const partnerSummaries = new Map<
    string,
    {
      partnerId: string;
      partnerCode: string;
      partnerName: string;
      currency: string;
      commissionCount: number;
      grossTotal: Prisma.Decimal;
      adjustmentTotal: Prisma.Decimal;
      netPayableTotal: Prisma.Decimal;
    }
  >();
  const uniquePartners = new Set<string>();

  for (const commissionId of input.commissionIds) {
    const comm = byId.get(commissionId);
    if (!comm) {
      ineligibleCount += 1;
      ineligibleItems.push({ commissionId, reason: "Commission not found" });
      continue;
    }

    const evaluation = evaluateCommissionRecord(comm);
    if (!evaluation.eligible) {
      ineligibleCount += 1;
      ineligibleItems.push({
        commissionId,
        reason: evaluation.reasons[0]!,
      });
      continue;
    }

    eligibleCount += 1;
    uniquePartners.add(comm.partnerId);

    const hasVerifiedBank = comm.partner.bankAccounts.some(
      (b) => b.verificationStatus === "VERIFIED",
    );
    if (!hasVerifiedBank) {
      warnings.add(
        `Partner ${comm.partner.partnerCode} does not have a verified bank account`,
      );
    }

    const cBucket = currencyTotals.get(comm.currency) ?? {
      gross: ZERO,
      adjustments: ZERO,
      net: ZERO,
    };
    cBucket.gross = cBucket.gross.add(comm.commissionAmount);
    cBucket.adjustments = cBucket.adjustments.add(evaluation.adjustmentAmount);
    cBucket.net = cBucket.net.add(evaluation.remainingPayableAmount);
    currencyTotals.set(comm.currency, cBucket);

    const pKey = `${comm.partnerId}:${comm.currency}`;
    const pBucket = partnerSummaries.get(pKey) ?? {
      partnerId: comm.partnerId,
      partnerCode: comm.partner.partnerCode,
      partnerName: formatPartnerName(comm.partner),
      currency: comm.currency,
      commissionCount: 0,
      grossTotal: ZERO,
      adjustmentTotal: ZERO,
      netPayableTotal: ZERO,
    };
    pBucket.commissionCount += 1;
    pBucket.grossTotal = pBucket.grossTotal.add(comm.commissionAmount);
    pBucket.adjustmentTotal = pBucket.adjustmentTotal.add(
      evaluation.adjustmentAmount,
    );
    pBucket.netPayableTotal = pBucket.netPayableTotal.add(
      evaluation.remainingPayableAmount,
    );
    partnerSummaries.set(pKey, pBucket);
  }

  const currencies = Array.from(currencyTotals.keys()).sort();
  const singleCurrencyBatchCompatible = currencies.length <= 1;
  if (currencies.length > 1) {
    warnings.add(
      "Multiple currencies selected; cannot be combined into a single-currency payout batch",
    );
  }

  const singleBucket =
    currencies.length === 1 ? currencyTotals.get(currencies[0]!)! : null;

  return {
    selectedCount: input.commissionIds.length,
    eligibleCount,
    ineligibleCount,
    uniquePartnersCount: uniquePartners.size,
    singleCurrencyBatchCompatible,
    currency: currencies.length === 1 ? currencies[0]! : null,
    grossCommissionTotal: singleBucket ? singleBucket.gross.toFixed(4) : null,
    applicableApprovedAdjustments: singleBucket
      ? singleBucket.adjustments.toFixed(4)
      : null,
    netPayableTotal: singleBucket ? singleBucket.net.toFixed(4) : null,
    totalsByCurrency: currencies.map((cur) => {
      const b = currencyTotals.get(cur)!;
      return {
        currency: cur,
        grossCommissionTotal: b.gross.toFixed(4),
        applicableApprovedAdjustments: b.adjustments.toFixed(4),
        netPayableTotal: b.net.toFixed(4),
      };
    }),
    partnerSummaries: Array.from(partnerSummaries.values()).map((p) => ({
      partnerId: p.partnerId,
      partnerCode: p.partnerCode,
      partnerName: p.partnerName,
      currency: p.currency,
      commissionCount: p.commissionCount,
      grossTotal: p.grossTotal.toFixed(4),
      adjustmentTotal: p.adjustmentTotal.toFixed(4),
      netPayableTotal: p.netPayableTotal.toFixed(4),
    })),
    warnings: Array.from(warnings),
    ineligibleItems,
  };
}
