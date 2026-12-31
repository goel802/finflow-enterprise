import type { OrganizationContext } from "../../common/types/express.js";
import { Prisma } from "../../generated/prisma/client.js";
import { prisma } from "../../infrastructure/database/prisma.js";
import {
  TenantResourceNotFoundError,
  createTenantScope,
} from "../../infrastructure/database/tenant-scope.js";
import type {
  ListPaymentsQuery,
  PaymentSummaryQuery,
} from "./payments.schemas.js";

const Decimal = Prisma.Decimal;
const ZERO = new Decimal(0);

function formatCustomerDisplayName(customer: {
  customerType: string;
  firstName: string | null;
  lastName: string | null;
  businessName: string | null;
}): string {
  if (customer.customerType === "BUSINESS" && customer.businessName) {
    return customer.businessName;
  }
  const full = [customer.firstName, customer.lastName]
    .filter((v): v is string => Boolean(v && v.trim()))
    .join(" ");
  return full || customer.businessName || "Unknown Customer";
}

export async function listPayments(
  ctx: OrganizationContext,
  query: ListPaymentsQuery,
) {
  const scope = createTenantScope(ctx);
  const where: Prisma.PaymentWhereInput = {
    organizationId: scope.organizationId,
    deletedAt: null,
  };

  if (query.status) {
    where.status = query.status;
  }
  if (query.paymentMethod) {
    where.paymentMethod = query.paymentMethod;
  }
  if (query.paymentSource) {
    where.paymentSource = query.paymentSource;
  }
  if (query.customerId) {
    where.customerId = query.customerId;
  }
  if (query.currency) {
    where.currency = query.currency;
  }
  if (query.invoiceId) {
    where.allocations = {
      some: {
        organizationId: scope.organizationId,
        invoiceId: query.invoiceId,
        isActive: true,
      },
    };
  }
  if (query.startDate || query.endDate) {
    where.paymentDate = {
      ...(query.startDate ? { gte: new Date(query.startDate) } : {}),
      ...(query.endDate ? { lte: new Date(query.endDate) } : {}),
    };
  }
  if (query.minAmount || query.maxAmount) {
    where.amount = {
      ...(query.minAmount ? { gte: new Decimal(query.minAmount) } : {}),
      ...(query.maxAmount ? { lte: new Decimal(query.maxAmount) } : {}),
    };
  }
  if (query.search && query.search.length > 0) {
    where.OR = [
      { paymentNumber: { contains: query.search, mode: "insensitive" } },
      { paymentReference: { contains: query.search, mode: "insensitive" } },
      { transactionReference: { contains: query.search, mode: "insensitive" } },
      {
        customer: {
          is: {
            organizationId: scope.organizationId,
            OR: [
              { customerCode: { contains: query.search, mode: "insensitive" } },
              { businessName: { contains: query.search, mode: "insensitive" } },
              { firstName: { contains: query.search, mode: "insensitive" } },
              { lastName: { contains: query.search, mode: "insensitive" } },
              { email: { contains: query.search, mode: "insensitive" } },
            ],
          },
        },
      },
    ];
  }

  const skip = (query.page - 1) * query.limit;
  const orderBy: Prisma.PaymentOrderByWithRelationInput[] = [
    { [query.sortBy]: query.sortOrder },
    { id: query.sortOrder },
  ];

  const [rows, total] = await Promise.all([
    prisma.payment.findMany({
      where,
      skip,
      take: query.limit,
      orderBy,
      select: {
        id: true,
        version: true,
        paymentNumber: true,
        paymentReference: true,
        status: true,
        currency: true,
        amount: true,
        allocatedAmount: true,
        unallocatedAmount: true,
        refundedAmount: true,
        paymentMethod: true,
        paymentSource: true,
        paymentDate: true,
        receivedAt: true,
        transactionReference: true,
        createdAt: true,
        updatedAt: true,
        customer: {
          select: {
            id: true,
            customerCode: true,
            customerType: true,
            firstName: true,
            lastName: true,
            businessName: true,
          },
        },
      },
    }),
    prisma.payment.count({ where }),
  ]);

  return {
    items: rows.map((row) => ({
      id: row.id,
      version: row.version,
      paymentNumber: row.paymentNumber,
      paymentReference: row.paymentReference,
      status: row.status,
      currency: row.currency,
      amount: row.amount.toFixed(4),
      allocatedAmount: row.allocatedAmount.toFixed(4),
      unallocatedAmount: row.unallocatedAmount.toFixed(4),
      refundedAmount: row.refundedAmount.toFixed(4),
      paymentMethod: row.paymentMethod,
      paymentSource: row.paymentSource,
      paymentDate: row.paymentDate,
      receivedAt: row.receivedAt,
      transactionReference: row.transactionReference,
      customer: {
        id: row.customer.id,
        customerCode: row.customer.customerCode,
        customerType: row.customer.customerType,
        displayName: formatCustomerDisplayName(row.customer),
      },
      createdAt: row.createdAt,
      updatedAt: row.updatedAt,
    })),
    pagination: {
      page: query.page,
      limit: query.limit,
      total,
      totalPages: total === 0 ? 0 : Math.ceil(total / query.limit),
    },
  };
}

export async function getPaymentById(
  ctx: OrganizationContext,
  paymentId: string,
) {
  const scope = createTenantScope(ctx);

  const payment = await prisma.payment.findFirst({
    where: {
      id: paymentId,
      organizationId: scope.organizationId,
      deletedAt: null,
    },
    select: {
      id: true,
      version: true,
      paymentNumber: true,
      paymentReference: true,
      status: true,
      currency: true,
      amount: true,
      allocatedAmount: true,
      unallocatedAmount: true,
      refundedAmount: true,
      paymentMethod: true,
      paymentSource: true,
      paymentDate: true,
      receivedAt: true,
      transactionReference: true,
      providerName: true,
      providerReference: true,
      failureReason: true,
      notes: true,
      createdById: true,
      updatedById: true,
      createdAt: true,
      updatedAt: true,
      customer: {
        select: {
          id: true,
          customerCode: true,
          customerType: true,
          firstName: true,
          lastName: true,
          businessName: true,
          email: true,
        },
      },
      allocations: {
        orderBy: { createdAt: "asc" },
        select: {
          id: true,
          invoiceId: true,
          allocatedAmount: true,
          currency: true,
          allocationDate: true,
          isActive: true,
          reversedAt: true,
          reversalReason: true,
          invoice: {
            select: {
              id: true,
              invoiceNumber: true,
              invoiceReference: true,
              status: true,
            },
          },
        },
      },
      statusHistory: {
        orderBy: { createdAt: "asc" },
        select: {
          id: true,
          previousStatus: true,
          newStatus: true,
          reason: true,
          comments: true,
          changedById: true,
          createdAt: true,
        },
      },
      activities: {
        orderBy: { createdAt: "asc" },
        select: {
          id: true,
          activityType: true,
          description: true,
          metadata: true,
          actorId: true,
          createdAt: true,
        },
      },
      refunds: {
        orderBy: { createdAt: "asc" },
        select: {
          id: true,
          refundReference: true,
          amount: true,
          currency: true,
          reason: true,
          status: true,
          completedAt: true,
          createdAt: true,
        },
      },
    },
  });

  if (!payment) {
    throw new TenantResourceNotFoundError("Payment not found");
  }

  return {
    id: payment.id,
    version: payment.version,
    paymentNumber: payment.paymentNumber,
    paymentReference: payment.paymentReference,
    status: payment.status,
    currency: payment.currency,
    amount: payment.amount.toFixed(4),
    allocatedAmount: payment.allocatedAmount.toFixed(4),
    unallocatedAmount: payment.unallocatedAmount.toFixed(4),
    refundedAmount: payment.refundedAmount.toFixed(4),
    paymentMethod: payment.paymentMethod,
    paymentSource: payment.paymentSource,
    paymentDate: payment.paymentDate,
    receivedAt: payment.receivedAt,
    transactionReference: payment.transactionReference,
    providerName: payment.providerName,
    providerReference: payment.providerReference,
    failureReason: payment.failureReason,
    notes: payment.notes,
    customer: {
      id: payment.customer.id,
      customerCode: payment.customer.customerCode,
      customerType: payment.customer.customerType,
      displayName: formatCustomerDisplayName(payment.customer),
      email: payment.customer.email,
    },
    allocations: payment.allocations.map((a) => ({
      id: a.id,
      invoiceId: a.invoiceId,
      invoiceNumber: a.invoice.invoiceNumber,
      invoiceReference: a.invoice.invoiceReference,
      invoiceStatus: a.invoice.status,
      allocatedAmount: a.allocatedAmount.toFixed(4),
      currency: a.currency,
      allocationDate: a.allocationDate,
      isActive: a.isActive,
      reversedAt: a.reversedAt,
      reversalReason: a.reversalReason,
    })),
    statusHistory: payment.statusHistory,
    activities: payment.activities,
    refunds: payment.refunds.map((r) => ({
      id: r.id,
      refundReference: r.refundReference,
      amount: r.amount.toFixed(4),
      currency: r.currency,
      reason: r.reason,
      status: r.status,
      completedAt: r.completedAt,
      createdAt: r.createdAt,
    })),
    createdById: payment.createdById,
    updatedById: payment.updatedById,
    createdAt: payment.createdAt,
    updatedAt: payment.updatedAt,
  };
}

export async function getPaymentSummary(
  ctx: OrganizationContext,
  query: PaymentSummaryQuery,
) {
  const scope = createTenantScope(ctx);
  const where: Prisma.PaymentWhereInput = {
    organizationId: scope.organizationId,
    deletedAt: null,
  };

  if (query.currency) {
    where.currency = query.currency;
  }
  if (query.customerId) {
    where.customerId = query.customerId;
  }
  if (query.startDate || query.endDate) {
    where.paymentDate = {
      ...(query.startDate ? { gte: new Date(query.startDate) } : {}),
      ...(query.endDate ? { lte: new Date(query.endDate) } : {}),
    };
  }

  const [statusGroups, confirmedGroups, pendingGroups, failedGroups, refundGroups] =
    await Promise.all([
      prisma.payment.groupBy({
        by: ["status"],
        where,
        _count: { _all: true },
      }),
      // Aggregated directly on payments table so multiple allocations never duplicate amounts
      prisma.payment.groupBy({
        by: ["currency"],
        where: {
          ...where,
          status: { in: ["SUCCEEDED", "PARTIALLY_REFUNDED", "REFUNDED"] },
        },
        _sum: { amount: true },
      }),
      prisma.payment.groupBy({
        by: ["currency"],
        where: {
          ...where,
          status: { in: ["PENDING", "PROCESSING"] },
        },
        _sum: { amount: true },
      }),
      prisma.payment.groupBy({
        by: ["currency"],
        where: {
          ...where,
          status: "FAILED",
        },
        _sum: { amount: true },
      }),
      prisma.paymentRefund.groupBy({
        by: ["currency"],
        where: {
          organizationId: scope.organizationId,
          status: "SUCCEEDED",
          ...(query.currency ? { currency: query.currency } : {}),
          payment: {
            is: {
              deletedAt: null,
              ...(query.customerId ? { customerId: query.customerId } : {}),
              ...(query.startDate || query.endDate
                ? {
                    paymentDate: {
                      ...(query.startDate
                        ? { gte: new Date(query.startDate) }
                        : {}),
                      ...(query.endDate ? { lte: new Date(query.endDate) } : {}),
                    },
                  }
                : {}),
            },
          },
        },
        _sum: { amount: true },
      }),
    ]);

  const statusCounts = {
    pending: 0,
    processing: 0,
    succeeded: 0,
    failed: 0,
    cancelled: 0,
    partiallyRefunded: 0,
    refunded: 0,
  };

  let totalPayments = 0;
  for (const group of statusGroups) {
    const c = group._count._all;
    totalPayments += c;
    switch (group.status) {
      case "PENDING":
        statusCounts.pending = c;
        break;
      case "PROCESSING":
        statusCounts.processing = c;
        break;
      case "SUCCEEDED":
        statusCounts.succeeded = c;
        break;
      case "FAILED":
        statusCounts.failed = c;
        break;
      case "CANCELLED":
        statusCounts.cancelled = c;
        break;
      case "PARTIALLY_REFUNDED":
        statusCounts.partiallyRefunded = c;
        break;
      case "REFUNDED":
        statusCounts.refunded = c;
        break;
    }
  }

  const currencies = new Set<string>();
  const confirmedMap = new Map<string, Prisma.Decimal>();
  const pendingMap = new Map<string, Prisma.Decimal>();
  const failedMap = new Map<string, Prisma.Decimal>();
  const refundMap = new Map<string, Prisma.Decimal>();

  for (const g of confirmedGroups) {
    currencies.add(g.currency);
    confirmedMap.set(g.currency, g._sum.amount ?? ZERO);
  }
  for (const g of pendingGroups) {
    currencies.add(g.currency);
    pendingMap.set(g.currency, g._sum.amount ?? ZERO);
  }
  for (const g of failedGroups) {
    currencies.add(g.currency);
    failedMap.set(g.currency, g._sum.amount ?? ZERO);
  }
  for (const g of refundGroups) {
    currencies.add(g.currency);
    refundMap.set(g.currency, g._sum.amount ?? ZERO);
  }

  const amountsByCurrency = Array.from(currencies)
    .sort()
    .map((currency) => {
      const confirmed = confirmedMap.get(currency) ?? ZERO;
      const pending = pendingMap.get(currency) ?? ZERO;
      const failed = failedMap.get(currency) ?? ZERO;
      const refunded = refundMap.get(currency) ?? ZERO;
      const netConfirmed = confirmed.sub(refunded);

      return {
        currency,
        confirmedAmount: confirmed.toFixed(4),
        pendingAmount: pending.toFixed(4),
        failedAmount: failed.toFixed(4),
        refundedAmount: refunded.toFixed(4),
        netConfirmedAmount: netConfirmed.toFixed(4),
      };
    });

  return {
    totalPayments,
    statusCounts,
    amountsByCurrency,
  };
}
