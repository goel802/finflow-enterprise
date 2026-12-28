import type { Request } from "express";
import type { OrganizationContext } from "../../common/types/express.js";

export class TenantContextMissingError extends Error {
  public readonly statusCode = 403;

  constructor(message = "Organization context is required") {
    super(message);
    this.name = "TenantContextMissingError";
  }
}

export class TenantResourceNotFoundError extends Error {
  public readonly statusCode = 404;

  constructor(message = "Resource not found") {
    super(message);
    this.name = "TenantResourceNotFoundError";
  }
}

/**
 * Extracts the validated OrganizationContext from an Express Request.
 * Throws 403 if the organization context middleware was not applied.
 */
export function requireOrganizationContext(req: Request): OrganizationContext {
  if (!req.organization) {
    throw new TenantContextMissingError();
  }
  return req.organization;
}

/**
 * Enforces `organizationId` scoping on Prisma read, update, and delete `where` clauses.
 * Always overrides any caller-supplied `organizationId` with the validated context's ID.
 */
export function scopedWhere<T extends Record<string, unknown>>(
  ctx: OrganizationContext,
  where?: T,
): T & { organizationId: string } {
  return {
    ...(where ?? ({} as T)),
    organizationId: ctx.organizationId,
  };
}

/**
 * Forces `organizationId` on newly created tenant records from the validated context,
 * ignoring any untrusted `organizationId` supplied in a client request body.
 */
export function scopedCreateData<T extends Record<string, unknown>>(
  ctx: OrganizationContext,
  data: T,
): Omit<T, "organizationId"> & { organizationId: string } {
  const { organizationId: _ignored, ...rest } = data;
  void _ignored;
  return {
    ...rest,
    organizationId: ctx.organizationId,
  };
}

/**
 * Verifies a fetched or nested resource belongs to the validated organization.
 * Throws a generic 404 so cross-tenant resource existence is never leaked.
 */
export function assertTenantOwnership(
  ctx: OrganizationContext,
  resourceOrganizationId: string | null | undefined,
): void {
  if (!resourceOrganizationId || resourceOrganizationId !== ctx.organizationId) {
    throw new TenantResourceNotFoundError();
  }
}

/**
 * Convenience factory binding tenant-scoping helpers to a single validated OrganizationContext.
 */
export function createTenantScope(ctx: OrganizationContext) {
  return {
    organizationId: ctx.organizationId,
    where: <T extends Record<string, unknown>>(where?: T) =>
      scopedWhere(ctx, where),
    createData: <T extends Record<string, unknown>>(data: T) =>
      scopedCreateData(ctx, data),
    assertOwned: (resourceOrganizationId: string | null | undefined) =>
      assertTenantOwnership(ctx, resourceOrganizationId),
  };
}
