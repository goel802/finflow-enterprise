import { prisma } from "../../infrastructure/database/prisma.js";
import type { AuthUserRecord } from "./auth.service.js";

export interface AuthSessionRecord {
  id: string;
  userId: string;
  refreshTokenHash: string;
  tokenFamilyId: string;
  userAgent: string | null;
  ipAddress: string | null;
  expiresAt: Date;
  revokedAt: Date | null;
  lastUsedAt: Date | null;
  createdAt: Date;
}

export interface AuthSessionWithUser extends AuthSessionRecord {
  user: AuthUserRecord;
}

export interface CreateAuthSessionInput {
  userId: string;
  refreshTokenHash: string;
  tokenFamilyId: string;
  userAgent: string | null;
  ipAddress: string | null;
  expiresAt: Date;
}

export interface RotateAuthSessionInput {
  sessionId: string;
  userId: string;
  tokenFamilyId: string;
  newRefreshTokenHash: string;
  newExpiresAt: Date;
  userAgent: string | null;
  ipAddress: string | null;
  now: Date;
}

export interface AuthSessionRepository {
  createSession(input: CreateAuthSessionInput): Promise<AuthSessionRecord>;
  findSessionByTokenHash(
    tokenHash: string,
  ): Promise<AuthSessionWithUser | null>;
  rotateSessionAtomically(
    input: RotateAuthSessionInput,
  ): Promise<AuthSessionRecord | null>;
  revokeTokenFamily(tokenFamilyId: string, revokedAt: Date): Promise<number>;
  listUserSessions?(userId: string): Promise<AuthSessionRecord[]>;
  findSessionById?(sessionId: string): Promise<AuthSessionRecord | null>;
  revokeSessionById?(
    sessionId: string,
    userId: string,
    revokedAt: Date,
  ): Promise<boolean>;
  revokeAllUserSessions?(userId: string, revokedAt: Date): Promise<number>;
}

export const prismaAuthSessionRepository: AuthSessionRepository = {
  async createSession(
    input: CreateAuthSessionInput,
  ): Promise<AuthSessionRecord> {
    return prisma.authSession.create({
      data: {
        userId: input.userId,
        refreshTokenHash: input.refreshTokenHash,
        tokenFamilyId: input.tokenFamilyId,
        userAgent: input.userAgent,
        ipAddress: input.ipAddress,
        expiresAt: input.expiresAt,
      },
    });
  },

  async findSessionByTokenHash(
    tokenHash: string,
  ): Promise<AuthSessionWithUser | null> {
    return prisma.authSession.findUnique({
      where: { refreshTokenHash: tokenHash },
      include: {
        user: {
          select: {
            id: true,
            email: true,
            firstName: true,
            lastName: true,
            passwordHash: true,
            status: true,
          },
        },
      },
    });
  },

  async rotateSessionAtomically(
    input: RotateAuthSessionInput,
  ): Promise<AuthSessionRecord | null> {
    return prisma.$transaction(async (tx) => {
      const updated = await tx.authSession.updateMany({
        where: {
          id: input.sessionId,
          revokedAt: null,
        },
        data: {
          revokedAt: input.now,
          lastUsedAt: input.now,
        },
      });

      if (updated.count !== 1) {
        return null;
      }

      return tx.authSession.create({
        data: {
          userId: input.userId,
          refreshTokenHash: input.newRefreshTokenHash,
          tokenFamilyId: input.tokenFamilyId,
          userAgent: input.userAgent,
          ipAddress: input.ipAddress,
          expiresAt: input.newExpiresAt,
          lastUsedAt: input.now,
        },
      });
    });
  },

  async revokeTokenFamily(
    tokenFamilyId: string,
    revokedAt: Date,
  ): Promise<number> {
    const result = await prisma.authSession.updateMany({
      where: {
        tokenFamilyId,
        revokedAt: null,
      },
      data: {
        revokedAt,
      },
    });
    return result.count;
  },

  async listUserSessions(userId: string): Promise<AuthSessionRecord[]> {
    return prisma.authSession.findMany({
      where: { userId },
      orderBy: { createdAt: "desc" },
    });
  },

  async findSessionById(sessionId: string): Promise<AuthSessionRecord | null> {
    return prisma.authSession.findUnique({
      where: { id: sessionId },
    });
  },

  async revokeSessionById(
    sessionId: string,
    userId: string,
    revokedAt: Date,
  ): Promise<boolean> {
    const result = await prisma.authSession.updateMany({
      where: {
        id: sessionId,
        userId,
        revokedAt: null,
      },
      data: {
        revokedAt,
      },
    });
    return result.count > 0;
  },

  async revokeAllUserSessions(
    userId: string,
    revokedAt: Date,
  ): Promise<number> {
    const result = await prisma.authSession.updateMany({
      where: {
        userId,
        revokedAt: null,
      },
      data: {
        revokedAt,
      },
    });
    return result.count;
  },
};
