import { randomBytes } from "node:crypto";
import type { OrganizationContext } from "../../common/types/express.js";
import { hashAuthToken, normalizeEmail } from "../../common/utils/auth-crypto.js";
import { env } from "../../config/env.js";
import { prisma } from "../../infrastructure/database/prisma.js";
import { TenantResourceNotFoundError } from "../../infrastructure/database/tenant-scope.js";
import {
  defaultEmailProvider,
  type EmailProvider,
} from "../../infrastructure/email/email.provider.js";
import { hashPassword } from "../auth/password.service.js";
import type {
  AcceptInvitationInput,
  CreateInvitationInput,
  ListInvitationsQuery,
} from "./invitations.schemas.js";

export class InvitationValidationError extends Error {
  public readonly statusCode = 400;

  constructor(message: string) {
    super(message);
    this.name = "InvitationValidationError";
  }
}

export class InvitationForbiddenError extends Error {
  public readonly statusCode = 403;

  constructor(message: string) {
    super(message);
    this.name = "InvitationForbiddenError";
  }
}

export class InvitationConflictError extends Error {
  public readonly statusCode = 409;

  constructor(message: string) {
    super(message);
    this.name = "InvitationConflictError";
  }
}

export class InvitationTokenError extends Error {
  public readonly statusCode = 401;

  constructor(message = "Invalid or expired invitation") {
    super(message);
    this.name = "InvitationTokenError";
  }
}

export type DerivedInvitationStatus =
  | "pending"
  | "accepted"
  | "expired"
  | "revoked";

export interface SafeInvitationSummary {
  id: string;
  organizationId: string;
  email: string;
  status: DerivedInvitationStatus;
  expiresAt: Date;
  acceptedAt: Date | null;
  revokedAt: Date | null;
  createdAt: Date;
  invitedBy: {
    id: string;
    firstName: string;
    lastName: string;
    email: string;
  };
  roles: Array<{ id: string; name: string }>;
}

export interface InvitationServiceDependencies {
  emailProvider?: EmailProvider;
}

function deriveStatus(inv: {
  acceptedAt: Date | null;
  revokedAt: Date | null;
  expiresAt: Date;
}): DerivedInvitationStatus {
  if (inv.revokedAt !== null) return "revoked";
  if (inv.acceptedAt !== null) return "accepted";
  if (inv.expiresAt.getTime() <= Date.now()) return "expired";
  return "pending";
}

function generateInvitationToken(): { rawToken: string; tokenHash: string } {
  const rawToken = randomBytes(32).toString("base64url");
  return { rawToken, tokenHash: hashAuthToken(rawToken) };
}

export async function createOrganizationInvitation(
  ctx: OrganizationContext,
  input: CreateInvitationInput,
  deps?: InvitationServiceDependencies,
): Promise<{ invitation: SafeInvitationSummary; emailDelivered: boolean }> {
  const email = normalizeEmail(input.email);
  const emailProvider = deps?.emailProvider ?? defaultEmailProvider;

  // Validate all requested roles belong to the active organization and none is OWNER
  const roles = await prisma.role.findMany({
    where: {
      id: { in: input.roleIds },
      organizationId: ctx.organizationId,
    },
    select: { id: true, name: true, isSystemManaged: true },
  });

  if (roles.length !== input.roleIds.length) {
    throw new InvitationValidationError(
      "One or more role IDs do not belong to this organization",
    );
  }

  if (roles.some((r) => r.isSystemManaged && r.name === "OWNER")) {
    throw new InvitationForbiddenError(
      "Invitations cannot grant the OWNER role directly",
    );
  }

  // Reject if user already has an ACTIVE membership in this organization
  const existingUser = await prisma.user.findUnique({
    where: { email },
    select: { id: true },
  });

  if (existingUser) {
    const existingMembership = await prisma.organizationMembership.findUnique({
      where: {
        userId_organizationId: {
          userId: existingUser.id,
          organizationId: ctx.organizationId,
        },
      },
      select: { status: true },
    });
    if (existingMembership?.status === "ACTIVE") {
      throw new InvitationConflictError(
        "User is already an active member of this organization",
      );
    }
  }

  // Prevent duplicate active pending invitations
  const now = new Date();
  const duplicatePending = await prisma.invitation.findFirst({
    where: {
      organizationId: ctx.organizationId,
      email,
      acceptedAt: null,
      revokedAt: null,
      expiresAt: { gt: now },
    },
    select: { id: true },
  });

  if (duplicatePending) {
    throw new InvitationConflictError(
      "An active invitation already exists for this email",
    );
  }

  const { rawToken, tokenHash } = generateInvitationToken();
  const expiresInDays = env.INVITATION_EXPIRES_IN_DAYS;
  const expiresAt = new Date(
    now.getTime() + expiresInDays * 24 * 60 * 60 * 1000,
  );

  const created = await prisma.$transaction(async (tx) => {
    const inv = await tx.invitation.create({
      data: {
        organizationId: ctx.organizationId,
        email,
        invitationTokenHash: tokenHash,
        message: input.message ?? null,
        expiresAt,
        invitedByUserId: ctx.userId,
      },
      include: {
        organization: { select: { name: true } },
        invitedByUser: {
          select: { id: true, firstName: true, lastName: true, email: true },
        },
      },
    });

    await tx.invitationRole.createMany({
      data: roles.map((r) => ({
        invitationId: inv.id,
        roleId: r.id,
        organizationId: ctx.organizationId,
      })),
    });

    return inv;
  });

  const invitationUrl = `${env.CLIENT_URL}/accept-invitation?token=${encodeURIComponent(rawToken)}`;
  const delivery = await emailProvider.sendOrganizationInvitationEmail({
    to: email,
    organizationName: created.organization.name,
    inviterName: `${created.invitedByUser.firstName} ${created.invitedByUser.lastName}`,
    invitationUrl,
    expiresInDays,
    message: created.message,
  });

  return {
    invitation: {
      id: created.id,
      organizationId: created.organizationId,
      email: created.email,
      status: deriveStatus(created),
      expiresAt: created.expiresAt,
      acceptedAt: created.acceptedAt,
      revokedAt: created.revokedAt,
      createdAt: created.createdAt,
      invitedBy: created.invitedByUser,
      roles: roles.map((r) => ({ id: r.id, name: r.name })),
    },
    emailDelivered: delivery.delivered,
  };
}

export async function listOrganizationInvitations(
  ctx: OrganizationContext,
  query: ListInvitationsQuery,
): Promise<{
  invitations: SafeInvitationSummary[];
  pagination: {
    page: number;
    pageSize: number;
    total: number;
    totalPages: number;
  };
}> {
  const now = new Date();
  const statusFilter =
    query.status === "revoked"
      ? { revokedAt: { not: null } }
      : query.status === "accepted"
        ? { acceptedAt: { not: null }, revokedAt: null }
        : query.status === "expired"
          ? { acceptedAt: null, revokedAt: null, expiresAt: { lte: now } }
          : query.status === "pending"
            ? { acceptedAt: null, revokedAt: null, expiresAt: { gt: now } }
            : {};

  const where = {
    organizationId: ctx.organizationId,
    ...statusFilter,
    ...(query.search
      ? {
          email: {
            contains: query.search,
            mode: "insensitive" as const,
          },
        }
      : {}),
  };

  const [total, rows] = await prisma.$transaction([
    prisma.invitation.count({ where }),
    prisma.invitation.findMany({
      where,
      skip: (query.page - 1) * query.pageSize,
      take: query.pageSize,
      orderBy: { createdAt: "desc" },
      include: {
        invitedByUser: {
          select: { id: true, firstName: true, lastName: true, email: true },
        },
        roles: {
          include: {
            role: { select: { id: true, name: true } },
          },
        },
      },
    }),
  ]);

  return {
    invitations: rows.map((inv) => ({
      id: inv.id,
      organizationId: inv.organizationId,
      email: inv.email,
      status: deriveStatus(inv),
      expiresAt: inv.expiresAt,
      acceptedAt: inv.acceptedAt,
      revokedAt: inv.revokedAt,
      createdAt: inv.createdAt,
      invitedBy: inv.invitedByUser,
      roles: inv.roles.map((ir) => ir.role),
    })),
    pagination: {
      page: query.page,
      pageSize: query.pageSize,
      total,
      totalPages: Math.max(1, Math.ceil(total / query.pageSize)),
    },
  };
}

export async function resendOrganizationInvitation(
  ctx: OrganizationContext,
  invitationId: string,
  deps?: InvitationServiceDependencies,
): Promise<{ invitation: SafeInvitationSummary; emailDelivered: boolean }> {
  const emailProvider = deps?.emailProvider ?? defaultEmailProvider;
  const existing = await prisma.invitation.findFirst({
    where: {
      id: invitationId,
      organizationId: ctx.organizationId,
    },
    include: {
      organization: { select: { name: true } },
      invitedByUser: {
        select: { id: true, firstName: true, lastName: true, email: true },
      },
      roles: {
        include: { role: { select: { id: true, name: true } } },
      },
    },
  });

  if (!existing) {
    throw new TenantResourceNotFoundError("Invitation not found");
  }

  if (existing.acceptedAt !== null) {
    throw new InvitationConflictError("Accepted invitations cannot be resent");
  }
  if (existing.revokedAt !== null) {
    throw new InvitationConflictError("Revoked invitations cannot be resent");
  }

  const { rawToken, tokenHash } = generateInvitationToken();
  const expiresInDays = env.INVITATION_EXPIRES_IN_DAYS;
  const newExpiresAt = new Date(
    Date.now() + expiresInDays * 24 * 60 * 60 * 1000,
  );

  const updated = await prisma.invitation.update({
    where: { id: existing.id },
    data: {
      invitationTokenHash: tokenHash,
      expiresAt: newExpiresAt,
    },
  });

  const invitationUrl = `${env.CLIENT_URL}/accept-invitation?token=${encodeURIComponent(rawToken)}`;
  const delivery = await emailProvider.sendOrganizationInvitationEmail({
    to: existing.email,
    organizationName: existing.organization.name,
    inviterName: `${existing.invitedByUser.firstName} ${existing.invitedByUser.lastName}`,
    invitationUrl,
    expiresInDays,
    message: existing.message,
  });

  return {
    invitation: {
      id: updated.id,
      organizationId: updated.organizationId,
      email: updated.email,
      status: deriveStatus(updated),
      expiresAt: updated.expiresAt,
      acceptedAt: updated.acceptedAt,
      revokedAt: updated.revokedAt,
      createdAt: updated.createdAt,
      invitedBy: existing.invitedByUser,
      roles: existing.roles.map((ir) => ir.role),
    },
    emailDelivered: delivery.delivered,
  };
}

export async function revokeOrganizationInvitation(
  ctx: OrganizationContext,
  invitationId: string,
): Promise<void> {
  const existing = await prisma.invitation.findFirst({
    where: {
      id: invitationId,
      organizationId: ctx.organizationId,
    },
    select: { id: true, acceptedAt: true, revokedAt: true },
  });

  if (!existing) {
    throw new TenantResourceNotFoundError("Invitation not found");
  }

  if (existing.acceptedAt !== null) {
    throw new InvitationConflictError("Accepted invitations cannot be revoked");
  }

  if (existing.revokedAt === null) {
    await prisma.invitation.updateMany({
      where: {
        id: existing.id,
        organizationId: ctx.organizationId,
        revokedAt: null,
      },
      data: { revokedAt: new Date() },
    });
  }
}

export async function acceptOrganizationInvitation(
  input: AcceptInvitationInput,
  authenticatedUserId: string | null,
): Promise<{
  userId: string;
  organizationId: string;
  membershipId: string;
  roles: Array<{ id: string; name: string }>;
}> {
  const tokenHash = hashAuthToken(input.token);
  const now = new Date();

  const existingInv = await prisma.invitation.findUnique({
    where: { invitationTokenHash: tokenHash },
    select: { email: true },
  });
  if (!existingInv) {
    throw new InvitationTokenError();
  }

  const existingUserPrecheck = await prisma.user.findUnique({
    where: { email: existingInv.email },
    select: { id: true, status: true },
  });

  let newUserPasswordHash: string | null = null;
  if (!existingUserPrecheck) {
    if (!input.password) {
      throw new InvitationValidationError(
        "Password is required to create a new account",
      );
    }
    newUserPasswordHash = await hashPassword(input.password);
  }

  return prisma.$transaction(async (tx) => {
    const invitation = await tx.invitation.findUnique({
      where: { invitationTokenHash: tokenHash },
      include: {
        roles: {
          include: {
            role: { select: { id: true, name: true, organizationId: true } },
          },
        },
      },
    });

    if (
      !invitation ||
      invitation.revokedAt !== null ||
      invitation.acceptedAt !== null ||
      invitation.expiresAt.getTime() <= now.getTime()
    ) {
      throw new InvitationTokenError();
    }

    // Atomic conditional claim to prevent concurrent acceptance / replay
    const claimed = await tx.invitation.updateMany({
      where: {
        id: invitation.id,
        acceptedAt: null,
        revokedAt: null,
      },
      data: { acceptedAt: now },
    });
    if (claimed.count !== 1) {
      throw new InvitationTokenError();
    }

    let targetUserId: string;
    const existingUser = await tx.user.findUnique({
      where: { email: invitation.email },
      select: { id: true, status: true },
    });

    if (existingUser) {
      if (!authenticatedUserId || authenticatedUserId !== existingUser.id) {
        throw new InvitationForbiddenError(
          "Authenticated account email does not match this invitation",
        );
      }
      if (existingUser.status !== "ACTIVE") {
        throw new InvitationForbiddenError("Account is not eligible");
      }
      targetUserId = existingUser.id;
    } else {
      if (!newUserPasswordHash) {
        throw new InvitationValidationError(
          "Password is required to create a new account",
        );
      }
      const createdUser = await tx.user.create({
        data: {
          email: invitation.email,
          passwordHash: newUserPasswordHash,
          firstName: input.firstName?.trim() || "Invited",
          lastName: input.lastName?.trim() || "Member",
          status: "ACTIVE",
          emailVerifiedAt: now,
        },
        select: { id: true },
      });
      targetUserId = createdUser.id;
    }

    const membership = await tx.organizationMembership.upsert({
      where: {
        userId_organizationId: {
          userId: targetUserId,
          organizationId: invitation.organizationId,
        },
      },
      update: {
        status: "ACTIVE",
        joinedAt: now,
      },
      create: {
        userId: targetUserId,
        organizationId: invitation.organizationId,
        status: "ACTIVE",
        joinedAt: now,
      },
      select: { id: true },
    });

    const validRoles = invitation.roles
      .map((ir) => ir.role)
      .filter((r) => r.organizationId === invitation.organizationId);

    if (validRoles.length > 0) {
      await tx.membershipRole.createMany({
        data: validRoles.map((r) => ({
          membershipId: membership.id,
          roleId: r.id,
          organizationId: invitation.organizationId,
        })),
        skipDuplicates: true,
      });
    }

    return {
      userId: targetUserId,
      organizationId: invitation.organizationId,
      membershipId: membership.id,
      roles: validRoles.map((r) => ({ id: r.id, name: r.name })),
    };
  });
}
