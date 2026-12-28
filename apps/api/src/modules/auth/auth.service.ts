import { randomBytes, randomUUID } from "node:crypto";
import { hashAuthToken, normalizeEmail } from "../../common/utils/auth-crypto.js";
import { env } from "../../config/env.js";
import type { UserStatus } from "../../generated/prisma/enums.js";
import { prisma } from "../../infrastructure/database/prisma.js";
import {
  defaultEmailProvider,
  type EmailProvider,
} from "../../infrastructure/email/email.provider.js";
import { hashPassword, verifyPassword } from "./password.service.js";
import type { SecurityAuditLogger } from "./security-audit.service.js";
import type {
  ChangePasswordInput,
  ForgotPasswordInput,
  LoginInput,
  RegisterInput,
  ResetPasswordInput,
} from "./auth.schemas.js";
import {
  computeRefreshTokenExpiry,
  generateOpaqueRefreshToken,
  signAccessToken,
  type JwtConfig,
} from "./token.service.js";
import {
  prismaAuthSessionRepository,
  type AuthSessionRepository,
} from "./session.repository.js";
import {
  prismaPasswordResetRepository,
  type PasswordResetRepository,
} from "./password-reset.repository.js";

export interface AuthUserRecord {
  id: string;
  email: string;
  firstName: string;
  lastName: string;
  passwordHash: string;
  status: UserStatus;
}

export interface AuthUserProfile {
  id: string;
  email: string;
  firstName: string;
  lastName: string;
}

export interface CurrentUserProfile {
  id: string;
  email: string;
  firstName: string;
  lastName: string;
  status: UserStatus;
  emailVerifiedAt: Date | null;
  createdAt: Date;
}

export interface CreateAuthUserInput {
  firstName: string;
  lastName: string;
  email: string;
  passwordHash: string;
}

export interface AuthUserRepository {
  findByEmail(email: string): Promise<AuthUserRecord | null>;
  createUser?(input: CreateAuthUserInput): Promise<AuthUserRecord>;
  findById?(id: string): Promise<CurrentUserProfile | null>;
  findAuthById?(id: string): Promise<AuthUserRecord | null>;
  updatePasswordAndRevokeSessions?(
    userId: string,
    newPasswordHash: string,
    now: Date,
  ): Promise<void>;
}

export interface UserSessionSummary {
  id: string;
  userAgent: string | null;
  ipAddress: string | null;
  createdAt: Date;
  lastUsedAt: Date | null;
  expiresAt: Date;
  revokedAt: Date | null;
  isCurrent: boolean;
  status: "active" | "expired" | "revoked";
}

export interface SessionMetadata {
  userAgent: string | null;
  ipAddress: string | null;
}

export interface SecurityEvent {
  event: "refresh_token_reuse_detected";
  userId: string;
  tokenFamilyId: string;
  sessionId: string;
}

export interface AuthServiceDependencies {
  userRepository?: AuthUserRepository;
  sessionRepository?: AuthSessionRepository;
  passwordResetRepository?: PasswordResetRepository;
  emailProvider?: EmailProvider;
  jwtConfig?: Partial<JwtConfig>;
  auditLogger?: SecurityAuditLogger;
  onSecurityEvent?: (event: SecurityEvent) => void;
}

export class AuthenticationError extends Error {
  public readonly statusCode = 401;

  constructor(message = "Invalid email or password") {
    super(message);
    this.name = "AuthenticationError";
  }
}

export class AuthValidationError extends Error {
  public readonly statusCode = 400;

  constructor(message: string) {
    super(message);
    this.name = "AuthValidationError";
  }
}

export class SessionNotFoundError extends Error {
  public readonly statusCode = 404;

  constructor(message = "Session not found") {
    super(message);
    this.name = "SessionNotFoundError";
  }
}

export class EmailAlreadyExistsError extends Error {
  public readonly statusCode = 409;

  constructor(message = "An account with this email already exists") {
    super(message);
    this.name = "EmailAlreadyExistsError";
  }
}

const prismaAuthUserRepository: AuthUserRepository = {
  async findByEmail(email: string): Promise<AuthUserRecord | null> {
    return prisma.user.findUnique({
      where: { email },
      select: {
        id: true,
        email: true,
        firstName: true,
        lastName: true,
        passwordHash: true,
        status: true,
      },
    });
  },

  async createUser(input: CreateAuthUserInput): Promise<AuthUserRecord> {
    try {
      return await prisma.user.create({
        data: {
          firstName: input.firstName,
          lastName: input.lastName,
          email: input.email,
          passwordHash: input.passwordHash,
          status: "ACTIVE",
        },
        select: {
          id: true,
          email: true,
          firstName: true,
          lastName: true,
          passwordHash: true,
          status: true,
        },
      });
    } catch (error) {
      if (
        typeof error === "object" &&
        error !== null &&
        "code" in error &&
        (error as { code?: string }).code === "P2002"
      ) {
        throw new EmailAlreadyExistsError();
      }
      throw error;
    }
  },

  async findById(id: string): Promise<CurrentUserProfile | null> {
    return prisma.user.findUnique({
      where: { id },
      select: {
        id: true,
        email: true,
        firstName: true,
        lastName: true,
        status: true,
        emailVerifiedAt: true,
        createdAt: true,
      },
    });
  },

  async findAuthById(id: string): Promise<AuthUserRecord | null> {
    return prisma.user.findUnique({
      where: { id },
      select: {
        id: true,
        email: true,
        firstName: true,
        lastName: true,
        passwordHash: true,
        status: true,
      },
    });
  },

  async updatePasswordAndRevokeSessions(
    userId: string,
    newPasswordHash: string,
    now: Date,
  ): Promise<void> {
    await prisma.$transaction([
      prisma.user.update({
        where: { id: userId },
        data: { passwordHash: newPasswordHash },
      }),
      prisma.authSession.updateMany({
        where: { userId, revokedAt: null },
        data: { revokedAt: now },
      }),
    ]);
  },
};

const DUMMY_ARGON2ID_HASH =
  "$argon2id$v=19$m=19456,t=2,p=1$AAAAAAAAAAAAAAAAAAAAAA$AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA";

export async function verifyLoginCredentials(
  input: LoginInput,
  repository: AuthUserRepository = prismaAuthUserRepository,
): Promise<AuthUserProfile> {
  const normalizedEmail = normalizeEmail(input.email);
  const user = await repository.findByEmail(normalizedEmail);

  if (!user) {
    await verifyPassword(input.password, DUMMY_ARGON2ID_HASH);
    throw new AuthenticationError();
  }

  const isPasswordValid = await verifyPassword(
    input.password,
    user.passwordHash,
  );
  if (!isPasswordValid) {
    throw new AuthenticationError();
  }

  if (user.status !== "ACTIVE") {
    throw new AuthenticationError();
  }

  return {
    id: user.id,
    email: user.email,
    firstName: user.firstName,
    lastName: user.lastName,
  };
}

async function issueSessionForUser(
  user: AuthUserProfile,
  metadata: SessionMetadata,
  deps?: AuthServiceDependencies,
): Promise<{
  user: AuthUserProfile;
  accessToken: string;
  refreshToken: string;
}> {
  const accessToken = await signAccessToken(user.id, deps?.jwtConfig);
  const { rawToken, tokenHash } = generateOpaqueRefreshToken();
  const tokenFamilyId = randomUUID();
  const expiresAt = computeRefreshTokenExpiry();

  const sessionRepo = deps?.sessionRepository ?? prismaAuthSessionRepository;
  await sessionRepo.createSession({
    userId: user.id,
    refreshTokenHash: tokenHash,
    tokenFamilyId,
    userAgent: metadata.userAgent,
    ipAddress: metadata.ipAddress,
    expiresAt,
  });

  return {
    user,
    accessToken,
    refreshToken: rawToken,
  };
}

/**
 * Registers a new ACTIVE user account with Argon2id password hashing and issues
 * an initial access/refresh session.
 */
export async function registerWithCredentials(
  input: RegisterInput,
  metadata: SessionMetadata,
  deps?: AuthServiceDependencies,
): Promise<{
  user: AuthUserProfile;
  accessToken: string;
  refreshToken: string;
}> {
  const userRepo = deps?.userRepository ?? prismaAuthUserRepository;
  if (!userRepo.createUser) {
    throw new Error("AuthUserRepository.createUser is not implemented.");
  }

  const normalizedEmail = normalizeEmail(input.email);
  const existing = await userRepo.findByEmail(normalizedEmail);
  if (existing) {
    throw new EmailAlreadyExistsError();
  }

  const passwordHash = await hashPassword(input.password);
  const created = await userRepo.createUser({
    firstName: input.firstName.trim(),
    lastName: input.lastName.trim(),
    email: normalizedEmail,
    passwordHash,
  });

  return issueSessionForUser(
    {
      id: created.id,
      email: created.email,
      firstName: created.firstName,
      lastName: created.lastName,
    },
    metadata,
    deps,
  );
}

export async function loginWithCredentials(
  input: LoginInput,
  metadata: SessionMetadata,
  deps?: AuthServiceDependencies,
): Promise<{
  user: AuthUserProfile;
  accessToken: string;
  refreshToken: string;
}> {
  const user = await verifyLoginCredentials(input, deps?.userRepository);
  return issueSessionForUser(user, metadata, deps);
}

export async function refreshAuthSession(
  rawRefreshToken: string | undefined,
  metadata: SessionMetadata,
  deps?: AuthServiceDependencies,
): Promise<{
  user: AuthUserProfile;
  accessToken: string;
  refreshToken: string;
}> {
  if (!rawRefreshToken || rawRefreshToken.trim().length === 0) {
    throw new AuthenticationError("Invalid or expired session");
  }

  const incomingHash = hashAuthToken(rawRefreshToken);
  const sessionRepo = deps?.sessionRepository ?? prismaAuthSessionRepository;
  const session = await sessionRepo.findSessionByTokenHash(incomingHash);

  if (!session) {
    throw new AuthenticationError("Invalid or expired session");
  }

  // Sequential reuse of an already-rotated/revoked token indicates potential token theft.
  if (session.revokedAt !== null) {
    await sessionRepo.revokeTokenFamily(session.tokenFamilyId, new Date());
    deps?.onSecurityEvent?.({
      event: "refresh_token_reuse_detected",
      userId: session.userId,
      tokenFamilyId: session.tokenFamilyId,
      sessionId: session.id,
    });
    throw new AuthenticationError("Invalid or expired session");
  }

  if (
    session.expiresAt.getTime() <= Date.now() ||
    session.user.status !== "ACTIVE"
  ) {
    throw new AuthenticationError("Invalid or expired session");
  }

  const now = new Date();
  const { rawToken: newRawToken, tokenHash: newHash } =
    generateOpaqueRefreshToken();
  const newExpiresAt = computeRefreshTokenExpiry();

  const rotated = await sessionRepo.rotateSessionAtomically({
    sessionId: session.id,
    userId: session.userId,
    tokenFamilyId: session.tokenFamilyId,
    newRefreshTokenHash: newHash,
    newExpiresAt,
    userAgent: metadata.userAgent,
    ipAddress: metadata.ipAddress,
    now,
  });

  // Lost atomic CAS race against a concurrent refresh request; reject cleanly without revoking the winner.
  if (!rotated) {
    throw new AuthenticationError("Invalid or expired session");
  }

  const accessToken = await signAccessToken(session.userId, deps?.jwtConfig);

  return {
    user: {
      id: session.user.id,
      email: session.user.email,
      firstName: session.user.firstName,
      lastName: session.user.lastName,
    },
    accessToken,
    refreshToken: newRawToken,
  };
}

/**
 * Retrieves the current authenticated user's safe profile from PostgreSQL.
 * Rejects missing or non-ACTIVE accounts without exposing sensitive fields.
 */
export async function getCurrentAuthenticatedUser(
  userId: string,
  repository: AuthUserRepository = prismaAuthUserRepository,
): Promise<CurrentUserProfile> {
  if (!repository.findById) {
    throw new Error("AuthUserRepository.findById is not implemented.");
  }

  const user = await repository.findById(userId);
  if (!user || user.status !== "ACTIVE") {
    throw new AuthenticationError("Authentication required");
  }

  return {
    id: user.id,
    email: user.email,
    firstName: user.firstName,
    lastName: user.lastName,
    status: user.status,
    emailVerifiedAt: user.emailVerifiedAt,
    createdAt: user.createdAt,
  };
}

/**
 * Idempotently revokes the current refresh session if present and active.
 * Never revokes unrelated sessions or throws on missing/already-revoked cookies.
 */
export async function logoutSession(
  rawRefreshToken: string | undefined,
  deps?: AuthServiceDependencies,
): Promise<void> {
  if (!rawRefreshToken || rawRefreshToken.trim().length === 0) {
    return;
  }

  const tokenHash = hashAuthToken(rawRefreshToken);
  const sessionRepo = deps?.sessionRepository ?? prismaAuthSessionRepository;
  const session = await sessionRepo.findSessionByTokenHash(tokenHash);

  if (!session || session.revokedAt !== null) {
    return;
  }

  if (sessionRepo.revokeSessionById) {
    await sessionRepo.revokeSessionById(
      session.id,
      session.userId,
      new Date(),
    );
  }
}

/**
 * Lists sessions belonging strictly to the authenticated user without exposing token hashes.
 */
export async function listUserSessions(
  userId: string,
  currentRawRefreshToken: string | undefined,
  deps?: AuthServiceDependencies,
): Promise<UserSessionSummary[]> {
  const sessionRepo = deps?.sessionRepository ?? prismaAuthSessionRepository;
  if (!sessionRepo.listUserSessions) {
    throw new Error("AuthSessionRepository.listUserSessions is not implemented.");
  }

  const currentHash = currentRawRefreshToken
    ? hashAuthToken(currentRawRefreshToken)
    : null;
  const sessions = await sessionRepo.listUserSessions(userId);
  const nowMs = Date.now();

  return sessions.map((s) => {
    const status =
      s.revokedAt !== null
        ? "revoked"
        : s.expiresAt.getTime() <= nowMs
          ? "expired"
          : "active";

    return {
      id: s.id,
      userAgent: s.userAgent,
      ipAddress: s.ipAddress,
      createdAt: s.createdAt,
      lastUsedAt: s.lastUsedAt,
      expiresAt: s.expiresAt,
      revokedAt: s.revokedAt,
      isCurrent: currentHash !== null && s.refreshTokenHash === currentHash,
      status,
    };
  });
}

/**
 * Revokes a single session owned by the authenticated user.
 * Returns a consistent 404 SessionNotFoundError if missing or owned by another user.
 */
export async function revokeUserSession(
  userId: string,
  sessionId: string,
  currentRawRefreshToken: string | undefined,
  deps?: AuthServiceDependencies,
): Promise<{ isCurrentSession: boolean }> {
  const sessionRepo = deps?.sessionRepository ?? prismaAuthSessionRepository;
  if (!sessionRepo.findSessionById || !sessionRepo.revokeSessionById) {
    throw new Error("AuthSessionRepository session revocation is not implemented.");
  }

  const session = await sessionRepo.findSessionById(sessionId);
  if (!session || session.userId !== userId) {
    throw new SessionNotFoundError();
  }

  const currentHash = currentRawRefreshToken
    ? hashAuthToken(currentRawRefreshToken)
    : null;
  const isCurrentSession =
    currentHash !== null && session.refreshTokenHash === currentHash;

  if (session.revokedAt === null) {
    await sessionRepo.revokeSessionById(session.id, userId, new Date());
  }

  return { isCurrentSession };
}

/**
 * Initiates a password reset flow without leaking account existence.
 * Generates a 256-bit random token, stores only its SHA-256 hash, and delegates
 * delivery to the configured EmailProvider abstraction.
 */
export async function requestPasswordReset(
  input: ForgotPasswordInput,
  deps?: AuthServiceDependencies,
): Promise<{ emailDelivered: boolean }> {
  const userRepo = deps?.userRepository ?? prismaAuthUserRepository;
  const resetRepo =
    deps?.passwordResetRepository ?? prismaPasswordResetRepository;
  const emailProvider = deps?.emailProvider ?? defaultEmailProvider;

  const user = await userRepo.findByEmail(normalizeEmail(input.email));
  if (!user || user.status !== "ACTIVE") {
    return { emailDelivered: false };
  }

  const rawToken = randomBytes(32).toString("base64url");
  const tokenHash = hashAuthToken(rawToken);
  const expiresInMinutes = env.PASSWORD_RESET_EXPIRES_IN_MINUTES;
  const expiresAt = new Date(Date.now() + expiresInMinutes * 60 * 1000);

  await resetRepo.createResetToken({
    userId: user.id,
    tokenHash,
    expiresAt,
  });

  const resetUrl = `${env.CLIENT_URL}/reset-password?token=${encodeURIComponent(rawToken)}`;
  const delivery = await emailProvider.sendPasswordResetEmail({
    to: user.email,
    firstName: user.firstName,
    resetUrl,
    expiresInMinutes,
  });

  return { emailDelivered: delivery.delivered };
}

/**
 * Consumes a single-use password reset token, updates the user's Argon2id password,
 * and revokes all existing sessions atomically.
 */
export async function resetPasswordWithToken(
  input: ResetPasswordInput,
  deps?: AuthServiceDependencies,
): Promise<void> {
  const resetRepo =
    deps?.passwordResetRepository ?? prismaPasswordResetRepository;
  const tokenHash = hashAuthToken(input.token);
  const newPasswordHash = await hashPassword(input.newPassword);

  const result = await resetRepo.consumeResetTokenAndUpdatePassword({
    tokenHash,
    newPasswordHash,
    now: new Date(),
  });

  if (result !== "ok") {
    throw new AuthenticationError("Invalid or expired password reset token");
  }
}

/**
 * Changes the authenticated user's password after verifying currentPassword,
 * preventing password reuse, and revoking all existing sessions.
 */
export async function changeUserPassword(
  userId: string,
  input: ChangePasswordInput,
  deps?: AuthServiceDependencies,
): Promise<void> {
  const userRepo = deps?.userRepository ?? prismaAuthUserRepository;
  if (!userRepo.findAuthById || !userRepo.updatePasswordAndRevokeSessions) {
    throw new Error("AuthUserRepository password update methods are not implemented.");
  }

  const user = await userRepo.findAuthById(userId);
  if (!user || user.status !== "ACTIVE") {
    throw new AuthenticationError("Authentication required");
  }

  const isCurrentValid = await verifyPassword(
    input.currentPassword,
    user.passwordHash,
  );
  if (!isCurrentValid) {
    throw new AuthenticationError("Current password is incorrect");
  }

  const isSameAsCurrent = await verifyPassword(
    input.newPassword,
    user.passwordHash,
  );
  if (isSameAsCurrent) {
    throw new AuthValidationError(
      "New password must be different from your current password",
    );
  }

  const newPasswordHash = await hashPassword(input.newPassword);
  await userRepo.updatePasswordAndRevokeSessions(
    user.id,
    newPasswordHash,
    new Date(),
  );
}
