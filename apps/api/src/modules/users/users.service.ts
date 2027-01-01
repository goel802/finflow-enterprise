import type { OrganizationContext } from "../../common/types/express.js";
import { Prisma } from "../../generated/prisma/client.js";
import { prisma } from "../../infrastructure/database/prisma.js";
import { TenantResourceNotFoundError } from "../../infrastructure/database/tenant-scope.js";
import { hashPassword } from "../auth/password.service.js";
import {
  findOrganizationUserById,
  findOrganizationUsers,
  safeUserSelect,
} from "./users.repository.js";
import type {
  CreateUserInput,
  ListUsersQuery,
  UpdateUserProfileInput,
  UpdateUserStatusInput,
} from "./users.schemas.js";

export class UserServiceError extends Error {
  public readonly statusCode: number;
  public readonly code: string;

  constructor(code: string, message: string, statusCode = 400) {
    super(message);
    this.name = "UserServiceError";
    this.code = code;
    this.statusCode = statusCode;
  }
}

export async function createOrganizationUser(
  ctx: OrganizationContext,
  input: CreateUserInput,
) {
  const normalizedEmail = input.email.trim().toLowerCase();
  const passwordHash = await hashPassword(input.password);

  try {
    const result = await prisma.$transaction(async (tx) => {
      const existing = await tx.user.findUnique({
        where: { email: normalizedEmail },
        select: { id: true },
      });

      if (existing) {
        throw new UserServiceError(
          "EMAIL_ALREADY_EXISTS",
          "A user with this email already exists",
          409,
        );
      }

      const user = await tx.user.create({
        data: {
          firstName: input.firstName,
          lastName: input.lastName,
          email: normalizedEmail,
          passwordHash,
          status: "ACTIVE",
        },
        select: safeUserSelect,
      });

      const membership = await tx.organizationMembership.create({
        data: {
          userId: user.id,
          organizationId: ctx.organizationId,
          status: "ACTIVE",
          joinedAt: new Date(),
        },
        select: {
          id: true,
          status: true,
          joinedAt: true,
          organizationId: true,
        },
      });

      return {
        ...user,
        membership,
        roles: [] as Array<{ id: string; name: string }>,
      };
    });

    return result;
  } catch (error) {
    if (
      error instanceof Prisma.PrismaClientKnownRequestError &&
      error.code === "P2002"
    ) {
      throw new UserServiceError(
        "EMAIL_ALREADY_EXISTS",
        "A user with this email already exists",
        409,
      );
    }
    throw error;
  }
}

export async function listOrganizationUsers(
  ctx: OrganizationContext,
  query: ListUsersQuery,
) {
  const { rows, total } = await findOrganizationUsers(ctx.organizationId, query);

  return {
    items: rows.map((row) => ({
      ...row.user,
      membership: {
        id: row.id,
        status: row.status,
        joinedAt: row.joinedAt,
        organizationId: ctx.organizationId,
      },
      roles: row.roles.map((r) => ({
        id: r.role.id,
        name: r.role.name,
      })),
    })),
    pagination: {
      page: query.page,
      limit: query.limit,
      total,
      totalPages: total === 0 ? 0 : Math.ceil(total / query.limit),
    },
  };
}

export async function getOrganizationUserById(
  ctx: OrganizationContext,
  userId: string,
) {
  const row = await findOrganizationUserById(ctx.organizationId, userId);
  if (!row) {
    throw new TenantResourceNotFoundError("User not found");
  }

  return {
    ...row.user,
    membership: {
      id: row.id,
      status: row.status,
      joinedAt: row.joinedAt,
      organizationId: ctx.organizationId,
    },
    roles: row.roles.map((r) => ({
      id: r.role.id,
      name: r.role.name,
    })),
  };
}

export async function updateOrganizationUserProfile(
  ctx: OrganizationContext,
  userId: string,
  input: UpdateUserProfileInput,
) {
  const existing = await findOrganizationUserById(ctx.organizationId, userId);
  if (!existing) {
    throw new TenantResourceNotFoundError("User not found");
  }

  await prisma.user.update({
    where: { id: userId },
    data: {
      ...(input.firstName !== undefined ? { firstName: input.firstName } : {}),
      ...(input.lastName !== undefined ? { lastName: input.lastName } : {}),
    },
  });

  return getOrganizationUserById(ctx, userId);
}

/**
 * Activates or suspends a user's membership within the active organization.
 * - Protects the last active OWNER in the organization (409).
 * - On SUSPENDED: revokes all active AuthSession rows for the user atomically
 *   so refresh tokens can no longer be exchanged.
 */
export async function updateOrganizationUserStatus(
  ctx: OrganizationContext,
  userId: string,
  input: UpdateUserStatusInput,
) {
  const previousStatus = await prisma.$transaction(async (tx) => {
    const membership = await tx.organizationMembership.findUnique({
      where: {
        userId_organizationId: {
          userId,
          organizationId: ctx.organizationId,
        },
      },
      select: {
        id: true,
        status: true,
        roles: {
          where: { organizationId: ctx.organizationId },
          select: { role: { select: { name: true } } },
        },
      },
    });

    if (!membership) {
      throw new TenantResourceNotFoundError("User not found");
    }

    if (membership.status === input.status) {
      return membership.status;
    }

    if (input.status === "SUSPENDED") {
      const isOwner = membership.roles.some((r) => r.role.name === "OWNER");
      if (isOwner) {
        const activeOwners = await tx.organizationMembership.count({
          where: {
            organizationId: ctx.organizationId,
            status: "ACTIVE",
            roles: {
              some: {
                organizationId: ctx.organizationId,
                role: { name: "OWNER" },
              },
            },
          },
        });
        if (activeOwners <= 1) {
          throw new UserServiceError(
            "LAST_OWNER_PROTECTION",
            "Cannot suspend the last active organization owner",
            409,
          );
        }
      }

      // Revoke active refresh sessions immediately on suspension
      await tx.authSession.updateMany({
        where: { userId, revokedAt: null },
        data: { revokedAt: new Date() },
      });
    }

    await tx.organizationMembership.update({
      where: { id: membership.id },
      data: { status: input.status },
    });

    return membership.status;
  });

  const updated = await getOrganizationUserById(ctx, userId);
  return { user: updated, previousStatus };
}
