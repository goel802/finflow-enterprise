import type { OrganizationContext } from "../../common/types/express.js";
import { Prisma } from "../../generated/prisma/client.js";
import { prismaPermissionResolver } from "../../middleware/authorize.js";
import {
  fetchCommissionKpiRows,
  fetchInvoiceKpiRows,
  fetchPartnerKpiRows,
  fetchPaymentKpiRows,
  fetchPayoutKpiRows,
} from "./reports.repository.js";
import type { DashboardQuery } from "./reports.schemas.js";

const Decimal = Prisma.Decimal;
const ZERO = new Decimal(0);

function fmt(val: Prisma.Decimal | null | undefined): string {
  return (val ?? ZERO).toDecimalPlaces(4, Decimal.ROUND_HALF_UP).toFixed(4);
}

function addDec(
  current: Prisma.Decimal | undefined,
  delta: Prisma.Decimal | null | undefined,
): Prisma.Decimal {
  return (current ?? ZERO).add(delta ?? ZERO);
}

function resolvePeriod(query: DashboardQuery) {
  const now = new Date();
  const defaultTo = now.toISOString().slice(0, 10);
  const fromObj = new Date(now.getTime() - 365 * 24 * 60 * 60 * 1000);
  const defaultFrom = fromObj.toISOString().slice(0, 10);

  const from = query.from ?? defaultFrom;
  const to = query.to ?? defaultTo;

  return {
    from,
    to,
    timezone: query.timezone ?? "UTC",
    fromDate: new Date(`${from}T00:00:00.000Z`),
    toDate: new Date(`${to}T23:59:59.999Z`),
    now,
  };
}

export async function getDashboardSummary(
  ctx: OrganizationContext,
  query: DashboardQuery,
) {
  const period = resolvePeriod(query);
  const filters = {
    organizationId: ctx.organizationId,
    fromDate: period.fromDate,
    toDate: period.toDate,
    now: period.now,
    currency: query.currency,
  };

  // Defense-in-depth: resolve authoritative permissions for active membership
  // and only query & return sections the actor holds read permission for.
  const grantedPermissions =
    (await prismaPermissionResolver(
      ctx.userId,
      ctx.organizationId,
      ctx.membershipId,
    )) ?? new Set<string>();

  const canInvoices = grantedPermissions.has("invoices.read");
  const canPayments = grantedPermissions.has("payments.read");
  const canCommissions = grantedPermissions.has("commissions.read");
  const canPayouts = grantedPermissions.has("payouts.read");
  const canPartners = grantedPermissions.has("partners.read");

  const [invoiceRows, paymentRows, commissionRows, payoutRows, partnerRows] =
    await Promise.all([
      canInvoices ? fetchInvoiceKpiRows(filters) : Promise.resolve(null),
      canPayments ? fetchPaymentKpiRows(filters) : Promise.resolve(null),
      canCommissions ? fetchCommissionKpiRows(filters) : Promise.resolve(null),
      canPayouts ? fetchPayoutKpiRows(filters) : Promise.resolve(null),
      canPartners
        ? fetchPartnerKpiRows(ctx.organizationId)
        : Promise.resolve(null),
    ]);

  // Financial section (currency-grouped; never mixes currencies)
  const financialByCurrency = new Map<
    string,
    {
      invoiceValue: Prisma.Decimal;
      invoicePaid: Prisma.Decimal;
      outstandingInvoiceBalance: Prisma.Decimal;
      overdueInvoiceBalance: Prisma.Decimal;
      confirmedPaymentAmount: Prisma.Decimal;
      successfulRefundAmount: Prisma.Decimal;
      pendingPaymentAmount: Prisma.Decimal;
      failedPaymentAmount: Prisma.Decimal;
    }
  >();

  const ensureFin = (ccy: string) => {
    let entry = financialByCurrency.get(ccy);
    if (!entry) {
      entry = {
        invoiceValue: ZERO,
        invoicePaid: ZERO,
        outstandingInvoiceBalance: ZERO,
        overdueInvoiceBalance: ZERO,
        confirmedPaymentAmount: ZERO,
        successfulRefundAmount: ZERO,
        pendingPaymentAmount: ZERO,
        failedPaymentAmount: ZERO,
      };
      financialByCurrency.set(ccy, entry);
    }
    return entry;
  };

  let invoiceCounts: Record<string, number> | null = null;
  if (invoiceRows) {
    invoiceCounts = { total: 0, overdue: 0 };
    for (const sc of invoiceRows.statusCounts) {
      invoiceCounts[sc.status] = sc._count._all;
      invoiceCounts.total += sc._count._all;
    }
    for (const row of invoiceRows.billedByCurrency) {
      const e = ensureFin(row.currency);
      e.invoiceValue = addDec(e.invoiceValue, row._sum.totalAmount);
      e.invoicePaid = addDec(e.invoicePaid, row._sum.amountPaid);
      e.outstandingInvoiceBalance = addDec(
        e.outstandingInvoiceBalance,
        row._sum.balanceDue,
      );
    }
    for (const row of invoiceRows.overdueByCurrency) {
      const e = ensureFin(row.currency);
      e.overdueInvoiceBalance = addDec(
        e.overdueInvoiceBalance,
        row._sum.balanceDue,
      );
      invoiceCounts.overdue += row._count._all;
    }
  }

  let paymentCounts: Record<string, number> | null = null;
  if (paymentRows) {
    paymentCounts = { total: 0 };
    for (const sc of paymentRows.statusCounts) {
      paymentCounts[sc.status] = sc._count._all;
      paymentCounts.total += sc._count._all;
    }
    for (const row of paymentRows.confirmedByCurrency) {
      const e = ensureFin(row.currency);
      e.confirmedPaymentAmount = addDec(
        e.confirmedPaymentAmount,
        row._sum.amount,
      );
    }
    for (const row of paymentRows.pendingByCurrency) {
      const e = ensureFin(row.currency);
      e.pendingPaymentAmount = addDec(e.pendingPaymentAmount, row._sum.amount);
    }
    for (const row of paymentRows.failedByCurrency) {
      const e = ensureFin(row.currency);
      e.failedPaymentAmount = addDec(e.failedPaymentAmount, row._sum.amount);
    }
    for (const row of paymentRows.succeededRefundsByCurrency) {
      const e = ensureFin(row.currency);
      e.successfulRefundAmount = addDec(
        e.successfulRefundAmount,
        row._sum.amount,
      );
    }
  }

  const financialByCurrencyList = Array.from(financialByCurrency.entries())
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([currency, v]) => ({
      currency,
      ...(canInvoices && {
        totalInvoiceValue: fmt(v.invoiceValue),
        paidInvoiceAmount: fmt(v.invoicePaid),
        outstandingInvoiceBalance: fmt(v.outstandingInvoiceBalance),
        overdueInvoiceBalance: fmt(v.overdueInvoiceBalance),
      }),
      ...(canPayments && {
        confirmedPaymentAmount: fmt(v.confirmedPaymentAmount),
        successfulRefundAmount: fmt(v.successfulRefundAmount),
        confirmedCollections: fmt(
          v.confirmedPaymentAmount.sub(v.successfulRefundAmount),
        ),
        pendingPaymentAmount: fmt(v.pendingPaymentAmount),
        failedPaymentAmount: fmt(v.failedPaymentAmount),
      }),
    }));

  // Commissions section
  let commissionsSection: {
    count: number;
    byCurrency: Array<{
      currency: string;
      totalAmount: string;
      pendingAmount: string;
      approvedAmount: string;
      paidAmount: string;
      outstandingAmount: string;
    }>;
  } | null = null;

  if (commissionRows) {
    let totalCount = 0;
    const commMap = new Map<
      string,
      {
        total: Prisma.Decimal;
        pending: Prisma.Decimal;
        approved: Prisma.Decimal;
        paid: Prisma.Decimal;
      }
    >();
    const ensureComm = (ccy: string) => {
      let e = commMap.get(ccy);
      if (!e) {
        e = { total: ZERO, pending: ZERO, approved: ZERO, paid: ZERO };
        commMap.set(ccy, e);
      }
      return e;
    };

    for (const r of commissionRows.earnedByCurrency) {
      const e = ensureComm(r.currency);
      e.total = addDec(e.total, r._sum.commissionAmount);
      e.paid = addDec(e.paid, r._sum.paidAmount);
      totalCount += r._count._all;
    }
    for (const r of commissionRows.statusCurrencyAgg) {
      const e = ensureComm(r.currency);
      if (r.status === "PENDING_REVIEW" || r.status === "ON_HOLD") {
        e.pending = addDec(e.pending, r._sum.commissionAmount);
      }
      if (
        r.status === "APPROVED" ||
        r.status === "PARTIALLY_PAID" ||
        r.status === "PAID"
      ) {
        e.approved = addDec(e.approved, r._sum.commissionAmount);
      }
    }

    commissionsSection = {
      count: totalCount,
      byCurrency: Array.from(commMap.entries())
        .sort(([a], [b]) => a.localeCompare(b))
        .map(([currency, v]) => ({
          currency,
          totalAmount: fmt(v.total),
          pendingAmount: fmt(v.pending),
          approvedAmount: fmt(v.approved),
          paidAmount: fmt(v.paid),
          outstandingAmount: fmt(
            v.approved.sub(v.paid).gte(ZERO) ? v.approved.sub(v.paid) : ZERO,
          ),
        })),
    };
  }

  // Payouts section
  let payoutsSection: {
    totalCount: number;
    successfulCount: number;
    failedCount: number;
    successRate: string;
    byCurrency: Array<{
      currency: string;
      successfulAmount: string;
      pendingAmount: string;
      failedAmount: string;
      cancelledAmount: string;
    }>;
  } | null = null;

  if (payoutRows) {
    let successfulCount = 0;
    let failedCount = 0;
    const payMap = new Map<
      string,
      {
        successful: Prisma.Decimal;
        pending: Prisma.Decimal;
        failed: Prisma.Decimal;
        cancelled: Prisma.Decimal;
      }
    >();
    const ensurePay = (ccy: string) => {
      let e = payMap.get(ccy);
      if (!e) {
        e = {
          successful: ZERO,
          pending: ZERO,
          failed: ZERO,
          cancelled: ZERO,
        };
        payMap.set(ccy, e);
      }
      return e;
    };

    for (const r of payoutRows.completedByCurrency) {
      const e = ensurePay(r.currency);
      e.successful = addDec(e.successful, r._sum.netAmount);
      successfulCount += r._count._all;
    }
    for (const r of payoutRows.statusCurrencyAgg) {
      const e = ensurePay(r.currency);
      if (
        r.status === "PENDING_REVIEW" ||
        r.status === "APPROVED" ||
        r.status === "PROCESSING"
      ) {
        e.pending = addDec(e.pending, r._sum.netAmount);
      } else if (r.status === "FAILED") {
        e.failed = addDec(e.failed, r._sum.netAmount);
        failedCount += r._count._all;
      } else if (r.status === "CANCELLED") {
        e.cancelled = addDec(e.cancelled, r._sum.netAmount);
      }
    }

    const denom = successfulCount + failedCount;
    const successRate =
      denom > 0
        ? new Decimal(successfulCount)
            .div(new Decimal(denom))
            .toDecimalPlaces(4, Decimal.ROUND_HALF_UP)
            .toFixed(4)
        : "0.0000";

    payoutsSection = {
      totalCount: payoutRows.totalCount,
      successfulCount,
      failedCount,
      successRate,
      byCurrency: Array.from(payMap.entries())
        .sort(([a], [b]) => a.localeCompare(b))
        .map(([currency, v]) => ({
          currency,
          successfulAmount: fmt(v.successful),
          pendingAmount: fmt(v.pending),
          failedAmount: fmt(v.failed),
          cancelledAmount: fmt(v.cancelled),
        })),
    };
  }

  // Partners section
  let partnersSection: {
    total: number;
    active: number;
    inactive: number;
    pending: number;
    draft: number;
    suspended: number;
    archived: number;
    partnersWithCommissions: number;
  } | null = null;

  if (partnerRows) {
    const counts: Record<string, number> = {};
    let total = 0;
    for (const sc of partnerRows.statusCounts) {
      counts[sc.status] = sc._count._all;
      total += sc._count._all;
    }
    partnersSection = {
      total,
      active: counts.ACTIVE ?? 0,
      inactive: counts.INACTIVE ?? 0,
      pending: counts.PENDING ?? 0,
      draft: counts.DRAFT ?? 0,
      suspended: counts.SUSPENDED ?? 0,
      archived: counts.ARCHIVED ?? 0,
      partnersWithCommissions: partnerRows.partnersWithCommissionsCount,
    };
  }

  return {
    period: {
      from: period.from,
      to: period.to,
      timezone: period.timezone,
    },
    ...(canInvoices || canPayments
      ? {
          financial: {
            byCurrency: financialByCurrencyList,
            ...(invoiceCounts ? { invoiceCounts } : {}),
            ...(paymentCounts ? { paymentCounts } : {}),
          },
        }
      : {}),
    ...(commissionsSection ? { commissions: commissionsSection } : {}),
    ...(payoutsSection ? { payouts: payoutsSection } : {}),
    ...(partnersSection ? { partners: partnersSection } : {}),
  };
}
