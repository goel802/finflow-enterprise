import type { OrganizationContext } from "../../common/types/express.js";
import { Prisma } from "../../generated/prisma/client.js";
import { prisma } from "../../infrastructure/database/prisma.js";
import { getPartnerRankingsAnalytics } from "./partner-analytics.service.js";
import type {
  BaseChartQuery,
  PartnerChartQuery,
} from "./chart-reports.schemas.js";
import {
  bucketDate,
  computeDecimalComparison,
  resolveComparisonPeriod,
  resolveReportingDateRange,
} from "./reporting-filters.js";

const Decimal = Prisma.Decimal;
const ZERO = new Decimal(0);

function fmt(val: Prisma.Decimal | null | undefined): string {
  return (val ?? ZERO).toDecimalPlaces(4, Decimal.ROUND_HALF_UP).toFixed(4);
}

/**
 * GET /api/v1/reports/charts/financial-trends
 */
export async function getFinancialTrendsChart(
  ctx: OrganizationContext,
  query: BaseChartQuery,
) {
  const period = resolveReportingDateRange(query);

  const [invoices, payments, refunds] = await Promise.all([
    prisma.invoice.findMany({
      where: {
        organizationId: ctx.organizationId,
        deletedAt: null,
        status: { in: ["ISSUED", "PARTIALLY_PAID", "PAID"] },
        issueDate: { gte: period.fromDate, lte: period.toDate },
        ...(query.currency ? { currency: query.currency } : {}),
      },
      select: {
        currency: true,
        issueDate: true,
        totalAmount: true,
        balanceDue: true,
      },
    }),
    prisma.payment.findMany({
      where: {
        organizationId: ctx.organizationId,
        deletedAt: null,
        status: { in: ["SUCCEEDED", "PARTIALLY_REFUNDED", "REFUNDED"] },
        receivedAt: { gte: period.fromDate, lte: period.toDate },
        ...(query.currency ? { currency: query.currency } : {}),
      },
      select: {
        currency: true,
        receivedAt: true,
        amount: true,
      },
    }),
    prisma.paymentRefund.findMany({
      where: {
        organizationId: ctx.organizationId,
        status: "SUCCEEDED",
        completedAt: { gte: period.fromDate, lte: period.toDate },
        ...(query.currency ? { currency: query.currency } : {}),
        payment: { is: { deletedAt: null } },
      },
      select: {
        currency: true,
        completedAt: true,
        amount: true,
      },
    }),
  ]);

  const seriesMap = new Map<
    string,
    {
      period: string;
      currency: string;
      invoiceValue: Prisma.Decimal;
      outstandingBalance: Prisma.Decimal;
      confirmedCollections: Prisma.Decimal;
      successfulRefunds: Prisma.Decimal;
    }
  >();

  const ensure = (ccy: string, bucket: string) => {
    const key = `${ccy}:${bucket}`;
    let e = seriesMap.get(key);
    if (!e) {
      e = {
        period: bucket,
        currency: ccy,
        invoiceValue: ZERO,
        outstandingBalance: ZERO,
        confirmedCollections: ZERO,
        successfulRefunds: ZERO,
      };
      seriesMap.set(key, e);
    }
    return e;
  };

  for (const inv of invoices) {
    if (!inv.issueDate) continue;
    const e = ensure(inv.currency, bucketDate(inv.issueDate, query.groupBy));
    e.invoiceValue = e.invoiceValue.add(inv.totalAmount);
    e.outstandingBalance = e.outstandingBalance.add(inv.balanceDue);
  }
  for (const p of payments) {
    if (!p.receivedAt) continue;
    const e = ensure(p.currency, bucketDate(p.receivedAt, query.groupBy));
    e.confirmedCollections = e.confirmedCollections.add(p.amount);
  }
  for (const r of refunds) {
    if (!r.completedAt) continue;
    const e = ensure(r.currency, bucketDate(r.completedAt, query.groupBy));
    e.successfulRefunds = e.successfulRefunds.add(r.amount);
  }

  let comparison: Record<string, unknown> | null = null;
  if (query.compare) {
    const prev = resolveComparisonPeriod(period, query.compare, {
      startDate: query.comparisonStartDate,
      endDate: query.comparisonEndDate,
    });
    const [prevPay, prevRef] = await Promise.all([
      prisma.payment.groupBy({
        by: ["currency"],
        where: {
          organizationId: ctx.organizationId,
          deletedAt: null,
          status: { in: ["SUCCEEDED", "PARTIALLY_REFUNDED", "REFUNDED"] },
          receivedAt: { gte: prev.fromDate, lte: prev.toDate },
          ...(query.currency ? { currency: query.currency } : {}),
        },
        _sum: { amount: true },
      }),
      prisma.paymentRefund.groupBy({
        by: ["currency"],
        where: {
          organizationId: ctx.organizationId,
          status: "SUCCEEDED",
          completedAt: { gte: prev.fromDate, lte: prev.toDate },
          ...(query.currency ? { currency: query.currency } : {}),
          payment: { is: { deletedAt: null } },
        },
        _sum: { amount: true },
      }),
    ]);

    const currNet = new Map<string, Prisma.Decimal>();
    for (const s of seriesMap.values()) {
      currNet.set(
        s.currency,
        (currNet.get(s.currency) ?? ZERO)
          .add(s.confirmedCollections)
          .sub(s.successfulRefunds),
      );
    }
    const prevNet = new Map<string, Prisma.Decimal>();
    for (const p of prevPay) {
      prevNet.set(
        p.currency,
        (prevNet.get(p.currency) ?? ZERO).add(p._sum.amount ?? ZERO),
      );
    }
    for (const r of prevRef) {
      prevNet.set(
        r.currency,
        (prevNet.get(r.currency) ?? ZERO).sub(r._sum.amount ?? ZERO),
      );
    }
    const ccys = Array.from(
      new Set([...currNet.keys(), ...prevNet.keys()]),
    ).sort();
    comparison = {
      type: query.compare,
      metric: "netCollections",
      byCurrency: ccys.map((currency) => ({
        currency,
        ...computeDecimalComparison(
          { startDate: period.startDate, endDate: period.endDate },
          { startDate: prev.startDate, endDate: prev.endDate },
          currNet.get(currency) ?? ZERO,
          prevNet.get(currency) ?? ZERO,
        ),
      })),
    };
  }

  return {
    period: { startDate: period.startDate, endDate: period.endDate, timezone: period.timezone },
    groupBy: query.groupBy,
    currency: query.currency ?? null,
    series: Array.from(seriesMap.values())
      .sort((a, b) =>
        a.currency === b.currency
          ? a.period.localeCompare(b.period)
          : a.currency.localeCompare(b.currency),
      )
      .map((s) => ({
        period: s.period,
        currency: s.currency,
        invoiceValue: fmt(s.invoiceValue),
        confirmedCollections: fmt(s.confirmedCollections),
        successfulRefunds: fmt(s.successfulRefunds),
        netCollections: fmt(s.confirmedCollections.sub(s.successfulRefunds)),
        outstandingBalance: fmt(s.outstandingBalance),
      })),
    ...(comparison ? { comparison } : {}),
  };
}

/**
 * GET /api/v1/reports/charts/invoices
 */
export async function getInvoicesChart(
  ctx: OrganizationContext,
  query: BaseChartQuery,
) {
  const period = resolveReportingDateRange(query);
  const now = new Date();
  const baseWhere: Prisma.InvoiceWhereInput = {
    organizationId: ctx.organizationId,
    deletedAt: null,
    ...(query.currency ? { currency: query.currency } : {}),
  };

  const [statusDist, issuedRows] = await Promise.all([
    prisma.invoice.groupBy({
      by: ["currency", "status"],
      where: baseWhere,
      _count: { _all: true },
      _sum: { totalAmount: true, amountPaid: true, balanceDue: true },
    }),
    prisma.invoice.findMany({
      where: {
        ...baseWhere,
        status: { in: ["ISSUED", "PARTIALLY_PAID", "PAID"] },
        issueDate: { gte: period.fromDate, lte: period.toDate },
      },
      select: {
        currency: true,
        status: true,
        issueDate: true,
        dueDate: true,
        totalAmount: true,
        amountPaid: true,
        balanceDue: true,
      },
    }),
  ]);

  const trendMap = new Map<
    string,
    { period: string; currency: string; issuedValue: Prisma.Decimal; count: number }
  >();
  const paidVsOutstanding = new Map<
    string,
    { paid: Prisma.Decimal; outstanding: Prisma.Decimal; overdue: Prisma.Decimal; notOverdue: Prisma.Decimal }
  >();

  for (const inv of issuedRows) {
    if (inv.issueDate) {
      const bucket = bucketDate(inv.issueDate, query.groupBy);
      const key = `${inv.currency}:${bucket}`;
      let t = trendMap.get(key);
      if (!t) {
        t = { period: bucket, currency: inv.currency, issuedValue: ZERO, count: 0 };
        trendMap.set(key, t);
      }
      t.issuedValue = t.issuedValue.add(inv.totalAmount);
      t.count += 1;
    }

    let p = paidVsOutstanding.get(inv.currency);
    if (!p) {
      p = { paid: ZERO, outstanding: ZERO, overdue: ZERO, notOverdue: ZERO };
      paidVsOutstanding.set(inv.currency, p);
    }
    p.paid = p.paid.add(inv.amountPaid);
    p.outstanding = p.outstanding.add(inv.balanceDue);
    if (inv.balanceDue.gt(ZERO) && inv.dueDate && inv.dueDate < now) {
      p.overdue = p.overdue.add(inv.balanceDue);
    } else if (inv.balanceDue.gt(ZERO)) {
      p.notOverdue = p.notOverdue.add(inv.balanceDue);
    }
  }

  return {
    period: { startDate: period.startDate, endDate: period.endDate, timezone: period.timezone },
    groupBy: query.groupBy,
    statusDistribution: statusDist.map((s) => ({
      currency: s.currency,
      label: s.status,
      count: s._count._all,
      amount: fmt(s._sum.totalAmount),
    })),
    paidVsOutstandingByCurrency: Array.from(paidVsOutstanding.entries())
      .sort(([a], [b]) => a.localeCompare(b))
      .map(([currency, v]) => ({
        currency,
        paidAmount: fmt(v.paid),
        outstandingAmount: fmt(v.outstanding),
        overdueAmount: fmt(v.overdue),
        nonOverdueOutstandingAmount: fmt(v.notOverdue),
      })),
    issuanceTrend: Array.from(trendMap.values())
      .sort((a, b) =>
        a.currency === b.currency
          ? a.period.localeCompare(b.period)
          : a.currency.localeCompare(b.currency),
      )
      .map((t) => ({
        period: t.period,
        currency: t.currency,
        count: t.count,
        value: fmt(t.issuedValue),
      })),
  };
}

/**
 * GET /api/v1/reports/charts/payments
 */
export async function getPaymentsChart(
  ctx: OrganizationContext,
  query: BaseChartQuery,
) {
  const period = resolveReportingDateRange(query);
  const baseWhere: Prisma.PaymentWhereInput = {
    organizationId: ctx.organizationId,
    deletedAt: null,
    paymentDate: { gte: period.fromDate, lte: period.toDate },
    ...(query.currency ? { currency: query.currency } : {}),
  };

  const [statusDist, methodDist, payments, refunds, reversals] =
    await Promise.all([
      prisma.payment.groupBy({
        by: ["currency", "status"],
        where: baseWhere,
        _count: { _all: true },
        _sum: { amount: true },
      }),
      prisma.payment.groupBy({
        by: ["currency", "paymentMethod"],
        where: {
          ...baseWhere,
          status: { in: ["SUCCEEDED", "PARTIALLY_REFUNDED", "REFUNDED"] },
        },
        _count: { _all: true },
        _sum: { amount: true },
      }),
      prisma.payment.findMany({
        where: baseWhere,
        select: {
          currency: true,
          status: true,
          paymentDate: true,
          receivedAt: true,
          amount: true,
        },
      }),
      prisma.paymentRefund.findMany({
        where: {
          organizationId: ctx.organizationId,
          status: "SUCCEEDED",
          completedAt: { gte: period.fromDate, lte: period.toDate },
          ...(query.currency ? { currency: query.currency } : {}),
          payment: { is: { deletedAt: null } },
        },
        select: { currency: true, completedAt: true, amount: true },
      }),
      prisma.paymentAllocation.findMany({
        where: {
          organizationId: ctx.organizationId,
          isActive: false,
          reversedAt: { gte: period.fromDate, lte: period.toDate },
          ...(query.currency ? { currency: query.currency } : {}),
          payment: { is: { deletedAt: null } },
        },
        select: { currency: true, reversedAt: true, allocatedAmount: true },
      }),
    ]);

  const trendMap = new Map<
    string,
    {
      period: string;
      currency: string;
      succeeded: Prisma.Decimal;
      pending: Prisma.Decimal;
      failed: Prisma.Decimal;
      refunds: Prisma.Decimal;
      reversals: Prisma.Decimal;
    }
  >();

  const ensure = (ccy: string, bucket: string) => {
    const key = `${ccy}:${bucket}`;
    let e = trendMap.get(key);
    if (!e) {
      e = {
        period: bucket,
        currency: ccy,
        succeeded: ZERO,
        pending: ZERO,
        failed: ZERO,
        refunds: ZERO,
        reversals: ZERO,
      };
      trendMap.set(key, e);
    }
    return e;
  };

  for (const p of payments) {
    const dt =
      (p.status === "SUCCEEDED" ||
      p.status === "PARTIALLY_REFUNDED" ||
      p.status === "REFUNDED"
        ? p.receivedAt
        : p.paymentDate) ?? p.paymentDate;
    const e = ensure(p.currency, bucketDate(dt, query.groupBy));
    if (
      p.status === "SUCCEEDED" ||
      p.status === "PARTIALLY_REFUNDED" ||
      p.status === "REFUNDED"
    ) {
      e.succeeded = e.succeeded.add(p.amount);
    } else if (p.status === "PENDING" || p.status === "PROCESSING") {
      e.pending = e.pending.add(p.amount);
    } else if (p.status === "FAILED") {
      e.failed = e.failed.add(p.amount);
    }
  }
  for (const r of refunds) {
    if (!r.completedAt) continue;
    const e = ensure(r.currency, bucketDate(r.completedAt, query.groupBy));
    e.refunds = e.refunds.add(r.amount);
  }
  for (const rev of reversals) {
    if (!rev.reversedAt) continue;
    const e = ensure(rev.currency, bucketDate(rev.reversedAt, query.groupBy));
    e.reversals = e.reversals.add(rev.allocatedAmount);
  }

  return {
    period: { startDate: period.startDate, endDate: period.endDate, timezone: period.timezone },
    groupBy: query.groupBy,
    statusDistribution: statusDist.map((s) => ({
      currency: s.currency,
      label: s.status,
      count: s._count._all,
      amount: fmt(s._sum.amount),
    })),
    paymentMethodDistribution: methodDist.map((m) => ({
      currency: m.currency,
      label: m.paymentMethod,
      count: m._count._all,
      amount: fmt(m._sum.amount),
    })),
    trends: Array.from(trendMap.values())
      .sort((a, b) =>
        a.currency === b.currency
          ? a.period.localeCompare(b.period)
          : a.currency.localeCompare(b.currency),
      )
      .map((t) => ({
        period: t.period,
        currency: t.currency,
        succeededAmount: fmt(t.succeeded),
        pendingAmount: fmt(t.pending),
        failedAmount: fmt(t.failed),
        successfulRefundAmount: fmt(t.refunds),
        reversalAdjustmentAmount: fmt(t.reversals),
      })),
  };
}

/**
 * GET /api/v1/reports/charts/commissions
 */
export async function getCommissionsChart(
  ctx: OrganizationContext,
  query: BaseChartQuery,
) {
  const period = resolveReportingDateRange(query);
  const baseWhere: Prisma.PartnerCommissionWhereInput = {
    organizationId: ctx.organizationId,
    earnedAt: { gte: period.fromDate, lte: period.toDate },
    ...(query.currency ? { currency: query.currency } : {}),
  };

  const [statusDist, rows, byPartner] = await Promise.all([
    prisma.partnerCommission.groupBy({
      by: ["currency", "status"],
      where: baseWhere,
      _count: { _all: true },
      _sum: { commissionAmount: true, paidAmount: true },
    }),
    prisma.partnerCommission.findMany({
      where: { ...baseWhere, status: { notIn: ["CANCELLED", "REJECTED"] } },
      select: {
        currency: true,
        earnedAt: true,
        commissionAmount: true,
        paidAmount: true,
      },
    }),
    prisma.partnerCommission.groupBy({
      by: ["currency", "partnerId"],
      where: { ...baseWhere, status: { notIn: ["CANCELLED", "REJECTED"] } },
      _sum: { commissionAmount: true },
      _count: { _all: true },
    }),
  ]);

  const trendMap = new Map<
    string,
    { period: string; currency: string; earned: Prisma.Decimal; paid: Prisma.Decimal }
  >();
  for (const r of rows) {
    const bucket = bucketDate(r.earnedAt, query.groupBy);
    const key = `${r.currency}:${bucket}`;
    let t = trendMap.get(key);
    if (!t) {
      t = { period: bucket, currency: r.currency, earned: ZERO, paid: ZERO };
      trendMap.set(key, t);
    }
    t.earned = t.earned.add(r.commissionAmount);
    t.paid = t.paid.add(r.paidAmount);
  }

  return {
    period: { startDate: period.startDate, endDate: period.endDate, timezone: period.timezone },
    groupBy: query.groupBy,
    statusDistribution: statusDist.map((s) => ({
      currency: s.currency,
      label: s.status,
      count: s._count._all,
      amount: fmt(s._sum.commissionAmount),
    })),
    byPartner: byPartner.map((p) => ({
      partnerId: p.partnerId,
      currency: p.currency,
      count: p._count._all,
      value: fmt(p._sum.commissionAmount),
    })),
    trends: Array.from(trendMap.values())
      .sort((a, b) =>
        a.currency === b.currency
          ? a.period.localeCompare(b.period)
          : a.currency.localeCompare(b.currency),
      )
      .map((t) => ({
        period: t.period,
        currency: t.currency,
        earnedAmount: fmt(t.earned),
        paidAmount: fmt(t.paid),
      })),
  };
}

/**
 * GET /api/v1/reports/charts/payouts
 */
export async function getPayoutsChart(
  ctx: OrganizationContext,
  query: BaseChartQuery,
) {
  const period = resolveReportingDateRange(query);
  const baseWhere: Prisma.PayoutWhereInput = {
    organizationId: ctx.organizationId,
    createdAt: { gte: period.fromDate, lte: period.toDate },
    ...(query.currency ? { currency: query.currency } : {}),
  };

  const [statusDist, rows, byPartner] = await Promise.all([
    prisma.payout.groupBy({
      by: ["currency", "status"],
      where: baseWhere,
      _count: { _all: true },
      _sum: { netAmount: true },
    }),
    prisma.payout.findMany({
      where: baseWhere,
      select: {
        currency: true,
        status: true,
        completedAt: true,
        createdAt: true,
        netAmount: true,
      },
    }),
    prisma.payout.groupBy({
      by: ["currency", "partnerId"],
      where: {
        organizationId: ctx.organizationId,
        status: "COMPLETED",
        completedAt: { gte: period.fromDate, lte: period.toDate },
        ...(query.currency ? { currency: query.currency } : {}),
      },
      _sum: { netAmount: true },
      _count: { _all: true },
    }),
  ]);

  const trendMap = new Map<
    string,
    {
      period: string;
      currency: string;
      completed: Prisma.Decimal;
      pending: Prisma.Decimal;
      failed: Prisma.Decimal;
    }
  >();

  for (const r of rows) {
    const dt =
      r.status === "COMPLETED" && r.completedAt ? r.completedAt : r.createdAt;
    const bucket = bucketDate(dt, query.groupBy);
    const key = `${r.currency}:${bucket}`;
    let t = trendMap.get(key);
    if (!t) {
      t = {
        period: bucket,
        currency: r.currency,
        completed: ZERO,
        pending: ZERO,
        failed: ZERO,
      };
      trendMap.set(key, t);
    }
    if (r.status === "COMPLETED") {
      t.completed = t.completed.add(r.netAmount);
    } else if (
      r.status === "PENDING_REVIEW" ||
      r.status === "APPROVED" ||
      r.status === "PROCESSING"
    ) {
      t.pending = t.pending.add(r.netAmount);
    } else if (r.status === "FAILED") {
      t.failed = t.failed.add(r.netAmount);
    }
  }

  return {
    period: { startDate: period.startDate, endDate: period.endDate, timezone: period.timezone },
    groupBy: query.groupBy,
    statusDistribution: statusDist.map((s) => ({
      currency: s.currency,
      label: s.status,
      count: s._count._all,
      amount: fmt(s._sum.netAmount),
    })),
    byPartner: byPartner.map((p) => ({
      partnerId: p.partnerId,
      currency: p.currency,
      count: p._count._all,
      value: fmt(p._sum.netAmount),
    })),
    trends: Array.from(trendMap.values())
      .sort((a, b) =>
        a.currency === b.currency
          ? a.period.localeCompare(b.period)
          : a.currency.localeCompare(b.currency),
      )
      .map((t) => ({
        period: t.period,
        currency: t.currency,
        completedAmount: fmt(t.completed),
        pendingAmount: fmt(t.pending),
        failedAmount: fmt(t.failed),
      })),
  };
}

/**
 * GET /api/v1/reports/charts/partners
 */
export async function getPartnersChart(
  ctx: OrganizationContext,
  query: PartnerChartQuery,
) {
  const period = resolveReportingDateRange(query);

  const [statusDist, onboardedRows, rankings] = await Promise.all([
    prisma.partner.groupBy({
      by: ["status"],
      where: { organizationId: ctx.organizationId, deletedAt: null },
      _count: { _all: true },
    }),
    prisma.partner.findMany({
      where: {
        organizationId: ctx.organizationId,
        deletedAt: null,
        onboardingDate: { gte: period.fromDate, lte: period.toDate },
      },
      select: { onboardingDate: true },
    }),
    getPartnerRankingsAnalytics(ctx, {
      metric: query.metric,
      startDate: period.startDate,
      endDate: period.endDate,
      currency: query.currency,
      limit: query.limit,
      sortOrder: "desc",
    }),
  ]);

  const onboardMap = new Map<string, number>();
  for (const r of onboardedRows) {
    if (!r.onboardingDate) continue;
    const b = bucketDate(r.onboardingDate, query.groupBy);
    onboardMap.set(b, (onboardMap.get(b) ?? 0) + 1);
  }

  return {
    period: { startDate: period.startDate, endDate: period.endDate, timezone: period.timezone },
    groupBy: query.groupBy,
    statusDistribution: statusDist.map((s) => ({
      label: s.status,
      count: s._count._all,
    })),
    onboardingTrends: Array.from(onboardMap.entries())
      .sort(([a], [b]) => a.localeCompare(b))
      .map(([periodLabel, count]) => ({ period: periodLabel, count })),
    topPartners: rankings,
  };
}

/**
 * GET /api/v1/reports/charts/operations
 */
export async function getOperationsChart(
  ctx: OrganizationContext,
  query: BaseChartQuery,
) {
  const period = resolveReportingDateRange(query);

  const [onboardedRows, commRows, payoutRows] = await Promise.all([
    prisma.partner.findMany({
      where: {
        organizationId: ctx.organizationId,
        deletedAt: null,
        onboardingDate: { gte: period.fromDate, lte: period.toDate },
      },
      select: { onboardingDate: true },
    }),
    prisma.partnerCommission.findMany({
      where: {
        organizationId: ctx.organizationId,
        earnedAt: { gte: period.fromDate, lte: period.toDate },
        ...(query.currency ? { currency: query.currency } : {}),
      },
      select: { earnedAt: true, status: true },
    }),
    prisma.payout.findMany({
      where: {
        organizationId: ctx.organizationId,
        createdAt: { gte: period.fromDate, lte: period.toDate },
        ...(query.currency ? { currency: query.currency } : {}),
      },
      select: { createdAt: true, status: true },
    }),
  ]);

  const onboardMap = new Map<string, number>();
  for (const r of onboardedRows) {
    if (!r.onboardingDate) continue;
    const b = bucketDate(r.onboardingDate, query.groupBy);
    onboardMap.set(b, (onboardMap.get(b) ?? 0) + 1);
  }

  const commMap = new Map<string, number>();
  for (const r of commRows) {
    const b = bucketDate(r.earnedAt, query.groupBy);
    commMap.set(b, (commMap.get(b) ?? 0) + 1);
  }

  const payoutMap = new Map<string, number>();
  for (const r of payoutRows) {
    const b = bucketDate(r.createdAt, query.groupBy);
    payoutMap.set(b, (payoutMap.get(b) ?? 0) + 1);
  }

  return {
    period: { startDate: period.startDate, endDate: period.endDate, timezone: period.timezone },
    groupBy: query.groupBy,
    onboardingTrends: Array.from(onboardMap.entries())
      .sort(([a], [b]) => a.localeCompare(b))
      .map(([periodLabel, count]) => ({ period: periodLabel, count })),
    commissionProcessingTrends: Array.from(commMap.entries())
      .sort(([a], [b]) => a.localeCompare(b))
      .map(([periodLabel, count]) => ({ period: periodLabel, count })),
    payoutProcessingTrends: Array.from(payoutMap.entries())
      .sort(([a], [b]) => a.localeCompare(b))
      .map(([periodLabel, count]) => ({ period: periodLabel, count })),
    processingDurationTrends: null,
  };
}
