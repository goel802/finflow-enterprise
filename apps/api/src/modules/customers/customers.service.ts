import type { OrganizationContext } from "../../common/types/express.js";
import type { Prisma } from "../../generated/prisma/client.js";
import {
  CustomerActivityType,
  CustomerAddressType,
  CustomerStatus,
  CustomerType,
} from "../../generated/prisma/enums.js";
import { prisma } from "../../infrastructure/database/prisma.js";
import {
  TenantResourceNotFoundError,
  createTenantScope,
} from "../../infrastructure/database/tenant-scope.js";
import type {
  CreateCustomerInput,
  ListCustomersQuery,
  UpdateCustomerInput,
  UpdateCustomerStatusInput,
} from "./customers.schemas.js";

const CUSTOMER_CODE_PREFIX = "CUS-";
const CUSTOMER_CODE_PAD = 6;
const MAX_CODE_GENERATION_ATTEMPTS = 5;

export class CustomerCodeConflictError extends Error {
  public readonly statusCode = 409;

  constructor(
    message = "Unable to allocate a unique customer code after multiple attempts",
  ) {
    super(message);
    this.name = "CustomerCodeConflictError";
  }
}

export class CustomerValidationError extends Error {
  public readonly statusCode = 400;

  constructor(message: string) {
    super(message);
    this.name = "CustomerValidationError";
  }
}

export class CustomerConflictError extends Error {
  public readonly statusCode = 409;

  constructor(message: string) {
    super(message);
    this.name = "CustomerConflictError";
  }
}

export interface SafeCustomerAddress {
  id: string;
  addressType: CustomerAddressType;
  addressLine1: string;
  addressLine2: string | null;
  city: string;
  state: string | null;
  postalCode: string | null;
  country: string;
  isDefault: boolean;
}

export interface SafeCustomerContact {
  id: string;
  firstName: string;
  lastName: string;
  email: string | null;
  phone: string | null;
  designation: string | null;
  isPrimary: boolean;
}

export interface SafeCustomerResponse {
  id: string;
  customerCode: string;
  customerType: CustomerType;
  firstName: string | null;
  lastName: string | null;
  businessName: string | null;
  email: string | null;
  phone: string | null;
  status: CustomerStatus;
  notes: string | null;
  addresses: SafeCustomerAddress[];
  contacts: SafeCustomerContact[];
  createdAt: Date;
  updatedAt: Date;
}

export function formatCustomerCode(sequenceNumber: number): string {
  return `${CUSTOMER_CODE_PREFIX}${String(sequenceNumber).padStart(CUSTOMER_CODE_PAD, "0")}`;
}

export function parseCustomerCodeSequence(code: string): number {
  if (!code.startsWith(CUSTOMER_CODE_PREFIX)) {
    return 0;
  }
  const numericPart = code.slice(CUSTOMER_CODE_PREFIX.length);
  if (!/^\d+$/.test(numericPart)) {
    return 0;
  }
  const parsed = Number.parseInt(numericPart, 10);
  return Number.isSafeInteger(parsed) && parsed > 0 ? parsed : 0;
}

function isCustomerCodeUniqueViolation(error: unknown): boolean {
  if (typeof error !== "object" || error === null) {
    return false;
  }
  const prismaErr = error as {
    code?: string;
    meta?: { target?: unknown };
  };
  if (prismaErr.code !== "P2002") {
    return false;
  }
  const target = prismaErr.meta?.target;
  if (Array.isArray(target)) {
    return target.includes("customerCode");
  }
  return true;
}

async function resolveNextCustomerSequence(
  tx: Prisma.TransactionClient,
  organizationId: string,
): Promise<number> {
  // Serialize code allocation per organization within PostgreSQL transaction
  await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${`customer_code:${organizationId}`}))`;

  const latest = await tx.customer.findFirst({
    where: {
      organizationId,
      customerCode: { startsWith: CUSTOMER_CODE_PREFIX },
    },
    orderBy: { customerCode: "desc" },
    select: { customerCode: true },
  });

  if (!latest) {
    return 1;
  }
  return parseCustomerCodeSequence(latest.customerCode) + 1;
}

export interface CreateCustomerDependencies {
  allocateCustomerCode?: (
    tx: Prisma.TransactionClient,
    organizationId: string,
    attemptOffset: number,
  ) => Promise<string>;
}

/**
 * Creates a customer, optional addresses, optional contacts, and a CUSTOMER_CREATED
 * activity record atomically within a single Prisma transaction.
 * Always derives organizationId and createdBy from the validated OrganizationContext.
 */
export async function createCustomer(
  ctx: OrganizationContext,
  input: CreateCustomerInput,
  deps?: CreateCustomerDependencies,
): Promise<SafeCustomerResponse> {
  const tenant = createTenantScope(ctx);

  for (let attempt = 0; attempt < MAX_CODE_GENERATION_ATTEMPTS; attempt += 1) {
    try {
      return await prisma.$transaction(async (tx) => {
        const customerCode = deps?.allocateCustomerCode
          ? await deps.allocateCustomerCode(tx, tenant.organizationId, attempt)
          : formatCustomerCode(
              (await resolveNextCustomerSequence(tx, tenant.organizationId)) +
                attempt,
            );

        const customer = await tx.customer.create({
          data: tenant.createData({
            customerCode,
            customerType: input.customerType,
            firstName:
              input.customerType === "INDIVIDUAL"
                ? (input.firstName ?? null)
                : null,
            lastName:
              input.customerType === "INDIVIDUAL"
                ? (input.lastName ?? null)
                : null,
            businessName:
              input.customerType === "BUSINESS"
                ? (input.businessName ?? null)
                : null,
            email: input.email ?? null,
            phone: input.phone ?? null,
            taxId: input.taxId ?? null,
            status: "ACTIVE" as const,
            notes: input.notes ?? null,
            createdBy: ctx.userId,
            updatedBy: ctx.userId,
          }),
          select: {
            id: true,
            customerCode: true,
            customerType: true,
            firstName: true,
            lastName: true,
            businessName: true,
            email: true,
            phone: true,
            status: true,
            notes: true,
            createdAt: true,
            updatedAt: true,
          },
        });

        const addresses: SafeCustomerAddress[] = [];
        for (const addr of input.addresses) {
          const createdAddr = await tx.customerAddress.create({
            data: tenant.createData({
              customerId: customer.id,
              addressType: addr.addressType,
              addressLine1: addr.addressLine1,
              addressLine2: addr.addressLine2 ?? null,
              city: addr.city,
              state: addr.state ?? null,
              postalCode: addr.postalCode ?? null,
              country: addr.country,
              isDefault: addr.isDefault,
            }),
            select: {
              id: true,
              addressType: true,
              addressLine1: true,
              addressLine2: true,
              city: true,
              state: true,
              postalCode: true,
              country: true,
              isDefault: true,
            },
          });
          addresses.push(createdAddr);
        }

        const contacts: SafeCustomerContact[] = [];
        for (const contact of input.contacts) {
          const createdContact = await tx.customerContact.create({
            data: tenant.createData({
              customerId: customer.id,
              firstName: contact.firstName,
              lastName: contact.lastName,
              email: contact.email ?? null,
              phone: contact.phone ?? null,
              designation: contact.designation ?? null,
              isPrimary: contact.isPrimary,
            }),
            select: {
              id: true,
              firstName: true,
              lastName: true,
              email: true,
              phone: true,
              designation: true,
              isPrimary: true,
            },
          });
          contacts.push(createdContact);
        }

        const displayName =
          customer.customerType === "BUSINESS"
            ? (customer.businessName ?? customer.customerCode)
            : [customer.firstName, customer.lastName]
                .filter(Boolean)
                .join(" ") || customer.customerCode;

        await tx.customerActivity.create({
          data: tenant.createData({
            customerId: customer.id,
            actorUserId: ctx.userId,
            activityType: "CUSTOMER_CREATED" as const,
            description: `Created ${customer.customerType.toLowerCase()} customer ${customer.customerCode} (${displayName}).`,
            metadata: {
              customerCode: customer.customerCode,
              customerType: customer.customerType,
              addressCount: addresses.length,
              contactCount: contacts.length,
            },
          }),
        });

        return {
          ...customer,
          addresses,
          contacts,
        };
      });
    } catch (error) {
      if (isCustomerCodeUniqueViolation(error)) {
        continue;
      }
      throw error;
    }
  }

  throw new CustomerCodeConflictError();
}

export interface CustomerListItem {
  id: string;
  customerCode: string;
  customerType: CustomerType;
  firstName: string | null;
  lastName: string | null;
  businessName: string | null;
  email: string | null;
  phone: string | null;
  status: CustomerStatus;
  createdAt: Date;
  updatedAt: Date;
}

export interface CustomerPaginationMetadata {
  page: number;
  limit: number;
  totalItems: number;
  totalPages: number;
  hasNextPage: boolean;
  hasPreviousPage: boolean;
}

export interface ListCustomersResult {
  customers: CustomerListItem[];
  pagination: CustomerPaginationMetadata;
}

function buildCustomerOrderBy(
  sortBy: ListCustomersQuery["sortBy"],
  sortOrder: ListCustomersQuery["sortOrder"],
): Prisma.CustomerOrderByWithRelationInput[] {
  const tieBreaker: Prisma.CustomerOrderByWithRelationInput = { id: "asc" };

  switch (sortBy) {
    case "updatedAt":
      return [{ updatedAt: sortOrder }, tieBreaker];
    case "customerCode":
      return [{ customerCode: sortOrder }, tieBreaker];
    case "firstName":
      return [{ firstName: sortOrder }, tieBreaker];
    case "businessName":
      return [{ businessName: sortOrder }, tieBreaker];
    case "createdAt":
    default:
      return [{ createdAt: sortOrder }, tieBreaker];
  }
}

/**
 * Lists customers strictly scoped to the validated OrganizationContext with
 * database-level search, filtering, deterministic sorting, and pagination.
 */
export async function listCustomers(
  ctx: OrganizationContext,
  query: ListCustomersQuery,
): Promise<ListCustomersResult> {
  const tenant = createTenantScope(ctx);

  const andConditions: Prisma.CustomerWhereInput[] = [];

  if (query.status === "ARCHIVED") {
    andConditions.push({ status: "ARCHIVED" });
  } else if (query.status) {
    andConditions.push({ status: query.status, deletedAt: null });
  } else {
    andConditions.push({ status: { not: "ARCHIVED" }, deletedAt: null });
  }

  if (query.customerType) {
    andConditions.push({ customerType: query.customerType });
  }

  if (query.createdFrom || query.createdTo) {
    const createdAtFilter: Prisma.DateTimeFilter = {};
    if (query.createdFrom) {
      createdAtFilter.gte = query.createdFrom;
    }
    if (query.createdTo) {
      createdAtFilter.lte = query.createdTo;
    }
    andConditions.push({ createdAt: createdAtFilter });
  }

  if (query.search) {
    const term = query.search;
    andConditions.push({
      OR: [
        { customerCode: { contains: term, mode: "insensitive" } },
        { firstName: { contains: term, mode: "insensitive" } },
        { lastName: { contains: term, mode: "insensitive" } },
        { businessName: { contains: term, mode: "insensitive" } },
        { email: { contains: term, mode: "insensitive" } },
        { phone: { contains: term, mode: "insensitive" } },
      ],
    });
  }

  const where: Prisma.CustomerWhereInput = tenant.where(
    andConditions.length > 0 ? { AND: andConditions } : {},
  );

  const skip = (query.page - 1) * query.limit;
  const orderBy = buildCustomerOrderBy(query.sortBy, query.sortOrder);

  const [totalItems, customers] = await Promise.all([
    prisma.customer.count({ where }),
    prisma.customer.findMany({
      where,
      skip,
      take: query.limit,
      orderBy,
      select: {
        id: true,
        customerCode: true,
        customerType: true,
        firstName: true,
        lastName: true,
        businessName: true,
        email: true,
        phone: true,
        status: true,
        createdAt: true,
        updatedAt: true,
      },
    }),
  ]);

  const totalPages = totalItems === 0 ? 0 : Math.ceil(totalItems / query.limit);

  return {
    customers,
    pagination: {
      page: query.page,
      limit: query.limit,
      totalItems,
      totalPages,
      hasNextPage: query.page < totalPages,
      hasPreviousPage: query.page > 1 && totalItems > 0,
    },
  };
}

export interface SafeActorSummary {
  id: string;
  firstName: string;
  lastName: string;
}

export interface CustomerAddressDetail extends SafeCustomerAddress {
  createdAt: Date;
  updatedAt: Date;
}

export interface CustomerContactDetail extends SafeCustomerContact {
  createdAt: Date;
  updatedAt: Date;
}

export interface CustomerRecentActivityItem {
  id: string;
  activityType: CustomerActivityType;
  description: string;
  actor: SafeActorSummary | null;
  createdAt: Date;
}

export interface CustomerDetailsResponse {
  id: string;
  customerCode: string;
  customerType: CustomerType;
  firstName: string | null;
  lastName: string | null;
  businessName: string | null;
  email: string | null;
  phone: string | null;
  status: CustomerStatus;
  notes: string | null;
  createdBy: SafeActorSummary | null;
  updatedBy: SafeActorSummary | null;
  addresses: CustomerAddressDetail[];
  contacts: CustomerContactDetail[];
  recentActivities: CustomerRecentActivityItem[];
  createdAt: Date;
  updatedAt: Date;
}

export interface GetCustomerDetailsDependencies {
  findCustomer?: (args: Prisma.CustomerFindFirstArgs) => Promise<unknown>;
}

const RECENT_ACTIVITIES_LIMIT = 10;
const RELATED_RECORDS_LIMIT = 50;

/**
 * Retrieves a single non-archived, non-deleted customer strictly scoped to the
 * validated OrganizationContext, including bounded addresses, contacts, and recent activities.
 */
export async function getCustomerById(
  ctx: OrganizationContext,
  customerId: string,
  deps?: GetCustomerDetailsDependencies,
): Promise<CustomerDetailsResponse> {
  const tenant = createTenantScope(ctx);

  const queryArgs = {
    where: tenant.where({
      id: customerId,
      deletedAt: null,
      status: { not: "ARCHIVED" as const },
    }),
    select: {
      id: true,
      customerCode: true,
      customerType: true,
      firstName: true,
      lastName: true,
      businessName: true,
      email: true,
      phone: true,
      status: true,
      notes: true,
      createdAt: true,
      updatedAt: true,
      createdByUser: {
        select: {
          id: true,
          firstName: true,
          lastName: true,
        },
      },
      updatedByUser: {
        select: {
          id: true,
          firstName: true,
          lastName: true,
        },
      },
      addresses: {
        where: { organizationId: tenant.organizationId },
        orderBy: [
          { isDefault: "desc" as const },
          { addressType: "asc" as const },
          { createdAt: "asc" as const },
          { id: "asc" as const },
        ],
        take: RELATED_RECORDS_LIMIT,
        select: {
          id: true,
          addressType: true,
          addressLine1: true,
          addressLine2: true,
          city: true,
          state: true,
          postalCode: true,
          country: true,
          isDefault: true,
          createdAt: true,
          updatedAt: true,
        },
      },
      contacts: {
        where: { organizationId: tenant.organizationId },
        orderBy: [
          { isPrimary: "desc" as const },
          { createdAt: "asc" as const },
          { id: "asc" as const },
        ],
        take: RELATED_RECORDS_LIMIT,
        select: {
          id: true,
          firstName: true,
          lastName: true,
          email: true,
          phone: true,
          designation: true,
          isPrimary: true,
          createdAt: true,
          updatedAt: true,
        },
      },
      activities: {
        where: { organizationId: tenant.organizationId },
        orderBy: [{ createdAt: "desc" as const }, { id: "desc" as const }],
        take: RECENT_ACTIVITIES_LIMIT,
        select: {
          id: true,
          activityType: true,
          description: true,
          createdAt: true,
          actorUser: {
            select: {
              id: true,
              firstName: true,
              lastName: true,
            },
          },
        },
      },
    },
  } satisfies Prisma.CustomerFindFirstArgs;

  const customer = deps?.findCustomer
    ? ((await deps.findCustomer(queryArgs)) as Awaited<
        ReturnType<typeof prisma.customer.findFirst<typeof queryArgs>>
      >)
    : await prisma.customer.findFirst(queryArgs);

  if (!customer) {
    throw new TenantResourceNotFoundError("Customer not found");
  }

  return {
    id: customer.id,
    customerCode: customer.customerCode,
    customerType: customer.customerType,
    firstName: customer.firstName,
    lastName: customer.lastName,
    businessName: customer.businessName,
    email: customer.email,
    phone: customer.phone,
    status: customer.status,
    notes: customer.notes,
    createdBy: customer.createdByUser,
    updatedBy: customer.updatedByUser,
    addresses: customer.addresses,
    contacts: customer.contacts,
    recentActivities: customer.activities.map((activity) => ({
      id: activity.id,
      activityType: activity.activityType,
      description: activity.description,
      actor: activity.actorUser,
      createdAt: activity.createdAt,
    })),
    createdAt: customer.createdAt,
    updatedAt: customer.updatedAt,
  };
}

export interface CustomerMutationDependencies {
  beforeActivityWrite?: (tx: Prisma.TransactionClient) => Promise<void>;
}

export interface ArchiveCustomerResult {
  id: string;
  customerCode: string;
  status: CustomerStatus;
  deletedAt: Date;
  alreadyArchived: boolean;
}

export interface StatusUpdateResult {
  customer: CustomerListItem;
  changed: boolean;
}

/**
 * Updates allowed profile fields on a non-archived customer atomically and records
 * a CUSTOMER_UPDATED activity entry.
 */
export async function updateCustomer(
  ctx: OrganizationContext,
  customerId: string,
  input: UpdateCustomerInput,
  deps?: CustomerMutationDependencies,
): Promise<CustomerListItem & { notes: string | null }> {
  const tenant = createTenantScope(ctx);

  return prisma.$transaction(async (tx) => {
    const existing = await tx.customer.findFirst({
      where: tenant.where({ id: customerId }),
      select: {
        id: true,
        customerCode: true,
        customerType: true,
        firstName: true,
        lastName: true,
        businessName: true,
        status: true,
        deletedAt: true,
      },
    });

    if (!existing) {
      throw new TenantResourceNotFoundError("Customer not found");
    }

    if (existing.status === "ARCHIVED" || existing.deletedAt !== null) {
      throw new CustomerConflictError("Archived customers cannot be updated");
    }

    const nextFirstName =
      input.firstName !== undefined ? input.firstName : existing.firstName;
    const nextLastName =
      input.lastName !== undefined ? input.lastName : existing.lastName;
    const nextBusinessName =
      input.businessName !== undefined
        ? input.businessName
        : existing.businessName;

    if (existing.customerType === "INDIVIDUAL") {
      if (!nextFirstName || nextFirstName.trim().length === 0) {
        throw new CustomerValidationError(
          "firstName is required for INDIVIDUAL customers",
        );
      }
      if (!nextLastName || nextLastName.trim().length === 0) {
        throw new CustomerValidationError(
          "lastName is required for INDIVIDUAL customers",
        );
      }
    }

    if (existing.customerType === "BUSINESS") {
      if (!nextBusinessName || nextBusinessName.trim().length === 0) {
        throw new CustomerValidationError(
          "businessName is required for BUSINESS customers",
        );
      }
    }

    const updateData: Prisma.CustomerUpdateInput = {
      updatedByUser: { connect: { id: ctx.userId } },
    };
    const changedFields: string[] = [];

    if (input.firstName !== undefined) {
      updateData.firstName = input.firstName;
      changedFields.push("firstName");
    }
    if (input.lastName !== undefined) {
      updateData.lastName = input.lastName;
      changedFields.push("lastName");
    }
    if (input.businessName !== undefined) {
      updateData.businessName = input.businessName;
      changedFields.push("businessName");
    }
    if (input.email !== undefined) {
      updateData.email = input.email;
      changedFields.push("email");
    }
    if (input.phone !== undefined) {
      updateData.phone = input.phone;
      changedFields.push("phone");
    }
    if (input.taxId !== undefined) {
      updateData.taxId = input.taxId;
      changedFields.push("taxId");
    }
    if (input.notes !== undefined) {
      updateData.notes = input.notes;
      changedFields.push("notes");
    }

    const updated = await tx.customer.update({
      where: {
        id_organizationId: {
          id: existing.id,
          organizationId: tenant.organizationId,
        },
      },
      data: updateData,
      select: {
        id: true,
        customerCode: true,
        customerType: true,
        firstName: true,
        lastName: true,
        businessName: true,
        email: true,
        phone: true,
        status: true,
        notes: true,
        createdAt: true,
        updatedAt: true,
      },
    });

    if (deps?.beforeActivityWrite) {
      await deps.beforeActivityWrite(tx);
    }

    await tx.customerActivity.create({
      data: tenant.createData({
        customerId: updated.id,
        actorUserId: ctx.userId,
        activityType: "CUSTOMER_UPDATED" as const,
        description: `Updated customer ${updated.customerCode} (${changedFields.join(", ")}).`,
        metadata: {
          changedFields,
        },
      }),
    });

    return updated;
  });
}

/**
 * Transitions a non-archived customer between ACTIVE and INACTIVE idempotently
 * and records CUSTOMER_STATUS_CHANGED when the status actually changes.
 */
export async function updateCustomerStatus(
  ctx: OrganizationContext,
  customerId: string,
  input: UpdateCustomerStatusInput,
  deps?: CustomerMutationDependencies,
): Promise<StatusUpdateResult> {
  const tenant = createTenantScope(ctx);

  return prisma.$transaction(async (tx) => {
    const existing = await tx.customer.findFirst({
      where: tenant.where({ id: customerId }),
      select: {
        id: true,
        customerCode: true,
        customerType: true,
        firstName: true,
        lastName: true,
        businessName: true,
        email: true,
        phone: true,
        status: true,
        deletedAt: true,
        createdAt: true,
        updatedAt: true,
      },
    });

    if (!existing) {
      throw new TenantResourceNotFoundError("Customer not found");
    }

    if (existing.status === "ARCHIVED" || existing.deletedAt !== null) {
      throw new CustomerConflictError(
        "Archived customers cannot change status via this endpoint",
      );
    }

    if (existing.status === input.status) {
      const { deletedAt: _ignored, ...safeCustomer } = existing;
      void _ignored;
      return {
        customer: safeCustomer,
        changed: false,
      };
    }

    const updated = await tx.customer.update({
      where: {
        id_organizationId: {
          id: existing.id,
          organizationId: tenant.organizationId,
        },
      },
      data: {
        status: input.status,
        updatedBy: ctx.userId,
      },
      select: {
        id: true,
        customerCode: true,
        customerType: true,
        firstName: true,
        lastName: true,
        businessName: true,
        email: true,
        phone: true,
        status: true,
        createdAt: true,
        updatedAt: true,
      },
    });

    if (deps?.beforeActivityWrite) {
      await deps.beforeActivityWrite(tx);
    }

    await tx.customerActivity.create({
      data: tenant.createData({
        customerId: updated.id,
        actorUserId: ctx.userId,
        activityType: "CUSTOMER_STATUS_CHANGED" as const,
        description: `Changed customer ${updated.customerCode} status from ${existing.status} to ${updated.status}.`,
        metadata: {
          previousStatus: existing.status,
          nextStatus: updated.status,
        },
      }),
    });

    return {
      customer: updated,
      changed: true,
    };
  });
}

/**
 * Soft-deletes/archives a customer atomically without removing historical records.
 * Repeated archival calls are idempotent and do not create duplicate activities.
 */
export async function archiveCustomer(
  ctx: OrganizationContext,
  customerId: string,
  deps?: CustomerMutationDependencies,
): Promise<ArchiveCustomerResult> {
  const tenant = createTenantScope(ctx);

  return prisma.$transaction(async (tx) => {
    const existing = await tx.customer.findFirst({
      where: tenant.where({ id: customerId }),
      select: {
        id: true,
        customerCode: true,
        status: true,
        deletedAt: true,
      },
    });

    if (!existing) {
      throw new TenantResourceNotFoundError("Customer not found");
    }

    if (existing.status === "ARCHIVED" && existing.deletedAt !== null) {
      return {
        id: existing.id,
        customerCode: existing.customerCode,
        status: existing.status,
        deletedAt: existing.deletedAt,
        alreadyArchived: true,
      };
    }

    const archivedAt = existing.deletedAt ?? new Date();
    const updated = await tx.customer.update({
      where: {
        id_organizationId: {
          id: existing.id,
          organizationId: tenant.organizationId,
        },
      },
      data: {
        status: "ARCHIVED",
        deletedAt: archivedAt,
        updatedBy: ctx.userId,
      },
      select: {
        id: true,
        customerCode: true,
        status: true,
        deletedAt: true,
      },
    });

    if (deps?.beforeActivityWrite) {
      await deps.beforeActivityWrite(tx);
    }

    await tx.customerActivity.create({
      data: tenant.createData({
        customerId: updated.id,
        actorUserId: ctx.userId,
        activityType: "CUSTOMER_ARCHIVED" as const,
        description: `Archived customer ${updated.customerCode}.`,
        metadata: {
          previousStatus: existing.status,
          nextStatus: "ARCHIVED",
        },
      }),
    });

    return {
      id: updated.id,
      customerCode: updated.customerCode,
      status: updated.status,
      deletedAt: updated.deletedAt ?? archivedAt,
      alreadyArchived: false,
    };
  });
}
