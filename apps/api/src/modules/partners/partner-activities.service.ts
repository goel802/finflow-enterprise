import type { OrganizationContext } from "../../common/types/express.js";
import type { Prisma } from "../../generated/prisma/client.js";
import type { PartnerActivityType } from "../../generated/prisma/enums.js";
import { prisma } from "../../infrastructure/database/prisma.js";
import {
  TenantResourceNotFoundError,
  createTenantScope,
} from "../../infrastructure/database/tenant-scope.js";
import type { ListPartnerActivitiesQuery } from "./partners.schemas.js";
import type {
  PartnerPaginationMetadata,
  SafePartnerActorSummary,
} from "./partners.service.js";

export interface SafePartnerActivityDetail {
  id: string;
  partnerId: string;
  activityType: PartnerActivityType;
  description: string;
  actorUserId: string | null;
  actor: SafePartnerActorSummary | null;
  metadata: Record<string, unknown> | null;
  createdAt: Date;
}

export interface ListPartnerActivitiesResult {
  activities: SafePartnerActivityDetail[];
  pagination: PartnerPaginationMetadata;
}

export class AuditLogStorageNotConfiguredError extends Error {
  public readonly statusCode = 501;

  constructor(
    message = "Persistent security audit log storage is not configured; security events are emitted to the Pino audit stream",
  ) {
    super(message);
    this.name = "AuditLogStorageNotConfiguredError";
  }
}

const SAFE_ACTIVITY_METADATA_KEYS = new Set<string>([
  "partnerCode",
  "partnerType",
  "addressCount",
  "contactCount",
  "changedFields",
  "previousStatus",
  "nextStatus",
  "recordId",
  "addressType",
  "isDefault",
  "isPrimary",
  "documentId",
  "documentType",
  "mimeType",
  "fileSize",
  "verificationType",
  "decision",
  "bankAccountId",
  "accountType",
  "reviewMode",
]);

/**
 * Filters Prisma Json metadata through an explicit allowlist so sensitive values
 * (account numbers, encrypted payloads, storage keys, tax IDs, tokens) are never exposed.
 */
export function sanitizePartnerActivityMetadata(
  raw: unknown,
): Record<string, unknown> | null {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) {
    return null;
  }

  const sanitized: Record<string, unknown> = {};
  for (const [key, value] of Object.entries(raw as Record<string, unknown>)) {
    if (SAFE_ACTIVITY_METADATA_KEYS.has(key)) {
      sanitized[key] = value;
    }
  }

  return Object.keys(sanitized).length > 0 ? sanitized : null;
}

const partnerActivitySelect = {
  id: true,
  partnerId: true,
  activityType: true,
  description: true,
  actorUserId: true,
  metadata: true,
  createdAt: true,
  actorUser: {
    select: {
      id: true,
      firstName: true,
      lastName: true,
    },
  },
} satisfies Prisma.PartnerActivitySelect;

function mapPartnerActivityRow(row: {
  id: string;
  partnerId: string;
  activityType: PartnerActivityType;
  description: string;
  actorUserId: string | null;
  metadata: Prisma.JsonValue;
  createdAt: Date;
  actorUser: SafePartnerActorSummary | null;
}): SafePartnerActivityDetail {
  return {
    id: row.id,
    partnerId: row.partnerId,
    activityType: row.activityType,
    description: row.description,
    actorUserId: row.actorUserId,
    actor: row.actorUser,
    metadata: sanitizePartnerActivityMetadata(row.metadata),
    createdAt: row.createdAt,
  };
}

export async function listPartnerActivities(
  ctx: OrganizationContext,
  partnerId: string,
  query: ListPartnerActivitiesQuery,
): Promise<ListPartnerActivitiesResult> {
  const tenant = createTenantScope(ctx);

  const partner = await prisma.partner.findFirst({
    where: tenant.where({ id: partnerId }),
    select: { id: true },
  });

  if (!partner) {
    throw new TenantResourceNotFoundError("Partner not found");
  }

  const andConditions: Prisma.PartnerActivityWhereInput[] = [{ partnerId }];

  if (query.activityType) {
    andConditions.push({ activityType: query.activityType });
  }

  if (query.actorUserId) {
    andConditions.push({ actorUserId: query.actorUserId });
  }

  if (query.startDate || query.endDate) {
    const createdAtFilter: Prisma.DateTimeFilter = {};
    if (query.startDate) {
      createdAtFilter.gte = query.startDate;
    }
    if (query.endDate) {
      createdAtFilter.lte = query.endDate;
    }
    andConditions.push({ createdAt: createdAtFilter });
  }

  const where: Prisma.PartnerActivityWhereInput = tenant.where({
    AND: andConditions,
  });
  const skip = (query.page - 1) * query.limit;

  const [totalItems, rows] = await Promise.all([
    prisma.partnerActivity.count({ where }),
    prisma.partnerActivity.findMany({
      where,
      skip,
      take: query.limit,
      orderBy: [{ createdAt: query.sortOrder }, { id: query.sortOrder }],
      select: partnerActivitySelect,
    }),
  ]);

  const totalPages = totalItems === 0 ? 0 : Math.ceil(totalItems / query.limit);

  return {
    activities: rows.map(mapPartnerActivityRow),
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

export async function getPartnerActivityById(
  ctx: OrganizationContext,
  partnerId: string,
  activityId: string,
): Promise<SafePartnerActivityDetail> {
  const tenant = createTenantScope(ctx);

  const row = await prisma.partnerActivity.findFirst({
    where: tenant.where({ id: activityId, partnerId }),
    select: partnerActivitySelect,
  });

  if (!row) {
    throw new TenantResourceNotFoundError("Partner activity not found");
  }

  return mapPartnerActivityRow(row);
}

export async function listPartnerAuditLogs(
  ctx: OrganizationContext,
  partnerId: string,
): Promise<never> {
  const tenant = createTenantScope(ctx);

  const partner = await prisma.partner.findFirst({
    where: tenant.where({ id: partnerId }),
    select: { id: true },
  });

  if (!partner) {
    throw new TenantResourceNotFoundError("Partner not found");
  }

  throw new AuditLogStorageNotConfiguredError();
}
