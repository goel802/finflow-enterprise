import type { OrganizationContext } from "../../common/types/express.js";
import { Prisma } from "../../generated/prisma/client.js";
import { prisma } from "../../infrastructure/database/prisma.js";
import { TenantResourceNotFoundError } from "../../infrastructure/database/tenant-scope.js";
import type { ListAuditLogsQuery } from "./audit.schemas.js";

const SENSITIVE_KEY_PATTERN =
  /password|hash|token|secret|apikey|api_key|authorization|cookie|credential/i;

/**
 * Recursively redacts sensitive keys from audit metadata before persistence.
 */
export function sanitizeAuditMetadata(value: unknown): unknown {
  if (value === null || value === undefined) return value;
  if (Array.isArray(value)) {
    return value.map(sanitizeAuditMetadata);
  }
  if (typeof value === "object") {
    const out: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(value as Record<string, unknown>)) {
      if (SENSITIVE_KEY_PATTERN.test(k)) {
        out[k] = "[REDACTED]";
      } else {
        out[k] = sanitizeAuditMetadata(v);
      }
    }
    return out;
  }
  return value;
}

export interface RecordAuditEventInput {
  organizationId: string;
  actorUserId?: string | null;
  eventType: string;
  action?: string | null;
  resourceType?: string | null;
  resourceId?: string | null;
  description?: string | null;
  metadata?: Record<string, unknown> | null;
  requestId?: string | null;
  ipAddress?: string | null;
  userAgent?: string | null;
  outcome?: "success" | "failure" | "warning";
}

/**
 * Appends an immutable audit event. Accepts an optional Prisma TransactionClient
 * so critical financial/admin operations commit their audit record atomically.
 */
export async function recordAuditEvent(
  input: RecordAuditEventInput,
  tx?: Prisma.TransactionClient,
) {
  const db = tx ?? prisma;
  const sanitized = input.metadata
    ? (sanitizeAuditMetadata(input.metadata) as Prisma.InputJsonValue)
    : undefined;

  return db.auditLog.create({
    data: {
      organizationId: input.organizationId,
      actorUserId: input.actorUserId ?? null,
      eventType: input.eventType,
      action: input.action ?? null,
      resourceType: input.resourceType ?? null,
      resourceId: input.resourceId ?? null,
      description: input.description ?? null,
      metadata: sanitized,
      requestId: input.requestId ? input.requestId.slice(0, 128) : null,
      ipAddress: input.ipAddress ? input.ipAddress.slice(0, 45) : null,
      userAgent: input.userAgent ? input.userAgent.slice(0, 512) : null,
      outcome: input.outcome ?? "success",
    },
  });
}

export async function listAuditLogs(
  ctx: OrganizationContext,
  query: ListAuditLogsQuery,
) {
  const where: Prisma.AuditLogWhereInput = {
    organizationId: ctx.organizationId,
    ...(query.actorUserId ? { actorUserId: query.actorUserId } : {}),
    ...(query.eventType ? { eventType: query.eventType } : {}),
    ...(query.action ? { action: query.action } : {}),
    ...(query.resourceType ? { resourceType: query.resourceType } : {}),
    ...(query.resourceId ? { resourceId: query.resourceId } : {}),
    ...(query.startDate || query.endDate
      ? {
          createdAt: {
            ...(query.startDate
              ? { gte: new Date(`${query.startDate}T00:00:00.000Z`) }
              : {}),
            ...(query.endDate
              ? { lte: new Date(`${query.endDate}T23:59:59.999Z`) }
              : {}),
          },
        }
      : {}),
  };

  const skip = (query.page - 1) * query.limit;

  const [items, total] = await Promise.all([
    prisma.auditLog.findMany({
      where,
      skip,
      take: query.limit,
      orderBy: [{ createdAt: query.sortOrder }, { id: query.sortOrder }],
      select: {
        id: true,
        organizationId: true,
        actorUserId: true,
        eventType: true,
        action: true,
        resourceType: true,
        resourceId: true,
        description: true,
        metadata: true,
        requestId: true,
        outcome: true,
        createdAt: true,
        actorUser: {
          select: {
            id: true,
            firstName: true,
            lastName: true,
            email: true,
          },
        },
      },
    }),
    prisma.auditLog.count({ where }),
  ]);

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

export async function getAuditLogById(
  ctx: OrganizationContext,
  auditLogId: string,
) {
  const row = await prisma.auditLog.findFirst({
    where: {
      id: auditLogId,
      organizationId: ctx.organizationId,
    },
    select: {
      id: true,
      organizationId: true,
      actorUserId: true,
      eventType: true,
      action: true,
      resourceType: true,
      resourceId: true,
      description: true,
      metadata: true,
      requestId: true,
      ipAddress: true,
      userAgent: true,
      outcome: true,
      createdAt: true,
      actorUser: {
        select: {
          id: true,
          firstName: true,
          lastName: true,
          email: true,
        },
      },
    },
  });

  if (!row) {
    throw new TenantResourceNotFoundError("Audit log not found");
  }

  return row;
}
