import type { OrganizationContext } from "../../common/types/express.js";
import { Prisma } from "../../generated/prisma/client.js";
import { prisma } from "../../infrastructure/database/prisma.js";
import type {
  CollectionsReportQuery,
  CommissionFinancialReportQuery,
  InvoiceFinancialReportQuery,
  PaymentFinancialReportQuery,
  PayoutFinancialReportQuery,
} from "./financial-reports.schemas.js";
import {
  bucketDate,
  computeDecimalComparison,
  resolveComparisonPeriod,
  resolveReportingDateRange,
  type ReportingTimeGrouping,
} from "./reporting-filters.js";

const Decimal = Prisma.Decimal;
const ZERO = new Decimal(0);

function fmt(val: Prisma.Decimal | null | undefined): string {
  return (val ?? ZERO).toDecimalPlaces(4, Decimal.ROUND_HALF_UP).toFixed(4);
}

function resolveDateRange(startDate?: string, endDate?: string) {
  const now = new Date();
  const to = endDate ?? now.toISOString().slice(0, 10);
  const from =
    startDate ??
    new Date(now.getTime() - 365 * 24 * 60 * 60 * 1000)
      .toISOString()
      .slice(0, 10);

  return {
    startDate: from,
    endDate: to,
    fromDate: new Date(`${from}T00:00:00.000Z`),
    toDate: new Date(`${to}T23:59:59.999Z`),
    now,
  };
}

function formatName(entity: {
  firstName: string | null;
  lastName: string | null;
  businessName: string | null;
}): string {
  if (entity.businessName && entity.businessName.trim()) {
    return entity.businessName;
  }
  return (
    [entity.firstName, entity.lastName]
      .filter((v): v is string => Boolean(v && v.trim()))
      .join(" ") || "Unknown"
  );
}

/**
 * GET /api/v1/reports/financial/invoices
 * Read-only invoice financial report with currency-grouped summary, status counts,
 * aging buckets, and paginated line records. Uses persisted authoritative Invoice balances.
 */
export async function getInvoiceFinancialReport(
  ctx: OrganizationContext,
  query: InvoiceFinancialReportQuery,
) {
  const period = resolveDateRange(query.startDate, query.endDate);

  const listWhere: Prisma.InvoiceWhereInput = {
    organizationId: ctx.organizationId,
    deletedAt: null,
    ...(query.customerId ? { customerId: query.customerId } : {}),
    ...(query.currency ? { currency: query.currency } : {}),
    ...(query.invoiceStatus ? { status: query.invoiceStatus } : {}),
    ...(query.overdueOnly
      ? {
          status: { in: ["ISSUED", "PARTIALLY_PAID"] },
          dueDate: { lt: period.now },
          balanceDue: { gt: 0 },
        }
      : {
          issueDate: { gte: period.fromDate, lte: period.toDate },
        }),
  };

  const skip = (query.page - 1) * query.limit;

  const [
    items,
    total,
    summaryByCurrency,
    statusCounts,
    openReceivables,
  ] = await Promise.all([
    prisma.invoice.findMany({
      where: listWhere,
      skip,
      take: query.limit,
      orderBy: [{ [query.sortBy]: query.sortOrder }, { id: query.sortOrder }],
      select: {
        id: true,
        invoiceNumber: true,
        invoiceReference: true,
        status: true,
        currency: true,
        issueDate: true,
        dueDate: true,
        totalAmount: true,
        amountPaid: true,
        balanceDue: true,
        customer: {
          select: {
            id: true,
            customerCode: true,
            businessName: true,
            firstName: true,
            lastName: true,
          },
        },
      },
    }),
    prisma.invoice.count({ where: listWhere }),
    prisma.invoice.groupBy({
      by: ["currency"],
      where: {
        organizationId: ctx.organizationId,
        deletedAt: null,
        status: { in: ["ISSUED", "PARTIALLY_PAID", "PAID"] },
        issueDate: { gte: period.fromDate, lte: period.toDate },
        ...(query.customerId ? { customerId: query.customerId } : {}),
        ...(query.currency ? { currency: query.currency } : {}),
      },
      _sum: { totalAmount: true, amountPaid: true, balanceDue: true },
      _count: { _all: true },
    }),
    prisma.invoice.groupBy({
      by: ["status"],
      where: {
        organizationId: ctx.organizationId,
        deletedAt: null,
        ...(query.customerId ? { customerId: query.customerId } : {}),
        ...(query.currency ? { currency: query.currency } : {}),
      },
      _count: { _all: true },
    }),
    prisma.invoice.findMany({
      where: {
        organizationId: ctx.organizationId,
        deletedAt: null,
        status: { in: ["ISSUED", "PARTIALLY_PAID"] },
        balanceDue: { gt: 0 },
        ...(query.customerId ? { customerId: query.customerId } : {}),
        ...(query.currency ? { currency: query.currency } : {}),
      },
      select: {
        currency: true,
        dueDate: true,
        balanceDue: true,
      },
    }),
  ]);

  const counts: Record<string, number> = { total: 0, overdue: 0 };
  for (const sc of statusCounts) {
    counts[sc.status] = sc._count._all;
    counts.total += sc._count._all;
  }

  // Aging buckets by currency (based on live dueDate vs now)
  const agingMap = new Map<
    string,
    {
      current: Prisma.Decimal;
      days1To30: Prisma.Decimal;
      days31To60: Prisma.Decimal;
      days61To90: Prisma.Decimal;
      days90Plus: Prisma.Decimal;
      overdueTotal: Prisma.Decimal;
    }
  >();

  const ensureAging = (ccy: string) => {
    let e = agingMap.get(ccy);
    if (!e) {
      e = {
        current: ZERO,
        days1To30: ZERO,
        days31To60: ZERO,
        days61To90: ZERO,
        days90Plus: ZERO,
        overdueTotal: ZERO,
      };
      agingMap.set(ccy, e);
    }
    return e;
  };

  for (const inv of openReceivables) {
    const bucket = ensureAging(inv.currency);
    if (!inv.dueDate || inv.dueDate >= period.now) {
      bucket.current = bucket.current.add(inv.balanceDue);
      continue;
    }
    const daysPast = Math.floor(
      (period.now.getTime() - inv.dueDate.getTime()) / (24 * 60 * 60 * 1000),
    );
    counts.overdue += 1;
    bucket.overdueTotal = bucket.overdueTotal.add(inv.balanceDue);
    if (daysPast <= 30) {
      bucket.days1To30 = bucket.days1To30.add(inv.balanceDue);
    } else if (daysPast <= 60) {
      bucket.days31To60 = bucket.days31To60.add(inv.balanceDue);
    } else if (daysPast <= 90) {
      bucket.days61To90 = bucket.days61To90.add(inv.balanceDue);
    } else {
      bucket.days90Plus = bucket.days90Plus.add(inv.balanceDue);
    }
  }

  return {
    period: { startDate: period.startDate, endDate: period.endDate, timezone: "UTC" },
    summary: {
      counts,
      byCurrency: summaryByCurrency.map((r) => {
        const aging = agingMap.get(r.currency);
        return {
          currency: r.currency,
          invoiceCount: r._count._all,
          totalInvoiceAmount: fmt(r._sum.totalAmount),
          totalPaidAmount: fmt(r._sum.amountPaid),
          outstandingAmount: fmt(r._sum.balanceDue),
          overdueAmount: fmt(aging?.overdueTotal),
        };
      }),
      agingByCurrency: Array.from(agingMap.entries())
        .sort(([a], [b]) => a.localeCompare(b))
        .map(([currency, a]) => ({
          currency,
          current: fmt(a.current),
          days1To30: fmt(a.days1To30),
          days31To60: fmt(a.days31To60),
          days61To90: fmt(a.days61To90),
          days90Plus: fmt(a.days90Plus),
          overdueTotal: fmt(a.overdueTotal),
        })),
    },
    items: items.map((inv) => ({
      id: inv.id,
      invoiceNumber: inv.invoiceNumber,
      invoiceReference: inv.invoiceReference,
      status: inv.status,
      currency: inv.currency,
      issueDate: inv.issueDate,
      dueDate: inv.dueDate,
      totalAmount: fmt(inv.totalAmount),
      paidAmount: fmt(inv.amountPaid),
      outstandingAmount: fmt(inv.balanceDue),
      customer: {
        id: inv.customer.id,
        customerCode: inv.customer.customerCode,
        displayName: formatName(inv.customer),
      },
    })),
    pagination: {
      page: query.page,
      limit: query.limit,
      total,
      totalPages: total === 0 ? 0 : Math.ceil(total / query.limit),
    },
  };
}

/**
 * GET /api/v1/reports/financial/payments
 * Read-only payment financial report grouped by currency, status, and payment method.
 * Never joins refunds or allocations in the paginated query to avoid double counting.
 */
export async function getPaymentFinancialReport(
  ctx: OrganizationContext,
  query: PaymentFinancialReportQuery,
) {
  const period = resolveDateRange(query.startDate, query.endDate);

  const baseWhere: Prisma.PaymentWhereInput = {
    organizationId: ctx.organizationId,
    deletedAt: null,
    paymentDate: { gte: period.fromDate, lte: period.toDate },
    ...(query.customerId ? { customerId: query.customerId } : {}),
    ...(query.currency ? { currency: query.currency } : {}),
    ...(query.paymentMethod ? { paymentMethod: query.paymentMethod } : {}),
  };

  const listWhere: Prisma.PaymentWhereInput = {
    ...baseWhere,
    ...(query.paymentStatus ? { status: query.paymentStatus } : {}),
  };

  const skip = (query.page - 1) * query.limit;

  const [items, total, byStatusCurrency, byMethodCurrency, succeededRefunds] =
    await Promise.all([
      prisma.payment.findMany({
        where: listWhere,
        skip,
        take: query.limit,
        orderBy: [{ [query.sortBy]: query.sortOrder }, { id: query.sortOrder }],
        select: {
          id: true,
          paymentNumber: true,
          paymentReference: true,
          status: true,
          paymentMethod: true,
          paymentSource: true,
          currency: true,
          amount: true,
          allocatedAmount: true,
          unallocatedAmount: true,
          refundedAmount: true,
          paymentDate: true,
          receivedAt: true,
          customer: {
            select: {
              id: true,
              customerCode: true,
              businessName: true,
              firstName: true,
              lastName: true,
            },
          },
        },
      }),
      prisma.payment.count({ where: listWhere }),
      prisma.payment.groupBy({
        by: ["currency", "status"],
        where: baseWhere,
        _sum: { amount: true },
        _count: { _all: true },
      }),
      prisma.payment.groupBy({
        by: ["currency", "paymentMethod"],
        where: {
          ...baseWhere,
          status: { in: ["SUCCEEDED", "PARTIALLY_REFUNDED", "REFUNDED"] },
        },
        _sum: { amount: true },
        _count: { _all: true },
      }),
      prisma.paymentRefund.groupBy({
        by: ["currency"],
        where: {
          organizationId: ctx.organizationId,
          status: "SUCCEEDED",
          completedAt: { gte: period.fromDate, lte: period.toDate },
          ...(query.currency ? { currency: query.currency } : {}),
          payment: {
            is: {
              deletedAt: null,
              ...(query.customerId ? { customerId: query.customerId } : {}),
              ...(query.paymentMethod
                ? { paymentMethod: query.paymentMethod }
                : {}),
            },
          },
        },
        _sum: { amount: true },
        _count: { _all: true },
      }),
    ]);

  const refundByCurrency = new Map<string, { amount: Prisma.Decimal; count: number }>();
  for (const r of succeededRefunds) {
    refundByCurrency.set(r.currency, {
      amount: r._sum.amount ?? ZERO,
      count: r._count._all,
    });
  }

  return {
    period: { startDate: period.startDate, endDate: period.endDate, timezone: "UTC" },
    summary: {
      totalPaymentRecords: total,
      byStatusAndCurrency: byStatusCurrency.map((r) => ({
        currency: r.currency,
        status: r.status,
        count: r._count._all,
        amount: fmt(r._sum.amount),
      })),
      confirmedByMethodAndCurrency: byMethodCurrency.map((r) => ({
        currency: r.currency,
        paymentMethod: r.paymentMethod,
        count: r._count._all,
        amount: fmt(r._sum.amount),
      })),
      succeededRefundsByCurrency: Array.from(refundByCurrency.entries()).map(
        ([currency, v]) => ({
          currency,
          count: v.count,
          amount: fmt(v.amount),
        }),
      ),
    },
    items: items.map((p) => ({
      id: p.id,
      paymentNumber: p.paymentNumber,
      paymentReference: p.paymentReference,
      status: p.status,
      paymentMethod: p.paymentMethod,
      paymentSource: p.paymentSource,
      currency: p.currency,
      amount: fmt(p.amount),
      allocatedAmount: fmt(p.allocatedAmount),
      unallocatedAmount: fmt(p.unallocatedAmount),
      refundedAmount: fmt(p.refundedAmount),
      paymentDate: p.paymentDate,
      receivedAt: p.receivedAt,
      customer: {
        id: p.customer.id,
        customerCode: p.customer.customerCode,
        displayName: formatName(p.customer),
      },
    })),
    pagination: {
      page: query.page,
      limit: query.limit,
      total,
      totalPages: total === 0 ? 0 : Math.ceil(total / query.limit),
    },
  };
}

/**
 * GET /api/v1/reports/financial/collections
 * Confirmed gross collections minus settled refunds, with allocation reversals
 * reported strictly separately. Supports date presets, time-based grouping
 * (day/week/month/quarter/year), and currency-separated period comparisons.
 */
export async function getCollectionsReport(
  ctx: OrganizationContext,
  query: CollectionsReportQuery,
) {
  const period = resolveReportingDateRange({
    preset: query.preset,
    startDate: query.startDate,
    endDate: query.endDate,
    timezone: "UTC",
  });

  const paymentWhere: Prisma.PaymentWhereInput = {
    organizationId: ctx.organizationId,
    deletedAt: null,
    status: { in: ["SUCCEEDED", "PARTIALLY_REFUNDED", "REFUNDED"] },
    receivedAt: { gte: period.fromDate, lte: period.toDate },
    ...(query.customerId ? { customerId: query.customerId } : {}),
    ...(query.paymentMethod ? { paymentMethod: query.paymentMethod } : {}),
    ...(query.currency ? { currency: query.currency } : {}),
  };

  const [confirmedPayments, succeededRefunds, reversedAllocations] =
    await Promise.all([
      prisma.payment.findMany({
        where: paymentWhere,
        select: {
          currency: true,
          paymentMethod: true,
          customerId: true,
          receivedAt: true,
          amount: true,
          customer: {
            select: {
              customerCode: true,
              businessName: true,
              firstName: true,
              lastName: true,
            },
          },
        },
      }),
      prisma.paymentRefund.groupBy({
        by: ["currency"],
        where: {
          organizationId: ctx.organizationId,
          status: "SUCCEEDED",
          completedAt: { gte: period.fromDate, lte: period.toDate },
          ...(query.currency ? { currency: query.currency } : {}),
          payment: {
            is: {
              deletedAt: null,
              ...(query.customerId ? { customerId: query.customerId } : {}),
              ...(query.paymentMethod
                ? { paymentMethod: query.paymentMethod }
                : {}),
            },
          },
        },
        _sum: { amount: true },
        _count: { _all: true },
      }),
      prisma.paymentAllocation.groupBy({
        by: ["currency"],
        where: {
          organizationId: ctx.organizationId,
          isActive: false,
          reversedAt: { gte: period.fromDate, lte: period.toDate },
          ...(query.currency ? { currency: query.currency } : {}),
          payment: {
            is: {
              deletedAt: null,
              ...(query.customerId ? { customerId: query.customerId } : {}),
              ...(query.paymentMethod
                ? { paymentMethod: query.paymentMethod }
                : {}),
            },
          },
        },
        _sum: { allocatedAmount: true },
        _count: { _all: true },
      }),
    ]);

  const byCurrency = new Map<
    string,
    { gross: Prisma.Decimal; refunds: Prisma.Decimal; reversals: Prisma.Decimal; count: number }
  >();
  const ensureCcy = (ccy: string) => {
    let e = byCurrency.get(ccy);
    if (!e) {
      e = { gross: ZERO, refunds: ZERO, reversals: ZERO, count: 0 };
      byCurrency.set(ccy, e);
    }
    return e;
  };

  const breakdownMap = new Map<
    string,
    { key: string; label: string; currency: string; gross: Prisma.Decimal; count: number }
  >();

  const timeGranularity: ReportingTimeGrouping | null =
    query.groupBy === "date" || query.groupBy === "day"
      ? "day"
      : query.groupBy === "week" ||
          query.groupBy === "month" ||
          query.groupBy === "quarter" ||
          query.groupBy === "year"
        ? query.groupBy
        : null;

  for (const p of confirmedPayments) {
    const c = ensureCcy(p.currency);
    c.gross = c.gross.add(p.amount);
    c.count += 1;

    let key = p.currency;
    let label = p.currency;
    if (query.groupBy === "paymentMethod") {
      key = `${p.currency}:${p.paymentMethod}`;
      label = p.paymentMethod;
    } else if (query.groupBy === "customer") {
      key = `${p.currency}:${p.customerId}`;
      label = formatName(p.customer);
    } else if (timeGranularity) {
      const bucket = bucketDate(p.receivedAt ?? new Date(), timeGranularity);
      key = `${p.currency}:${bucket}`;
      label = bucket;
    }

    let b = breakdownMap.get(key);
    if (!b) {
      b = { key, label, currency: p.currency, gross: ZERO, count: 0 };
      breakdownMap.set(key, b);
    }
    b.gross = b.gross.add(p.amount);
    b.count += 1;
  }

  for (const r of succeededRefunds) {
    const c = ensureCcy(r.currency);
    c.refunds = c.refunds.add(r._sum.amount ?? ZERO);
  }
  for (const rev of reversedAllocations) {
    const c = ensureCcy(rev.currency);
    c.reversals = c.reversals.add(rev._sum.allocatedAmount ?? ZERO);
  }

  let comparison: {
    type: string;
    currentPeriod: { startDate: string; endDate: string };
    previousPeriod: { startDate: string; endDate: string };
    byCurrency: Array<{ currency: string } & ReturnType<typeof computeDecimalComparison>>;
  } | null = null;

  if (query.compare) {
    const prevPeriod = resolveComparisonPeriod(period, query.compare, {
      startDate: query.comparisonStartDate,
      endDate: query.comparisonEndDate,
    });

    const [prevPayments, prevRefunds] = await Promise.all([
      prisma.payment.groupBy({
        by: ["currency"],
        where: {
          organizationId: ctx.organizationId,
          deletedAt: null,
          status: { in: ["SUCCEEDED", "PARTIALLY_REFUNDED", "REFUNDED"] },
          receivedAt: { gte: prevPeriod.fromDate, lte: prevPeriod.toDate },
          ...(query.customerId ? { customerId: query.customerId } : {}),
          ...(query.paymentMethod ? { paymentMethod: query.paymentMethod } : {}),
          ...(query.currency ? { currency: query.currency } : {}),
        },
        _sum: { amount: true },
      }),
      prisma.paymentRefund.groupBy({
        by: ["currency"],
        where: {
          organizationId: ctx.organizationId,
          status: "SUCCEEDED",
          completedAt: { gte: prevPeriod.fromDate, lte: prevPeriod.toDate },
          ...(query.currency ? { currency: query.currency } : {}),
          payment: {
            is: {
              deletedAt: null,
              ...(query.customerId ? { customerId: query.customerId } : {}),
              ...(query.paymentMethod
                ? { paymentMethod: query.paymentMethod }
                : {}),
            },
          },
        },
        _sum: { amount: true },
      }),
    ]);

    const prevNetMap = new Map<string, Prisma.Decimal>();
    for (const p of prevPayments) {
      prevNetMap.set(
        p.currency,
        (prevNetMap.get(p.currency) ?? ZERO).add(p._sum.amount ?? ZERO),
      );
    }
    for (const r of prevRefunds) {
      prevNetMap.set(
        r.currency,
        (prevNetMap.get(r.currency) ?? ZERO).sub(r._sum.amount ?? ZERO),
      );
    }

    const allCurrencies = Array.from(
      new Set([...byCurrency.keys(), ...prevNetMap.keys()]),
    ).sort();

    comparison = {
      type: query.compare,
      currentPeriod: { startDate: period.startDate, endDate: period.endDate },
      previousPeriod: {
        startDate: prevPeriod.startDate,
        endDate: prevPeriod.endDate,
      },
      byCurrency: allCurrencies.map((currency) => {
        const currEntry = byCurrency.get(currency);
        const currNet = (currEntry?.gross ?? ZERO).sub(
          currEntry?.refunds ?? ZERO,
        );
        const prevNet = prevNetMap.get(currency) ?? ZERO;
        return {
          currency,
          ...computeDecimalComparison(
            { startDate: period.startDate, endDate: period.endDate },
            { startDate: prevPeriod.startDate, endDate: prevPeriod.endDate },
            currNet,
            prevNet,
          ),
        };
      }),
    };
  }

  return {
    period: { startDate: period.startDate, endDate: period.endDate, timezone: "UTC" },
    groupBy: query.groupBy,
    byCurrency: Array.from(byCurrency.entries())
      .sort(([a], [b]) => a.localeCompare(b))
      .map(([currency, v]) => ({
        currency,
        transactionCount: v.count,
        grossConfirmedCollections: fmt(v.gross),
        successfulRefunds: fmt(v.refunds),
        reversalAdjustments: fmt(v.reversals),
        netCollections: fmt(v.gross.sub(v.refunds)),
      })),
    breakdown: Array.from(breakdownMap.values())
      .sort((a, b) => a.key.localeCompare(b.key))
      .map((b) => ({
        currency: b.currency,
        group: b.label,
        transactionCount: b.count,
        grossConfirmedCollections: fmt(b.gross),
      })),
    ...(comparison ? { comparison } : {}),
  };
}

/**
 * GET /api/v1/reports/financial/commissions
 * Sourced strictly from PartnerCommission (no join to PayoutItem to prevent double counting).
 */
export async function getCommissionFinancialReport(
  ctx: OrganizationContext,
  query: CommissionFinancialReportQuery,
) {
  const period = resolveDateRange(query.startDate, query.endDate);

  const baseWhere: Prisma.PartnerCommissionWhereInput = {
    organizationId: ctx.organizationId,
    earnedAt: { gte: period.fromDate, lte: period.toDate },
    ...(query.partnerId ? { partnerId: query.partnerId } : {}),
    ...(query.currency ? { currency: query.currency } : {}),
  };

  const listWhere: Prisma.PartnerCommissionWhereInput = {
    ...baseWhere,
    ...(query.commissionStatus ? { status: query.commissionStatus } : {}),
  };

  const skip = (query.page - 1) * query.limit;

  const [items, total, byStatusCurrency, byPartnerCurrency] = await Promise.all([
    prisma.partnerCommission.findMany({
      where: listWhere,
      skip,
      take: query.limit,
      orderBy: [{ [query.sortBy]: query.sortOrder }, { id: query.sortOrder }],
      select: {
        id: true,
        commissionReference: true,
        status: true,
        currency: true,
        baseAmount: true,
        commissionAmount: true,
        paidAmount: true,
        earnedAt: true,
        approvedAt: true,
        partner: {
          select: {
            id: true,
            partnerCode: true,
            businessName: true,
            firstName: true,
            lastName: true,
          },
        },
      },
    }),
    prisma.partnerCommission.count({ where: listWhere }),
    prisma.partnerCommission.groupBy({
      by: ["currency", "status"],
      where: baseWhere,
      _sum: { commissionAmount: true, paidAmount: true },
      _count: { _all: true },
    }),
    prisma.partnerCommission.groupBy({
      by: ["currency", "partnerId"],
      where: {
        ...baseWhere,
        status: { notIn: ["CANCELLED", "REJECTED"] },
      },
      _sum: { commissionAmount: true, paidAmount: true },
      _count: { _all: true },
    }),
  ]);

  const ccyMap = new Map<
    string,
    {
      earned: Prisma.Decimal;
      pending: Prisma.Decimal;
      approved: Prisma.Decimal;
      paid: Prisma.Decimal;
    }
  >();
  const ensureCcy = (ccy: string) => {
    let e = ccyMap.get(ccy);
    if (!e) {
      e = { earned: ZERO, pending: ZERO, approved: ZERO, paid: ZERO };
      ccyMap.set(ccy, e);
    }
    return e;
  };

  for (const r of byStatusCurrency) {
    const e = ensureCcy(r.currency);
    if (r.status !== "CANCELLED" && r.status !== "REJECTED") {
      e.earned = e.earned.add(r._sum.commissionAmount ?? ZERO);
      e.paid = e.paid.add(r._sum.paidAmount ?? ZERO);
    }
    if (r.status === "PENDING_REVIEW" || r.status === "ON_HOLD") {
      e.pending = e.pending.add(r._sum.commissionAmount ?? ZERO);
    }
    if (
      r.status === "APPROVED" ||
      r.status === "PARTIALLY_PAID" ||
      r.status === "PAID"
    ) {
      e.approved = e.approved.add(r._sum.commissionAmount ?? ZERO);
    }
  }

  return {
    period: { startDate: period.startDate, endDate: period.endDate, timezone: "UTC" },
    summary: {
      totalRecords: total,
      byCurrency: Array.from(ccyMap.entries())
        .sort(([a], [b]) => a.localeCompare(b))
        .map(([currency, v]) => ({
          currency,
          earnedAmount: fmt(v.earned),
          pendingApprovalAmount: fmt(v.pending),
          approvedAmount: fmt(v.approved),
          paidAmount: fmt(v.paid),
          outstandingAmount: fmt(
            v.approved.sub(v.paid).gte(ZERO) ? v.approved.sub(v.paid) : ZERO,
          ),
        })),
      byPartner: byPartnerCurrency.map((r) => ({
        partnerId: r.partnerId,
        currency: r.currency,
        count: r._count._all,
        commissionAmount: fmt(r._sum.commissionAmount),
        paidAmount: fmt(r._sum.paidAmount),
      })),
    },
    items: items.map((c) => ({
      id: c.id,
      commissionReference: c.commissionReference,
      status: c.status,
      currency: c.currency,
      baseAmount: fmt(c.baseAmount),
      commissionAmount: fmt(c.commissionAmount),
      paidAmount: fmt(c.paidAmount),
      earnedAt: c.earnedAt,
      approvedAt: c.approvedAt,
      partner: {
        id: c.partner.id,
        partnerCode: c.partner.partnerCode,
        displayName: formatName(c.partner),
      },
    })),
    pagination: {
      page: query.page,
      limit: query.limit,
      total,
      totalPages: total === 0 ? 0 : Math.ceil(total / query.limit),
    },
  };
}

/**
 * GET /api/v1/reports/financial/payouts
 * Sourced strictly from Payout (completed payouts filtered by completedAt).
 */
export async function getPayoutFinancialReport(
  ctx: OrganizationContext,
  query: PayoutFinancialReportQuery,
) {
  const period = resolveDateRange(query.startDate, query.endDate);

  const baseWhere: Prisma.PayoutWhereInput = {
    organizationId: ctx.organizationId,
    createdAt: { gte: period.fromDate, lte: period.toDate },
    ...(query.partnerId ? { partnerId: query.partnerId } : {}),
    ...(query.currency ? { currency: query.currency } : {}),
  };

  const listWhere: Prisma.PayoutWhereInput = {
    ...baseWhere,
    ...(query.payoutStatus ? { status: query.payoutStatus } : {}),
  };

  const skip = (query.page - 1) * query.limit;

  const [items, total, completedByCurrency, statusCurrencyAgg, byPartner] =
    await Promise.all([
      prisma.payout.findMany({
        where: listWhere,
        skip,
        take: query.limit,
        orderBy: [{ [query.sortBy]: query.sortOrder }, { id: query.sortOrder }],
        select: {
          id: true,
          payoutReference: true,
          status: true,
          currency: true,
          grossAmount: true,
          adjustmentAmount: true,
          netAmount: true,
          completedAt: true,
          createdAt: true,
          partner: {
            select: {
              id: true,
              partnerCode: true,
              businessName: true,
              firstName: true,
              lastName: true,
            },
          },
        },
      }),
      prisma.payout.count({ where: listWhere }),
      prisma.payout.groupBy({
        by: ["currency"],
        where: {
          organizationId: ctx.organizationId,
          status: "COMPLETED",
          completedAt: { gte: period.fromDate, lte: period.toDate },
          ...(query.partnerId ? { partnerId: query.partnerId } : {}),
          ...(query.currency ? { currency: query.currency } : {}),
        },
        _sum: { netAmount: true },
        _count: { _all: true },
      }),
      prisma.payout.groupBy({
        by: ["currency", "status"],
        where: baseWhere,
        _sum: { netAmount: true },
        _count: { _all: true },
      }),
      prisma.payout.groupBy({
        by: ["currency", "partnerId"],
        where: {
          organizationId: ctx.organizationId,
          status: "COMPLETED",
          completedAt: { gte: period.fromDate, lte: period.toDate },
          ...(query.partnerId ? { partnerId: query.partnerId } : {}),
          ...(query.currency ? { currency: query.currency } : {}),
        },
        _sum: { netAmount: true },
        _count: { _all: true },
      }),
    ]);

  const ccyMap = new Map<
    string,
    {
      successful: Prisma.Decimal;
      successfulCount: number;
      pending: Prisma.Decimal;
      pendingCount: number;
      failed: Prisma.Decimal;
      failedCount: number;
      cancelled: Prisma.Decimal;
      cancelledCount: number;
    }
  >();
  const ensureCcy = (ccy: string) => {
    let e = ccyMap.get(ccy);
    if (!e) {
      e = {
        successful: ZERO,
        successfulCount: 0,
        pending: ZERO,
        pendingCount: 0,
        failed: ZERO,
        failedCount: 0,
        cancelled: ZERO,
        cancelledCount: 0,
      };
      ccyMap.set(ccy, e);
    }
    return e;
  };

  for (const r of completedByCurrency) {
    const e = ensureCcy(r.currency);
    e.successful = e.successful.add(r._sum.netAmount ?? ZERO);
    e.successfulCount += r._count._all;
  }
  for (const r of statusCurrencyAgg) {
    const e = ensureCcy(r.currency);
    if (
      r.status === "PENDING_REVIEW" ||
      r.status === "APPROVED" ||
      r.status === "PROCESSING"
    ) {
      e.pending = e.pending.add(r._sum.netAmount ?? ZERO);
      e.pendingCount += r._count._all;
    } else if (r.status === "FAILED") {
      e.failed = e.failed.add(r._sum.netAmount ?? ZERO);
      e.failedCount += r._count._all;
    } else if (r.status === "CANCELLED") {
      e.cancelled = e.cancelled.add(r._sum.netAmount ?? ZERO);
      e.cancelledCount += r._count._all;
    }
  }

  return {
    period: { startDate: period.startDate, endDate: period.endDate, timezone: "UTC" },
    summary: {
      totalRecords: total,
      byCurrency: Array.from(ccyMap.entries())
        .sort(([a], [b]) => a.localeCompare(b))
        .map(([currency, v]) => ({
          currency,
          successfulCount: v.successfulCount,
          successfulAmount: fmt(v.successful),
          pendingCount: v.pendingCount,
          pendingAmount: fmt(v.pending),
          failedCount: v.failedCount,
          failedAmount: fmt(v.failed),
          cancelledCount: v.cancelledCount,
          cancelledAmount: fmt(v.cancelled),
        })),
      byPartner: byPartner.map((r) => ({
        partnerId: r.partnerId,
        currency: r.currency,
        completedCount: r._count._all,
        completedAmount: fmt(r._sum.netAmount),
      })),
    },
    items: items.map((p) => ({
      id: p.id,
      payoutReference: p.payoutReference,
      status: p.status,
      currency: p.currency,
      grossAmount: fmt(p.grossAmount),
      adjustmentAmount: fmt(p.adjustmentAmount),
      netAmount: fmt(p.netAmount),
      completedAt: p.completedAt,
      createdAt: p.createdAt,
      partner: {
        id: p.partner.id,
        partnerCode: p.partner.partnerCode,
        displayName: formatName(p.partner),
      },
    })),
    pagination: {
      page: query.page,
      limit: query.limit,
      total,
      totalPages: total === 0 ? 0 : Math.ceil(total / query.limit),
    },
  };
}
