import type { OrganizationContext } from "../../common/types/express.js";
import type { Prisma } from "../../generated/prisma/client.js";
import type { CustomerActivityType } from "../../generated/prisma/enums.js";
import { prisma } from "../../infrastructure/database/prisma.js";
import {
  TenantResourceNotFoundError,
  createTenantScope,
} from "../../infrastructure/database/tenant-scope.js";
import type { ListCustomerActivitiesQuery } from "./customers.schemas.js";
import type { CustomerPaginationMetadata } from "./customers.service.js";

export interface SafeActivityActor {
  userId: string;
  firstName: string;
  lastName: string;
}

export interface SafeCustomerActivityItem {
  id: string;
  activityType: CustomerActivityType;
  description: string;
  actor: SafeActivityActor | null;
  createdAt: Date;
}

export interface ListCustomerActivitiesResult {
  activities: SafeCustomerActivityItem[];
  pagination: CustomerPaginationMetadata;
}

const activitySelect = {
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
} satisfies Prisma.CustomerActivitySelect;

function mapActivityRow(row: {
  id: string;
  activityType: CustomerActivityType;
  description: string;
  createdAt: Date;
  actorUser: { id: string; firstName: string; lastName: string } | null;
}): SafeCustomerActivityItem {
  return {
    id: row.id,
    activityType: row.activityType,
    description: row.description,
    actor: row.actorUser
      ? {
          userId: row.actorUser.id,
          firstName: row.actorUser.firstName,
          lastName: row.actorUser.lastName,
        }
      : null,
    createdAt: row.createdAt,
  };
}

/**
 * Lists paginated customer activity records strictly scoped to the active organization
 * and target customer, excluding sensitive metadata and security audit logs.
 */
export async function listCustomerActivities(
  ctx: OrganizationContext,
  customerId: string,
  query: ListCustomerActivitiesQuery,
): Promise<ListCustomerActivitiesResult> {
  const tenant = createTenantScope(ctx);

  const customer = await prisma.customer.findFirst({
    where: tenant.where({ id: customerId }),
    select: { id: true },
  });

  if (!customer) {
    throw new TenantResourceNotFoundError("Customer not found");
  }

  const andConditions: Prisma.CustomerActivityWhereInput[] = [{ customerId }];

  if (query.activityType) {
    andConditions.push({ activityType: query.activityType });
  }

  if (query.actorUserId) {
    andConditions.push({ actorUserId: query.actorUserId });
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

  const where: Prisma.CustomerActivityWhereInput = tenant.where({
    AND: andConditions,
  });

  const skip = (query.page - 1) * query.limit;

  const [totalItems, rows] = await Promise.all([
    prisma.customerActivity.count({ where }),
    prisma.customerActivity.findMany({
      where,
      skip,
      take: query.limit,
      orderBy: [{ createdAt: query.sortOrder }, { id: query.sortOrder }],
      select: activitySelect,
    }),
  ]);

  const totalPages = totalItems === 0 ? 0 : Math.ceil(totalItems / query.limit);

  return {
    activities: rows.map(mapActivityRow),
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

/**
 * Retrieves a single customer activity record strictly scoped to both customerId
 * and the active organization, excluding sensitive metadata.
 */
export async function getCustomerActivityById(
  ctx: OrganizationContext,
  customerId: string,
  activityId: string,
): Promise<SafeCustomerActivityItem> {
  const tenant = createTenantScope(ctx);

  const row = await prisma.customerActivity.findFirst({
    where: tenant.where({
      id: activityId,
      customerId,
    }),
    select: activitySelect,
  });

  if (!row) {
    throw new TenantResourceNotFoundError("Customer activity not found");
  }

  return mapActivityRow(row);
}
