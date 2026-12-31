import { Prisma } from "../../generated/prisma/client.js";
import { prisma } from "../../infrastructure/database/prisma.js";

export interface DashboardQueryFilters {
  organizationId: string;
  fromDate: Date;
  toDate: Date;
  now: Date;
  currency?: string;
}

/**
 * Strictly read-only, tenant-scoped PostgreSQL aggregations for Dashboard KPIs.
 * Never mutates financial records and never joins commissions with payouts
 * to prevent Cartesian double counting.
 */
export async function fetchInvoiceKpiRows(filters: DashboardQueryFilters) {
  const baseWhere: Prisma.InvoiceWhereInput = {
    organizationId: filters.organizationId,
    deletedAt: null,
    ...(filters.currency ? { currency: filters.currency } : {}),
  };

  const [billedByCurrency, overdueByCurrency, statusCounts] = await Promise.all([
    prisma.invoice.groupBy({
      by: ["currency"],
      where: {
        ...baseWhere,
        status: { in: ["ISSUED", "PARTIALLY_PAID", "PAID"] },
        issueDate: { gte: filters.fromDate, lte: filters.toDate },
      },
      _sum: {
        totalAmount: true,
        amountPaid: true,
        balanceDue: true,
      },
      _count: { _all: true },
    }),
    prisma.invoice.groupBy({
      by: ["currency"],
      where: {
        ...baseWhere,
        status: { in: ["ISSUED", "PARTIALLY_PAID"] },
        dueDate: { lt: filters.now },
        balanceDue: { gt: 0 },
      },
      _sum: { balanceDue: true },
      _count: { _all: true },
    }),
    prisma.invoice.groupBy({
      by: ["status"],
      where: baseWhere,
      _count: { _all: true },
    }),
  ]);

  return { billedByCurrency, overdueByCurrency, statusCounts };
}

export async function fetchPaymentKpiRows(filters: DashboardQueryFilters) {
  const baseWhere: Prisma.PaymentWhereInput = {
    organizationId: filters.organizationId,
    deletedAt: null,
    ...(filters.currency ? { currency: filters.currency } : {}),
  };

  const [
    confirmedByCurrency,
    pendingByCurrency,
    failedByCurrency,
    succeededRefundsByCurrency,
    statusCounts,
  ] = await Promise.all([
    prisma.payment.groupBy({
      by: ["currency"],
      where: {
        ...baseWhere,
        status: { in: ["SUCCEEDED", "PARTIALLY_REFUNDED", "REFUNDED"] },
        receivedAt: { gte: filters.fromDate, lte: filters.toDate },
      },
      _sum: { amount: true },
      _count: { _all: true },
    }),
    prisma.payment.groupBy({
      by: ["currency"],
      where: {
        ...baseWhere,
        status: { in: ["PENDING", "PROCESSING"] },
        paymentDate: { gte: filters.fromDate, lte: filters.toDate },
      },
      _sum: { amount: true },
      _count: { _all: true },
    }),
    prisma.payment.groupBy({
      by: ["currency"],
      where: {
        ...baseWhere,
        status: "FAILED",
        paymentDate: { gte: filters.fromDate, lte: filters.toDate },
      },
      _sum: { amount: true },
      _count: { _all: true },
    }),
    prisma.paymentRefund.groupBy({
      by: ["currency"],
      where: {
        organizationId: filters.organizationId,
        status: "SUCCEEDED",
        completedAt: { gte: filters.fromDate, lte: filters.toDate },
        ...(filters.currency ? { currency: filters.currency } : {}),
        payment: { is: { deletedAt: null } },
      },
      _sum: { amount: true },
      _count: { _all: true },
    }),
    prisma.payment.groupBy({
      by: ["status"],
      where: baseWhere,
      _count: { _all: true },
    }),
  ]);

  return {
    confirmedByCurrency,
    pendingByCurrency,
    failedByCurrency,
    succeededRefundsByCurrency,
    statusCounts,
  };
}

export async function fetchCommissionKpiRows(filters: DashboardQueryFilters) {
  const baseWhere: Prisma.PartnerCommissionWhereInput = {
    organizationId: filters.organizationId,
    ...(filters.currency ? { currency: filters.currency } : {}),
  };

  const [earnedByCurrency, statusCurrencyAgg] = await Promise.all([
    prisma.partnerCommission.groupBy({
      by: ["currency"],
      where: {
        ...baseWhere,
        status: { notIn: ["CANCELLED", "REJECTED"] },
        earnedAt: { gte: filters.fromDate, lte: filters.toDate },
      },
      _sum: { commissionAmount: true, paidAmount: true },
      _count: { _all: true },
    }),
    prisma.partnerCommission.groupBy({
      by: ["currency", "status"],
      where: {
        ...baseWhere,
        earnedAt: { gte: filters.fromDate, lte: filters.toDate },
      },
      _sum: { commissionAmount: true, paidAmount: true },
      _count: { _all: true },
    }),
  ]);

  return { earnedByCurrency, statusCurrencyAgg };
}

export async function fetchPayoutKpiRows(filters: DashboardQueryFilters) {
  const baseWhere: Prisma.PayoutWhereInput = {
    organizationId: filters.organizationId,
    ...(filters.currency ? { currency: filters.currency } : {}),
  };

  const [completedByCurrency, statusCurrencyAgg, totalCount] = await Promise.all([
    prisma.payout.groupBy({
      by: ["currency"],
      where: {
        ...baseWhere,
        status: "COMPLETED",
        completedAt: { gte: filters.fromDate, lte: filters.toDate },
      },
      _sum: { netAmount: true },
      _count: { _all: true },
    }),
    prisma.payout.groupBy({
      by: ["currency", "status"],
      where: {
        ...baseWhere,
        createdAt: { gte: filters.fromDate, lte: filters.toDate },
      },
      _sum: { netAmount: true },
      _count: { _all: true },
    }),
    prisma.payout.count({
      where: {
        ...baseWhere,
        createdAt: { gte: filters.fromDate, lte: filters.toDate },
      },
    }),
  ]);

  return { completedByCurrency, statusCurrencyAgg, totalCount };
}

export async function fetchPartnerKpiRows(organizationId: string) {
  const [statusCounts, partnersWithCommissionsRows] = await Promise.all([
    prisma.partner.groupBy({
      by: ["status"],
      where: { organizationId },
      _count: { _all: true },
    }),
    prisma.partnerCommission.findMany({
      where: { organizationId },
      distinct: ["partnerId"],
      select: { partnerId: true },
    }),
  ]);

  return {
    statusCounts,
    partnersWithCommissionsCount: partnersWithCommissionsRows.length,
  };
}
