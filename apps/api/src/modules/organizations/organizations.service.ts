import { randomBytes } from "node:crypto";
import type { OrganizationContext } from "../../common/types/express.js";
import type {
  MembershipStatus,
  OrganizationStatus,
} from "../../generated/prisma/enums.js";
import { prisma } from "../../infrastructure/database/prisma.js";
import {
  TenantResourceNotFoundError,
  createTenantScope,
} from "../../infrastructure/database/tenant-scope.js";
import {
  provisionDefaultRolesWithTx,
  syncPermissionCatalog,
} from "../rbac/rbac.seed.js";
import type {
  CreateOrganizationInput,
  ListMembersQuery,
  ListOrganizationsQuery,
  UpdateMembershipStatusInput,
  UpdateOrganizationInput,
} from "./organizations.schemas.js";

export class OrganizationConflictError extends Error {
  public readonly statusCode = 409;

  constructor(message: string) {
    super(message);
    this.name = "OrganizationConflictError";
  }
}

export class OwnerProtectionError extends Error {
  public readonly statusCode = 409;

  constructor(
    message = "Cannot suspend or remove the last active organization owner",
  ) {
    super(message);
    this.name = "OwnerProtectionError";
  }
}

export interface SafeOrganizationSummary {
  id: string;
  name: string;
  slug: string;
  status: OrganizationStatus;
  createdAt: Date;
  updatedAt: Date;
  membership: {
    id: string;
    status: MembershipStatus;
    joinedAt: Date | null;
    roles: Array<{ id: string; name: string }>;
  };
}

export interface SafeMemberSummary {
  id: string;
  organizationId: string;
  status: MembershipStatus;
  joinedAt: Date | null;
  createdAt: Date;
  updatedAt: Date;
  user: {
    id: string;
    firstName: string;
    lastName: string;
    email: string;
  };
  roles: Array<{ id: string; name: string }>;
}

function normalizeOrganizationName(name: string): string {
  return name.trim().replace(/\s+/g, " ");
}

function slugifyName(name: string): string {
  const base = name
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 80);
  return base || "organization";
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
 * Atomically creates an organization, active owner membership, default RBAC roles,
 * and assigns the OWNER role to the creator.
 */
export async function createOrganizationForUser(
  userId: string,
  input: CreateOrganizationInput,
): Promise<SafeOrganizationSummary> {
  const normalizedName = normalizeOrganizationName(input.name);
  const baseSlug = slugifyName(normalizedName);
  const permissionMap = await syncPermissionCatalog();

  for (let attempt = 0; attempt < 4; attempt += 1) {
    const slug =
      attempt === 0
        ? baseSlug
        : `${baseSlug.slice(0, 88)}-${randomBytes(3).toString("hex")}`;

    try {
      const now = new Date();
      return await prisma.$transaction(async (tx) => {
        const org = await tx.organization.create({
          data: {
            name: normalizedName,
            slug,
            status: "ACTIVE",
          },
        });

        const membership = await tx.organizationMembership.create({
          data: {
            userId,
            organizationId: org.id,
            status: "ACTIVE",
            joinedAt: now,
          },
        });

        const roleMap = await provisionDefaultRolesWithTx(
          tx,
          org.id,
          permissionMap,
        );
        const ownerRoleId = roleMap.get("OWNER");
        if (!ownerRoleId) {
          throw new Error("Failed to provision OWNER role for organization");
        }

        await tx.membershipRole.create({
          data: {
            membershipId: membership.id,
            roleId: ownerRoleId,
            organizationId: org.id,
          },
        });

        return {
          id: org.id,
          name: org.name,
          slug: org.slug,
          status: org.status,
          createdAt: org.createdAt,
          updatedAt: org.updatedAt,
          membership: {
            id: membership.id,
            status: membership.status,
            joinedAt: membership.joinedAt,
            roles: [{ id: ownerRoleId, name: "OWNER" }],
          },
        };
      });
    } catch (error) {
      if (isPrismaUniqueError(error) && attempt < 3) {
        continue;
      }
      throw error;
    }
  }

  throw new OrganizationConflictError(
    "Unable to allocate a unique organization slug",
  );
}

/**
 * Lists organizations where the authenticated user holds an ACTIVE membership.
 */
export async function listUserOrganizations(
  userId: string,
  query: ListOrganizationsQuery,
): Promise<{
  organizations: SafeOrganizationSummary[];
  pagination: {
    page: number;
    pageSize: number;
    total: number;
    totalPages: number;
  };
}> {
  const where = {
    userId,
    status: "ACTIVE" as const,
    organization: {
      status: "ACTIVE" as const,
    },
  };

  const [total, memberships] = await prisma.$transaction([
    prisma.organizationMembership.count({ where }),
    prisma.organizationMembership.findMany({
      where,
      skip: (query.page - 1) * query.pageSize,
      take: query.pageSize,
      orderBy: { createdAt: "desc" },
      include: {
        organization: true,
        roles: {
          include: {
            role: {
              select: { id: true, name: true },
            },
          },
        },
      },
    }),
  ]);

  return {
    organizations: memberships.map((m) => ({
      id: m.organization.id,
      name: m.organization.name,
      slug: m.organization.slug,
      status: m.organization.status,
      createdAt: m.organization.createdAt,
      updatedAt: m.organization.updatedAt,
      membership: {
        id: m.id,
        status: m.status,
        joinedAt: m.joinedAt,
        roles: m.roles.map((mr) => mr.role),
      },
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
 * Returns details for the validated active organization and the current user's membership.
 */
export async function getOrganizationDetails(
  ctx: OrganizationContext,
): Promise<SafeOrganizationSummary> {
  const membership = await prisma.organizationMembership.findUnique({
    where: {
      userId_organizationId: {
        userId: ctx.userId,
        organizationId: ctx.organizationId,
      },
    },
    include: {
      organization: true,
      roles: {
        where: { organizationId: ctx.organizationId },
        include: {
          role: { select: { id: true, name: true } },
        },
      },
    },
  });

  if (!membership) {
    throw new TenantResourceNotFoundError("Organization not found");
  }

  return {
    id: membership.organization.id,
    name: membership.organization.name,
    slug: membership.organization.slug,
    status: membership.organization.status,
    createdAt: membership.organization.createdAt,
    updatedAt: membership.organization.updatedAt,
    membership: {
      id: membership.id,
      status: membership.status,
      joinedAt: membership.joinedAt,
      roles: membership.roles.map((mr) => mr.role),
    },
  };
}

/**
 * Updates approved profile fields on the validated active organization.
 */
export async function updateOrganizationProfile(
  ctx: OrganizationContext,
  input: UpdateOrganizationInput,
): Promise<SafeOrganizationSummary> {
  const normalizedName = normalizeOrganizationName(input.name);
  await prisma.organization.update({
    where: { id: ctx.organizationId },
    data: { name: normalizedName },
  });

  return getOrganizationDetails(ctx);
}

/**
 * Lists memberships strictly within the validated active organization.
 */
export async function listOrganizationMembers(
  ctx: OrganizationContext,
  query: ListMembersQuery,
): Promise<{
  members: SafeMemberSummary[];
  pagination: {
    page: number;
    pageSize: number;
    total: number;
    totalPages: number;
  };
}> {
  const scope = createTenantScope(ctx);
  const where = scope.where({
    ...(query.status ? { status: query.status } : {}),
    ...(query.search
      ? {
          user: {
            OR: [
              {
                firstName: {
                  contains: query.search,
                  mode: "insensitive" as const,
                },
              },
              {
                lastName: {
                  contains: query.search,
                  mode: "insensitive" as const,
                },
              },
              {
                email: {
                  contains: query.search,
                  mode: "insensitive" as const,
                },
              },
            ],
          },
        }
      : {}),
  });

  const [total, rows] = await prisma.$transaction([
    prisma.organizationMembership.count({ where }),
    prisma.organizationMembership.findMany({
      where,
      skip: (query.page - 1) * query.pageSize,
      take: query.pageSize,
      orderBy: { createdAt: "asc" },
      include: {
        user: {
          select: {
            id: true,
            firstName: true,
            lastName: true,
            email: true,
          },
        },
        roles: {
          where: { organizationId: ctx.organizationId },
          include: {
            role: { select: { id: true, name: true } },
          },
        },
      },
    }),
  ]);

  return {
    members: rows.map((m) => ({
      id: m.id,
      organizationId: m.organizationId,
      status: m.status,
      joinedAt: m.joinedAt,
      createdAt: m.createdAt,
      updatedAt: m.updatedAt,
      user: m.user,
      roles: m.roles.map((mr) => mr.role),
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
 * Retrieves a single membership strictly scoped to the active organization.
 */
export async function getOrganizationMemberById(
  ctx: OrganizationContext,
  membershipId: string,
): Promise<SafeMemberSummary> {
  const scope = createTenantScope(ctx);
  const member = await prisma.organizationMembership.findFirst({
    where: scope.where({ id: membershipId }),
    include: {
      user: {
        select: {
          id: true,
          firstName: true,
          lastName: true,
          email: true,
        },
      },
      roles: {
        where: { organizationId: ctx.organizationId },
        include: {
          role: { select: { id: true, name: true } },
        },
      },
    },
  });

  if (!member) {
    throw new TenantResourceNotFoundError("Membership not found");
  }
  scope.assertOwned(member.organizationId);

  return {
    id: member.id,
    organizationId: member.organizationId,
    status: member.status,
    joinedAt: member.joinedAt,
    createdAt: member.createdAt,
    updatedAt: member.updatedAt,
    user: member.user,
    roles: member.roles.map((mr) => mr.role),
  };
}

async function assertNotLastActiveOwner(
  organizationId: string,
  targetMembershipId: string,
): Promise<void> {
  const holdsOwner = await prisma.membershipRole.findFirst({
    where: {
      membershipId: targetMembershipId,
      organizationId,
      role: {
        name: "OWNER",
        isSystemManaged: true,
      },
    },
    select: { roleId: true },
  });

  if (!holdsOwner) return;

  const otherActiveOwners = await prisma.membershipRole.count({
    where: {
      organizationId,
      membershipId: { not: targetMembershipId },
      membership: { status: "ACTIVE" },
      role: {
        name: "OWNER",
        isSystemManaged: true,
      },
    },
  });

  if (otherActiveOwners === 0) {
    throw new OwnerProtectionError();
  }
}

/**
 * Transitions a membership status between ACTIVE and SUSPENDED within the active organization.
 * Protects the last active OWNER from suspension.
 */
export async function updateOrganizationMemberStatus(
  ctx: OrganizationContext,
  membershipId: string,
  input: UpdateMembershipStatusInput,
): Promise<SafeMemberSummary> {
  const scope = createTenantScope(ctx);
  const existing = await prisma.organizationMembership.findFirst({
    where: scope.where({ id: membershipId }),
    select: { id: true, organizationId: true, status: true },
  });

  if (!existing) {
    throw new TenantResourceNotFoundError("Membership not found");
  }
  scope.assertOwned(existing.organizationId);

  if (existing.status === "REMOVED") {
    throw new OrganizationConflictError(
      "Removed memberships cannot be reactivated directly",
    );
  }

  if (input.status === "SUSPENDED") {
    await assertNotLastActiveOwner(ctx.organizationId, existing.id);
  }

  await prisma.organizationMembership.updateMany({
    where: scope.where({ id: existing.id }),
    data: { status: input.status },
  });

  return getOrganizationMemberById(ctx, existing.id);
}

/**
 * Soft-removes a membership (`status: "REMOVED"`) within the active organization.
 * Protects the last active OWNER and preserves User and historical financial records.
 */
export async function removeOrganizationMember(
  ctx: OrganizationContext,
  membershipId: string,
): Promise<void> {
  const scope = createTenantScope(ctx);
  const existing = await prisma.organizationMembership.findFirst({
    where: scope.where({ id: membershipId }),
    select: { id: true, organizationId: true, status: true },
  });

  if (!existing) {
    throw new TenantResourceNotFoundError("Membership not found");
  }
  scope.assertOwned(existing.organizationId);

  await assertNotLastActiveOwner(ctx.organizationId, existing.id);

  await prisma.organizationMembership.updateMany({
    where: scope.where({ id: existing.id }),
    data: { status: "REMOVED" },
  });
}
