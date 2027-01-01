import { Prisma } from "../../generated/prisma/client.js";
import { prisma } from "../../infrastructure/database/prisma.js";
import type { ListUsersQuery } from "./users.schemas.js";

export const safeUserSelect = {
  id: true,
  firstName: true,
  lastName: true,
  email: true,
  status: true,
  emailVerifiedAt: true,
  createdAt: true,
  updatedAt: true,
} satisfies Prisma.UserSelect;

export async function findOrganizationUsers(
  organizationId: string,
  query: ListUsersQuery,
) {
  const userFilter: Prisma.UserWhereInput = {
    ...(query.status ? { status: query.status } : {}),
    ...(query.search && query.search.length > 0
      ? {
          OR: [
            { firstName: { contains: query.search, mode: "insensitive" } },
            { lastName: { contains: query.search, mode: "insensitive" } },
            { email: { contains: query.search, mode: "insensitive" } },
          ],
        }
      : {}),
  };

  const where: Prisma.OrganizationMembershipWhereInput = {
    organizationId,
    ...(query.membershipStatus ? { status: query.membershipStatus } : {}),
    user: { is: userFilter },
  };

  const skip = (query.page - 1) * query.limit;
  const orderBy: Prisma.OrganizationMembershipOrderByWithRelationInput[] =
    query.sortBy === "createdAt"
      ? [{ createdAt: query.sortOrder }, { id: query.sortOrder }]
      : [{ user: { [query.sortBy]: query.sortOrder } }, { id: query.sortOrder }];

  const [rows, total] = await Promise.all([
    prisma.organizationMembership.findMany({
      where,
      skip,
      take: query.limit,
      orderBy,
      select: {
        id: true,
        status: true,
        joinedAt: true,
        createdAt: true,
        user: { select: safeUserSelect },
        roles: {
          where: { organizationId },
          select: {
            role: {
              select: {
                id: true,
                name: true,
              },
            },
          },
        },
      },
    }),
    prisma.organizationMembership.count({ where }),
  ]);

  return { rows, total };
}

export async function findOrganizationUserById(
  organizationId: string,
  userId: string,
) {
  return prisma.organizationMembership.findUnique({
    where: {
      userId_organizationId: {
        userId,
        organizationId,
      },
    },
    select: {
      id: true,
      status: true,
      joinedAt: true,
      createdAt: true,
      updatedAt: true,
      user: { select: safeUserSelect },
      roles: {
        where: { organizationId },
        select: {
          role: {
            select: {
              id: true,
              name: true,
            },
          },
        },
      },
    },
  });
}
