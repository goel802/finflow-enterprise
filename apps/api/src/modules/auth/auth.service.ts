import { normalizeEmail } from "../../common/utils/auth-crypto.js";
import type { UserStatus } from "../../generated/prisma/enums.js";
import { prisma } from "../../infrastructure/database/prisma.js";
import { verifyPassword } from "./password.service.js";
import type { LoginInput } from "./auth.schemas.js";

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

export interface AuthUserRepository {
  findByEmail(email: string): Promise<AuthUserRecord | null>;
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
};

// Dummy Argon2id hash used when the email does not exist to keep verification timing uniform.
const DUMMY_ARGON2ID_HASH =
  "$argon2id$v=19$m=19456,t=2,p=1$AAAAAAAAAAAAAAAAAAAAAA$AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA";

/**
 * Verifies login credentials against the persisted User record.
 * Rejects unknown emails, invalid passwords, and any non-ACTIVE UserStatus
 * with a generic 401 AuthenticationError.
 */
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
