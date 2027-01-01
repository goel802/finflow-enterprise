import type { OrganizationContext } from "../../common/types/express.js";
import { Prisma } from "../../generated/prisma/client.js";
import { prisma } from "../../infrastructure/database/prisma.js";
import { hashPassword } from "../auth/password.service.js";
import { findOrganizationUsers, safeUserSelect } from "./users.repository.js";
import type { CreateUserInput, ListUsersQuery } from "./users.schemas.js";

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
