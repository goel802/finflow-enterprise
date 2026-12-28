import type { OrganizationContext } from "../../common/types/express.js";
import { prisma } from "../../infrastructure/database/prisma.js";
import {
  TenantResourceNotFoundError,
  createTenantScope,
} from "../../infrastructure/database/tenant-scope.js";
import type {
  CreateRoleInput,
  ListRolesQuery,
  UpdateRoleInput,
  UpdateRolePermissionsInput,
} from "./rbac.schemas.js";

export class RbacValidationError extends Error {
  public readonly statusCode = 400;

  constructor(message: string) {
    super(message);
    this.name = "RbacValidationError";
  }
}

export class RbacForbiddenError extends Error {
  public readonly statusCode = 403;

  constructor(message: string) {
    super(message);
    this.name = "RbacForbiddenError";
  }
}

export class RbacConflictError extends Error {
  public readonly statusCode = 409;

  constructor(message: string) {
    super(message);
    this.name = "RbacConflictError";
  }
}

export interface PermissionItem {
  id: string;
  key: string;
  name: string;
  description: string;
  module: string;
}

export interface RoleSummary {
  id: string;
  organizationId: string;
  name: string;
  description: string;
  isSystemManaged: boolean;
  permissionCount: number;
  assignedMembershipsCount: number;
  createdAt: Date;
  updatedAt: Date;
}

export interface RoleDetail extends RoleSummary {
  permissions: PermissionItem[];
}

function normalizeRoleName(name: string): string {
  return name.trim().replace(/\s+/g, " ");
}

function isPrismaUniqueError(error: unknown): boolean {
  return (
    typeof error === "object" &&
    error !== null &&
    "code" in error &&
    (error as { code?: string }).code === "P2002"
  );
}

/**
 * Returns the global read-only permission catalog ordered by module and key.
 */
export async function listPermissionCatalog(): Promise<PermissionItem[]> {
  return prisma.permission.findMany({
    select: {
      id: true,
      key: true,
      name: true,
      description: true,
      module: true,
    },
    orderBy: [{ module: "asc" }, { key: "asc" }],
  });
}

/**
 * Lists roles belonging strictly to the validated active organization.
 */
export async function listOrganizationRoles(
  ctx: OrganizationContext,
  query: ListRolesQuery,
): Promise<{
  roles: RoleSummary[];
  pagination: {
    page: number;
    pageSize: number;
    total: number;
    totalPages: number;
  };
}> {
  const scope = createTenantScope(ctx);
  const where = scope.where({
    ...(query.search
      ? {
          name: {
            contains: query.search,
            mode: "insensitive" as const,
          },
        }
      : {}),
  });

  const [total, rows] = await prisma.$transaction([
    prisma.role.count({ where }),
    prisma.role.findMany({
      where,
      orderBy: { [query.sortBy]: query.sortOrder },
      skip: (query.page - 1) * query.pageSize,
      take: query.pageSize,
      include: {
        _count: {
          select: {
            rolePermissions: true,
            membershipRoles: true,
          },
        },
      },
    }),
  ]);

  return {
    roles: rows.map((r) => ({
      id: r.id,
      organizationId: r.organizationId,
      name: r.name,
      description: r.description,
      isSystemManaged: r.isSystemManaged,
      permissionCount: r._count.rolePermissions,
      assignedMembershipsCount: r._count.membershipRoles,
      createdAt: r.createdAt,
      updatedAt: r.updatedAt,
    })),
    pagination: {
      page: query.page,
      pageSize: query.pageSize,
      total,
      totalPages: Math.max(1, Math.ceil(total / query.pageSize)),
    },
  };
}

/**
 * Retrieves a single role and its assigned permissions, strictly scoped to the active organization.
 */
export async function getOrganizationRoleById(
  ctx: OrganizationContext,
  roleId: string,
): Promise<RoleDetail> {
  const scope = createTenantScope(ctx);
  const role = await prisma.role.findFirst({
    where: scope.where({ id: roleId }),
    include: {
      rolePermissions: {
        include: {
          permission: {
            select: {
              id: true,
              key: true,
              name: true,
              description: true,
              module: true,
            },
          },
        },
      },
      _count: {
        select: { membershipRoles: true },
      },
    },
  });

  if (!role) {
    throw new TenantResourceNotFoundError("Role not found");
  }
  scope.assertOwned(role.organizationId);

  return {
    id: role.id,
    organizationId: role.organizationId,
    name: role.name,
    description: role.description,
    isSystemManaged: role.isSystemManaged,
    permissionCount: role.rolePermissions.length,
    assignedMembershipsCount: role._count.membershipRoles,
    permissions: role.rolePermissions.map((rp) => rp.permission),
    createdAt: role.createdAt,
    updatedAt: role.updatedAt,
  };
}

async function validatePermissionIds(permissionIds: string[]): Promise<void> {
  if (permissionIds.length === 0) return;

  const found = await prisma.permission.findMany({
    where: { id: { in: permissionIds } },
    select: { id: true },
  });

  if (found.length !== permissionIds.length) {
    throw new RbacValidationError("One or more permission IDs are invalid");
  }
}

/**
 * Creates a custom role inside the validated active organization.
 * Clients cannot set `isSystemManaged` or override `organizationId`.
 */
export async function createOrganizationRole(
  ctx: OrganizationContext,
  input: CreateRoleInput,
): Promise<RoleDetail> {
  const scope = createTenantScope(ctx);
  const normalizedName = normalizeRoleName(input.name);
  await validatePermissionIds(input.permissionIds);

  const existing = await prisma.role.findFirst({
    where: scope.where({
      name: {
        equals: normalizedName,
        mode: "insensitive" as const,
      },
    }),
    select: { id: true },
  });

  if (existing) {
    throw new RbacConflictError(
      "A role with this name already exists in the organization",
    );
  }

  try {
    const createdId = await prisma.$transaction(async (tx) => {
      const role = await tx.role.create({
        data: scope.createData({
          name: normalizedName,
          description: input.description,
          isSystemManaged: false,
        }),
        select: { id: true },
      });

      if (input.permissionIds.length > 0) {
        await tx.rolePermission.createMany({
          data: input.permissionIds.map((permissionId) => ({
            roleId: role.id,
            permissionId,
          })),
        });
      }

      return role.id;
    });

    return getOrganizationRoleById(ctx, createdId);
  } catch (error) {
    if (isPrismaUniqueError(error)) {
      throw new RbacConflictError(
        "A role with this name already exists in the organization",
      );
    }
    throw error;
  }
}

/**
 * Updates a custom role's name/description within the active organization.
 * System-managed roles cannot be renamed or modified.
 */
export async function updateOrganizationRole(
  ctx: OrganizationContext,
  roleId: string,
  input: UpdateRoleInput,
): Promise<RoleDetail> {
  const scope = createTenantScope(ctx);
  const role = await prisma.role.findFirst({
    where: scope.where({ id: roleId }),
    select: { id: true, organizationId: true, isSystemManaged: true, name: true },
  });

  if (!role) {
    throw new TenantResourceNotFoundError("Role not found");
  }
  scope.assertOwned(role.organizationId);

  if (role.isSystemManaged) {
    throw new RbacForbiddenError("System-managed roles cannot be modified");
  }

  const nextName =
    input.name !== undefined ? normalizeRoleName(input.name) : undefined;

  if (nextName && nextName.toLowerCase() !== role.name.toLowerCase()) {
    const conflict = await prisma.role.findFirst({
      where: scope.where({
        name: {
          equals: nextName,
          mode: "insensitive" as const,
        },
        NOT: { id: role.id },
      }),
      select: { id: true },
    });
    if (conflict) {
      throw new RbacConflictError(
        "A role with this name already exists in the organization",
      );
    }
  }

  try {
    await prisma.role.updateMany({
      where: scope.where({ id: role.id }),
      data: {
        ...(nextName !== undefined ? { name: nextName } : {}),
        ...(input.description !== undefined
          ? { description: input.description }
          : {}),
      },
    });
  } catch (error) {
    if (isPrismaUniqueError(error)) {
      throw new RbacConflictError(
        "A role with this name already exists in the organization",
      );
    }
    throw error;
  }

  return getOrganizationRoleById(ctx, role.id);
}

/**
 * Deletes an unassigned custom role within the active organization.
 * System-managed roles (including OWNER) and roles with active assignments are protected.
 */
export async function deleteOrganizationRole(
  ctx: OrganizationContext,
  roleId: string,
): Promise<void> {
  const scope = createTenantScope(ctx);
  const role = await prisma.role.findFirst({
    where: scope.where({ id: roleId }),
    include: {
      _count: {
        select: { membershipRoles: true },
      },
    },
  });

  if (!role) {
    throw new TenantResourceNotFoundError("Role not found");
  }
  scope.assertOwned(role.organizationId);

  if (role.isSystemManaged) {
    throw new RbacForbiddenError("System-managed roles cannot be deleted");
  }

  if (role._count.membershipRoles > 0) {
    throw new RbacConflictError(
      "Cannot delete a role that is still assigned to organization memberships",
    );
  }

  await prisma.role.deleteMany({
    where: scope.where({ id: role.id }),
  });
}

/**
 * Atomically replaces a custom role's permission mappings within the active organization.
 * Protects system-managed roles and prevents removing the organization's last owner's essential access.
 */
export async function replaceRolePermissions(
  ctx: OrganizationContext,
  roleId: string,
  input: UpdateRolePermissionsInput,
): Promise<RoleDetail> {
  const scope = createTenantScope(ctx);
  const role = await prisma.role.findFirst({
    where: scope.where({ id: roleId }),
    select: { id: true, organizationId: true, isSystemManaged: true },
  });

  if (!role) {
    throw new TenantResourceNotFoundError("Role not found");
  }
  scope.assertOwned(role.organizationId);

  if (role.isSystemManaged) {
    throw new RbacForbiddenError(
      "System-managed role permissions cannot be modified",
    );
  }

  await validatePermissionIds(input.permissionIds);

  // Defense-in-depth: ensure another active membership role in the org still retains essential ownership/RBAC permissions
  const otherAdminRoleCount = await prisma.membershipRole.count({
    where: {
      organizationId: ctx.organizationId,
      roleId: { not: role.id },
      membership: { status: "ACTIVE" },
      role: {
        rolePermissions: {
          some: {
            permission: {
              key: { in: ["roles.assign", "roles.update", "roles.delete"] },
            },
          },
        },
      },
    },
  });

  if (otherAdminRoleCount === 0) {
    const submittedKeys = await prisma.permission.findMany({
      where: { id: { in: input.permissionIds } },
      select: { key: true },
    });
    const keySet = new Set(submittedKeys.map((p) => p.key));
    if (
      !keySet.has("roles.assign") ||
      !keySet.has("roles.update") ||
      !keySet.has("roles.delete")
    ) {
      throw new RbacConflictError(
        "Cannot remove essential role-management permissions from the organization's last administrative role",
      );
    }
  }

  await prisma.$transaction(async (tx) => {
    await tx.rolePermission.deleteMany({
      where: { roleId: role.id },
    });

    if (input.permissionIds.length > 0) {
      await tx.rolePermission.createMany({
        data: input.permissionIds.map((permissionId) => ({
          roleId: role.id,
          permissionId,
        })),
      });
    }
  });

  return getOrganizationRoleById(ctx, role.id);
}
