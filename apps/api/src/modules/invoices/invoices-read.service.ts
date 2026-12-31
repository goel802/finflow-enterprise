import type { OrganizationContext } from "../../common/types/express.js";
import { Prisma } from "../../generated/prisma/client.js";
import { prisma } from "../../infrastructure/database/prisma.js";
import {
  TenantResourceNotFoundError,
  createTenantScope,
} from "../../infrastructure/database/tenant-scope.js";
import type {
  ApprovalQueueQuery,
  InvoiceSummaryQuery,
  ListInvoicesQuery,
} from "./invoices.schemas.js";

const Decimal = Prisma.Decimal;
const ZERO = new Decimal(0);

function computeIsOverdue(
  status: string,
  dueDate: Date | null,
  balanceDue: Prisma.Decimal,
  now: Date,
): boolean {
  if (status !== "ISSUED" && status !== "PARTIALLY_PAID") {
    return false;
  }
  if (!dueDate) {
    return false;
  }
  return dueDate.getTime() < now.getTime() && balanceDue.gt(ZERO);
}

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

export async function listInvoices(
  ctx: OrganizationContext,
  query: ListInvoicesQuery,
) {
  const scope = createTenantScope(ctx);
  const now = new Date();
  const andConditions: Prisma.InvoiceWhereInput[] = [];

  const where: Prisma.InvoiceWhereInput = {
    organizationId: scope.organizationId,
    deletedAt: null,
  };

  if (query.status) {
    where.status = query.status;
  }
  if (query.customerId) {
    where.customerId = query.customerId;
  }
  if (query.currency) {
    where.currency = query.currency;
  }

  if (query.issueDateFrom || query.issueDateTo) {
    where.issueDate = {
      ...(query.issueDateFrom ? { gte: new Date(query.issueDateFrom) } : {}),
      ...(query.issueDateTo ? { lte: new Date(query.issueDateTo) } : {}),
    };
  }

  if (query.dueDateFrom || query.dueDateTo) {
    where.dueDate = {
      ...(query.dueDateFrom ? { gte: new Date(query.dueDateFrom) } : {}),
      ...(query.dueDateTo ? { lte: new Date(query.dueDateTo) } : {}),
    };
  }

  if (query.minAmount || query.maxAmount) {
    where.totalAmount = {
      ...(query.minAmount ? { gte: new Decimal(query.minAmount) } : {}),
      ...(query.maxAmount ? { lte: new Decimal(query.maxAmount) } : {}),
    };
  }

  if (query.overdue === true) {
    andConditions.push({
      status: { in: ["ISSUED", "PARTIALLY_PAID"] },
      dueDate: { lt: now },
      balanceDue: { gt: ZERO },
    });
  } else if (query.overdue === false) {
    andConditions.push({
      NOT: {
        status: { in: ["ISSUED", "PARTIALLY_PAID"] },
        dueDate: { lt: now },
        balanceDue: { gt: ZERO },
      },
    });
  }

  if (query.search && query.search.length > 0) {
    andConditions.push({
      OR: [
        { invoiceNumber: { contains: query.search, mode: "insensitive" } },
        { invoiceReference: { contains: query.search, mode: "insensitive" } },
        {
          customer: {
            is: {
              organizationId: scope.organizationId,
              OR: [
                { customerCode: { contains: query.search, mode: "insensitive" } },
                { businessName: { contains: query.search, mode: "insensitive" } },
                { firstName: { contains: query.search, mode: "insensitive" } },
                { lastName: { contains: query.search, mode: "insensitive" } },
              ],
            },
          },
        },
      ],
    });
  }

  if (andConditions.length > 0) {
    where.AND = andConditions;
  }

  const skip = (query.page - 1) * query.limit;
  const orderBy: Prisma.InvoiceOrderByWithRelationInput[] = [
    { [query.sortBy]: query.sortOrder },
    { id: query.sortOrder },
  ];

  const [rows, total] = await Promise.all([
    prisma.invoice.findMany({
      where,
      skip,
      take: query.limit,
      orderBy,
      select: {
        id: true,
        invoiceNumber: true,
        invoiceReference: true,
        status: true,
        currency: true,
        issueDate: true,
        dueDate: true,
        subtotal: true,
        discountTotal: true,
        taxableAmount: true,
        taxTotal: true,
        totalAmount: true,
        amountPaid: true,
        balanceDue: true,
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
    prisma.invoice.count({ where }),
  ]);

  const items = rows.map((row) => ({
    id: row.id,
    invoiceNumber: row.invoiceNumber,
    invoiceReference: row.invoiceReference,
    status: row.status,
    isOverdue: computeIsOverdue(row.status, row.dueDate, row.balanceDue, now),
    currency: row.currency,
    issueDate: row.issueDate,
    dueDate: row.dueDate,
    subtotal: row.subtotal.toFixed(4),
    discountTotal: row.discountTotal.toFixed(4),
    taxableAmount: row.taxableAmount.toFixed(4),
    taxTotal: row.taxTotal.toFixed(4),
    totalAmount: row.totalAmount.toFixed(4),
    amountPaid: row.amountPaid.toFixed(4),
    balanceDue: row.balanceDue.toFixed(4),
    customer: {
      id: row.customer.id,
      customerCode: row.customer.customerCode,
      customerType: row.customer.customerType,
      displayName: formatCustomerDisplayName(row.customer),
    },
    createdAt: row.createdAt,
    updatedAt: row.updatedAt,
  }));

  return {
    items,
    pagination: {
      page: query.page,
      limit: query.limit,
      total,
      totalPages: total === 0 ? 0 : Math.ceil(total / query.limit),
    },
  };
}

export async function getInvoiceById(
  ctx: OrganizationContext,
  invoiceId: string,
) {
  const scope = createTenantScope(ctx);
  const now = new Date();

  const invoice = await prisma.invoice.findFirst({
    where: {
      id: invoiceId,
      organizationId: scope.organizationId,
      deletedAt: null,
    },
    include: {
      customer: {
        select: {
          id: true,
          customerCode: true,
          customerType: true,
          firstName: true,
          lastName: true,
          businessName: true,
          email: true,
          taxId: true,
        },
      },
      items: {
        orderBy: { lineNumber: "asc" },
        include: {
          taxes: {
            orderBy: { createdAt: "asc" },
          },
        },
      },
      discounts: {
        orderBy: { createdAt: "asc" },
      },
      taxes: {
        where: { invoiceItemId: null },
        orderBy: { createdAt: "asc" },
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
    },
  });

  if (!invoice) {
    throw new TenantResourceNotFoundError("Invoice not found");
  }

  return {
    id: invoice.id,
    version: invoice.version,
    invoiceNumber: invoice.invoiceNumber,
    invoiceReference: invoice.invoiceReference,
    status: invoice.status,
    isOverdue: computeIsOverdue(
      invoice.status,
      invoice.dueDate,
      invoice.balanceDue,
      now,
    ),
    currency: invoice.currency,
    issueDate: invoice.issueDate,
    dueDate: invoice.dueDate,
    supplyDate: invoice.supplyDate,
    placeOfSupply: invoice.placeOfSupply,
    subtotal: invoice.subtotal.toFixed(4),
    discountTotal: invoice.discountTotal.toFixed(4),
    taxableAmount: invoice.taxableAmount.toFixed(4),
    taxTotal: invoice.taxTotal.toFixed(4),
    totalAmount: invoice.totalAmount.toFixed(4),
    amountPaid: invoice.amountPaid.toFixed(4),
    balanceDue: invoice.balanceDue.toFixed(4),
    notes: invoice.notes,
    termsAndConditions: invoice.termsAndConditions,
    customer: {
      ...invoice.customer,
      displayName: formatCustomerDisplayName(invoice.customer),
    },
    customerSnapshot: invoice.customerSnapshot,
    billingAddressSnapshot: invoice.billingAddressSnapshot,
    shippingAddressSnapshot: invoice.shippingAddressSnapshot,
    items: invoice.items.map((item) => ({
      id: item.id,
      lineNumber: item.lineNumber,
      itemType: item.itemType,
      itemCode: item.itemCode,
      description: item.description,
      quantity: item.quantity.toFixed(4),
      unitOfMeasure: item.unitOfMeasure,
      unitPrice: item.unitPrice.toFixed(4),
      grossAmount: item.grossAmount.toFixed(4),
      discountType: item.discountType,
      discountValue: item.discountValue ? item.discountValue.toFixed(4) : null,
      discountAmount: item.discountAmount.toFixed(4),
      taxableAmount: item.taxableAmount.toFixed(4),
      taxRate: item.taxRate.toFixed(4),
      taxAmount: item.taxAmount.toFixed(4),
      lineTotal: item.lineTotal.toFixed(4),
      taxes: item.taxes.map((t) => ({
        id: t.id,
        taxName: t.taxName,
        taxCode: t.taxCode,
        taxType: t.taxType,
        taxRate: t.taxRate.toFixed(4),
        taxableAmount: t.taxableAmount.toFixed(4),
        taxAmount: t.taxAmount.toFixed(4),
      })),
    })),
    invoiceTaxes: invoice.taxes.map((t) => ({
      id: t.id,
      taxName: t.taxName,
      taxCode: t.taxCode,
      taxType: t.taxType,
      taxRate: t.taxRate.toFixed(4),
      taxableAmount: t.taxableAmount.toFixed(4),
      taxAmount: t.taxAmount.toFixed(4),
    })),
    discounts: invoice.discounts.map((d) => ({
      id: d.id,
      invoiceItemId: d.invoiceItemId,
      discountName: d.discountName,
      discountType: d.discountType,
      discountValue: d.discountValue.toFixed(4),
      discountAmount: d.discountAmount.toFixed(4),
    })),
    createdById: invoice.createdById,
    updatedById: invoice.updatedById,
    statusHistory: invoice.statusHistory,
    activities: invoice.activities,
    createdAt: invoice.createdAt,
    updatedAt: invoice.updatedAt,
  };
}

export async function getInvoiceSummary(
  ctx: OrganizationContext,
  query: InvoiceSummaryQuery,
) {
  const scope = createTenantScope(ctx);
  const now = new Date();

  const where: Prisma.InvoiceWhereInput = {
    organizationId: scope.organizationId,
    deletedAt: null,
  };

  if (query.currency) {
    where.currency = query.currency;
  }
  if (query.customerId) {
    where.customerId = query.customerId;
  }
  if (query.issueDateFrom || query.issueDateTo) {
    where.issueDate = {
      ...(query.issueDateFrom ? { gte: new Date(query.issueDateFrom) } : {}),
      ...(query.issueDateTo ? { lte: new Date(query.issueDateTo) } : {}),
    };
  }

  const [statusGroups, overdueCount, currencyGroups] = await Promise.all([
    prisma.invoice.groupBy({
      by: ["status"],
      where,
      _count: { _all: true },
    }),
    prisma.invoice.count({
      where: {
        ...where,
        status: { in: ["ISSUED", "PARTIALLY_PAID"] },
        dueDate: { lt: now },
        balanceDue: { gt: ZERO },
      },
    }),
    // Only active/issued revenue statuses contribute to invoiced/paid/outstanding totals
    prisma.invoice.groupBy({
      by: ["currency"],
      where: {
        ...where,
        status: { in: ["ISSUED", "PARTIALLY_PAID", "PAID"] },
      },
      _count: { _all: true },
      _sum: {
        totalAmount: true,
        amountPaid: true,
        balanceDue: true,
      },
      orderBy: { currency: "asc" },
    }),
  ]);

  const counts = {
    total: 0,
    draft: 0,
    pendingApproval: 0,
    approved: 0,
    rejected: 0,
    issued: 0,
    partiallyPaid: 0,
    paid: 0,
    overdue: overdueCount,
    cancelled: 0,
    void: 0,
  };

  for (const group of statusGroups) {
    const count = group._count._all;
    counts.total += count;
    switch (group.status) {
      case "DRAFT":
        counts.draft = count;
        break;
      case "PENDING_APPROVAL":
        counts.pendingApproval = count;
        break;
      case "APPROVED":
        counts.approved = count;
        break;
      case "REJECTED":
        counts.rejected = count;
        break;
      case "ISSUED":
        counts.issued = count;
        break;
      case "PARTIALLY_PAID":
        counts.partiallyPaid = count;
        break;
      case "PAID":
        counts.paid = count;
        break;
      case "CANCELLED":
        counts.cancelled = count;
        break;
      case "VOID":
        counts.void = count;
        break;
    }
  }

  const totalsByCurrency = currencyGroups.map((g) => ({
    currency: g.currency,
    invoiceCount: g._count._all,
    totalInvoicedAmount: (g._sum.totalAmount ?? ZERO).toFixed(4),
    totalPaidAmount: (g._sum.amountPaid ?? ZERO).toFixed(4),
    totalOutstandingAmount: (g._sum.balanceDue ?? ZERO).toFixed(4),
  }));

  return {
    counts,
    totalsByCurrency,
  };
}

export async function getInvoiceApprovalQueue(
  ctx: OrganizationContext,
  query: ApprovalQueueQuery,
) {
  const scope = createTenantScope(ctx);
  const where: Prisma.InvoiceWhereInput = {
    organizationId: scope.organizationId,
    deletedAt: null,
    status: "PENDING_APPROVAL",
  };

  if (query.currency) {
    where.currency = query.currency;
  }
  if (query.submittedById) {
    where.submittedById = query.submittedById;
  }
  if (query.submittedDateFrom || query.submittedDateTo) {
    where.submittedAt = {
      ...(query.submittedDateFrom
        ? { gte: new Date(query.submittedDateFrom) }
        : {}),
      ...(query.submittedDateTo ? { lte: new Date(query.submittedDateTo) } : {}),
    };
  }
  if (query.minAmount || query.maxAmount) {
    where.totalAmount = {
      ...(query.minAmount ? { gte: new Decimal(query.minAmount) } : {}),
      ...(query.maxAmount ? { lte: new Decimal(query.maxAmount) } : {}),
    };
  }
  if (query.search && query.search.length > 0) {
    where.OR = [
      { invoiceNumber: { contains: query.search, mode: "insensitive" } },
      { invoiceReference: { contains: query.search, mode: "insensitive" } },
      {
        customer: {
          is: {
            organizationId: scope.organizationId,
            OR: [
              { customerCode: { contains: query.search, mode: "insensitive" } },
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
  const orderBy: Prisma.InvoiceOrderByWithRelationInput[] = [
    { [query.sortBy]: query.sortOrder },
    { id: query.sortOrder },
  ];

  const [rows, total] = await Promise.all([
    prisma.invoice.findMany({
      where,
      skip,
      take: query.limit,
      orderBy,
      select: {
        id: true,
        version: true,
        invoiceReference: true,
        invoiceNumber: true,
        status: true,
        currency: true,
        totalAmount: true,
        issueDate: true,
        dueDate: true,
        submittedAt: true,
        submittedById: true,
        createdAt: true,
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
    prisma.invoice.count({ where }),
  ]);

  return {
    items: rows.map((row) => ({
      id: row.id,
      version: row.version,
      invoiceReference: row.invoiceReference,
      invoiceNumber: row.invoiceNumber,
      status: row.status,
      currency: row.currency,
      totalAmount: row.totalAmount.toFixed(4),
      issueDate: row.issueDate,
      dueDate: row.dueDate,
      submittedAt: row.submittedAt,
      submittedById: row.submittedById,
      customer: {
        id: row.customer.id,
        customerCode: row.customer.customerCode,
        customerType: row.customer.customerType,
        displayName: formatCustomerDisplayName(row.customer),
      },
      createdAt: row.createdAt,
    })),
    pagination: {
      page: query.page,
      limit: query.limit,
      total,
      totalPages: total === 0 ? 0 : Math.ceil(total / query.limit),
    },
  };
}
