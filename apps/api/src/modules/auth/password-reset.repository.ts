import { prisma } from "../../infrastructure/database/prisma.js";

export interface PasswordResetTokenRecord {
  id: string;
  userId: string;
  tokenHash: string;
  expiresAt: Date;
  usedAt: Date | null;
  createdAt: Date;
}

export type ConsumeResetTokenResult =
  | "ok"
  | "invalid"
  | "expired"
  | "ineligible";

export interface PasswordResetRepository {
  createResetToken(input: {
    userId: string;
    tokenHash: string;
    expiresAt: Date;
  }): Promise<PasswordResetTokenRecord>;
  consumeResetTokenAndUpdatePassword(input: {
    tokenHash: string;
    newPasswordHash: string;
    now: Date;
  }): Promise<ConsumeResetTokenResult>;
}

export const prismaPasswordResetRepository: PasswordResetRepository = {
  async createResetToken(input): Promise<PasswordResetTokenRecord> {
    return prisma.passwordResetToken.create({
      data: {
        userId: input.userId,
        tokenHash: input.tokenHash,
        expiresAt: input.expiresAt,
      },
    });
  },

  async consumeResetTokenAndUpdatePassword(
    input,
  ): Promise<ConsumeResetTokenResult> {
    return prisma.$transaction(async (tx) => {
      const record = await tx.passwordResetToken.findUnique({
        where: { tokenHash: input.tokenHash },
        include: {
          user: {
            select: {
              id: true,
              status: true,
            },
          },
        },
      });

      if (!record || record.usedAt !== null) {
        return "invalid";
      }

      if (record.expiresAt.getTime() <= input.now.getTime()) {
        return "expired";
      }

      if (record.user.status !== "ACTIVE") {
        return "ineligible";
      }

      // Atomic conditional mark-as-used to guard against concurrent reset attempts
      const consumed = await tx.passwordResetToken.updateMany({
        where: {
          id: record.id,
          usedAt: null,
        },
        data: {
          usedAt: input.now,
        },
      });

      if (consumed.count !== 1) {
        return "invalid";
      }

      // Invalidate any other unused reset tokens for this user
      await tx.passwordResetToken.updateMany({
        where: {
          userId: record.userId,
          usedAt: null,
        },
        data: {
          usedAt: input.now,
        },
      });

      await tx.user.update({
        where: { id: record.userId },
        data: { passwordHash: input.newPasswordHash },
      });

      // Revoke all existing sessions so other devices must re-authenticate
      await tx.authSession.updateMany({
        where: {
          userId: record.userId,
          revokedAt: null,
        },
        data: {
          revokedAt: input.now,
        },
      });

      return "ok";
    });
  },
};
