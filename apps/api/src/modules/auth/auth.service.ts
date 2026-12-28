import { randomUUID } from "node:crypto";
import { hashAuthToken, normalizeEmail } from "../../common/utils/auth-crypto.js";
import type { UserStatus } from "../../generated/prisma/enums.js";
import { prisma } from "../../infrastructure/database/prisma.js";
import { verifyPassword } from "./password.service.js";
import type { LoginInput } from "./auth.schemas.js";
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

export interface AuthUserRepository {
  findByEmail(email: string): Promise<AuthUserRecord | null>;
  findById?(id: string): Promise<CurrentUserProfile | null>;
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
  jwtConfig?: Partial<JwtConfig>;
  onSecurityEvent?: (event: SecurityEvent) => void;
}

export class AuthenticationError extends Error {
  public readonly statusCode = 401;

  constructor(message = "Invalid email or password") {
    super(message);
    this.name = "AuthenticationError";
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
