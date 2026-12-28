import { describe, it } from "node:test";
import assert from "node:assert/strict";
import http from "node:http";
import type { AddressInfo } from "node:net";
import cookieParser from "cookie-parser";
import express from "express";
import { hashAuthToken } from "../../../common/utils/auth-crypto.js";
import type { EmailProvider } from "../../../infrastructure/email/email.provider.js";
import { errorHandler } from "../../../middleware/error-handler.js";
import { createAuthenticateMiddleware } from "../../../middleware/authenticate.js";
import { hashPassword, verifyPassword } from "../password.service.js";
import { createAuthRouter } from "../auth.routes.js";
import { createLoginRateLimiter } from "../auth.rate-limit.js";
import type { AuthUserRecord, AuthUserRepository } from "../auth.service.js";
import type {
  AuthSessionRecord,
  AuthSessionRepository,
} from "../session.repository.js";
import type {
  PasswordResetRepository,
  PasswordResetTokenRecord,
} from "../password-reset.repository.js";
import { signAccessToken } from "../token.service.js";

function createTestRepos(initialUsers: AuthUserRecord[]) {
  const users = initialUsers.map((u) => ({ ...u }));
  const sessions: AuthSessionRecord[] = [];
  const resetTokens: PasswordResetTokenRecord[] = [];
  const sentResetUrls: string[] = [];
  let seq = 1;

  const userRepository: AuthUserRepository = {
    async findByEmail(email) {
      return users.find((u) => u.email === email) ?? null;
    },
    async findAuthById(id) {
      return users.find((u) => u.id === id) ?? null;
    },
    async updatePasswordAndRevokeSessions(userId, newPasswordHash, now) {
      const u = users.find((item) => item.id === userId);
      if (u) u.passwordHash = newPasswordHash;
      for (const s of sessions) {
        if (s.userId === userId && s.revokedAt === null) {
          s.revokedAt = now;
        }
      }
    },
  };

  const sessionRepository: AuthSessionRepository = {
    async createSession(input) {
      const rec: AuthSessionRecord = {
        id: `sess_${seq++}`,
        userId: input.userId,
        refreshTokenHash: input.refreshTokenHash,
        tokenFamilyId: input.tokenFamilyId,
        userAgent: input.userAgent,
        ipAddress: input.ipAddress,
        expiresAt: input.expiresAt,
        revokedAt: null,
        lastUsedAt: null,
        createdAt: new Date(),
      };
      sessions.push(rec);
      return { ...rec };
    },
    async findSessionByTokenHash(tokenHash) {
      const found = sessions.find((s) => s.refreshTokenHash === tokenHash);
      if (!found) return null;
      const user = users.find((u) => u.id === found.userId);
      if (!user) return null;
      return { ...found, user: { ...user } };
    },
    async rotateSessionAtomically() {
      return null;
    },
    async revokeTokenFamily(tokenFamilyId, revokedAt) {
      let c = 0;
      for (const s of sessions) {
        if (s.tokenFamilyId === tokenFamilyId && s.revokedAt === null) {
          s.revokedAt = revokedAt;
          c += 1;
        }
      }
      return c;
    },
    async listUserSessions(userId) {
      return sessions
        .filter((s) => s.userId === userId)
        .map((s) => ({ ...s }));
    },
    async findSessionById(sessionId) {
      const s = sessions.find((item) => item.id === sessionId);
      return s ? { ...s } : null;
    },
    async revokeSessionById(sessionId, userId, revokedAt) {
      const s = sessions.find(
        (item) =>
          item.id === sessionId &&
          item.userId === userId &&
          item.revokedAt === null,
      );
      if (!s) return false;
      s.revokedAt = revokedAt;
      return true;
    },
    async revokeAllUserSessions(userId, revokedAt) {
      let c = 0;
      for (const s of sessions) {
        if (s.userId === userId && s.revokedAt === null) {
          s.revokedAt = revokedAt;
          c += 1;
        }
      }
      return c;
    },
  };

  const passwordResetRepository: PasswordResetRepository = {
    async createResetToken(input) {
      const rec: PasswordResetTokenRecord = {
        id: `prt_${seq++}`,
        userId: input.userId,
        tokenHash: input.tokenHash,
        expiresAt: input.expiresAt,
        usedAt: null,
        createdAt: new Date(),
      };
      resetTokens.push(rec);
      return { ...rec };
    },
    async consumeResetTokenAndUpdatePassword(input) {
      const rec = resetTokens.find((t) => t.tokenHash === input.tokenHash);
      if (!rec || rec.usedAt !== null) return "invalid";
      if (rec.expiresAt.getTime() <= input.now.getTime()) return "expired";
      const user = users.find((u) => u.id === rec.userId);
      if (!user || user.status !== "ACTIVE") return "ineligible";

      rec.usedAt = input.now;
      for (const t of resetTokens) {
        if (t.userId === rec.userId && t.usedAt === null) {
          t.usedAt = input.now;
        }
      }
      user.passwordHash = input.newPasswordHash;
      for (const s of sessions) {
        if (s.userId === rec.userId && s.revokedAt === null) {
          s.revokedAt = input.now;
        }
      }
      return "ok";
    },
  };

  const emailProvider: EmailProvider = {
    isConfigured: () => true,
    async sendPasswordResetEmail(payload) {
      sentResetUrls.push(payload.resetUrl);
      return { delivered: true };
    },
    async sendOrganizationInvitationEmail() {
      return { delivered: true };
    },
  };

  return {
    users,
    sessions,
    resetTokens,
    sentResetUrls,
    userRepository,
    sessionRepository,
    passwordResetRepository,
    emailProvider,
  };
}

function extractCookieValue(setCookieHeader: string | null, name: string): string {
  assert.ok(setCookieHeader);
  const match = setCookieHeader.match(new RegExp(`${name}=([^;]+)`));
  assert.ok(match?.[1]);
  return decodeURIComponent(match[1]);
}

async function startLifecycleServer(initialUsers: AuthUserRecord[]) {
  const repos = createTestRepos(initialUsers);
  const app = express();
  app.use(express.json());
  app.use(cookieParser());
  app.use(
    "/api/v1/auth",
    createAuthRouter({
      rateLimiter: createLoginRateLimiter({ windowMs: 60_000, max: 100 }),
      forgotPasswordLimiter: createLoginRateLimiter({ windowMs: 60_000, max: 100 }),
      resetPasswordLimiter: createLoginRateLimiter({ windowMs: 60_000, max: 100 }),
      refreshLimiter: createLoginRateLimiter({ windowMs: 60_000, max: 100 }),
      csrfMiddleware: (_req, _res, next) => next(),
      authenticateMiddleware: createAuthenticateMiddleware(),
      deps: {
        userRepository: repos.userRepository,
        sessionRepository: repos.sessionRepository,
        passwordResetRepository: repos.passwordResetRepository,
        emailProvider: repos.emailProvider,
      },
    }),
  );
  app.use(errorHandler);

  const server = http.createServer(app);
  await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
  const { port } = server.address() as AddressInfo;
  const baseUrl = `http://127.0.0.1:${port}/api/v1/auth`;

  return {
    baseUrl,
    ...repos,
    close: () =>
      new Promise<void>((resolve, reject) =>
        server.close((err) => (err ? reject(err) : resolve())),
      ),
  };
}

describe("Phase 3.5 — Logout, Session Management & Password Reset", () => {
  it("supports idempotent logout, repeated logout, and missing cookie without revoking unrelated sessions", async () => {
    const passwordHash = await hashPassword("StrongPassword123!");
    const srv = await startLifecycleServer([
      {
        id: "usr_1",
        email: "alice@finflow.com",
        firstName: "Alice",
        lastName: "Fin",
        passwordHash,
        status: "ACTIVE",
      },
    ]);

    try {
      // Login twice (2 separate sessions)
      const login1 = await fetch(`${srv.baseUrl}/login`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          email: "alice@finflow.com",
          password: "StrongPassword123!",
        }),
      });
      const token1 = extractCookieValue(
        login1.headers.get("set-cookie"),
        "finflow_refresh_token",
      );

      await fetch(`${srv.baseUrl}/login`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          email: "alice@finflow.com",
          password: "StrongPassword123!",
        }),
      });
      assert.equal(srv.sessions.length, 2);

      // Logout session 1
      const out1 = await fetch(`${srv.baseUrl}/logout`, {
        method: "POST",
        headers: { Cookie: `finflow_refresh_token=${token1}` },
      });
      assert.equal(out1.status, 200);
      assert.ok(out1.headers.get("set-cookie")?.includes("finflow_refresh_token=;"));
      assert.ok(srv.sessions[0].revokedAt !== null);
      assert.equal(srv.sessions[1].revokedAt, null);

      // Repeated logout is idempotent
      const outRepeat = await fetch(`${srv.baseUrl}/logout`, {
        method: "POST",
        headers: { Cookie: `finflow_refresh_token=${token1}` },
      });
      assert.equal(outRepeat.status, 200);

      // Missing cookie logout succeeds safely
      const outMissing = await fetch(`${srv.baseUrl}/logout`, {
        method: "POST",
      });
      assert.equal(outMissing.status, 200);
    } finally {
      await srv.close();
    }
  });

  it("lists only authenticated user sessions without hashes and prevents revoking another user's session", async () => {
    const passwordHash = await hashPassword("StrongPassword123!");
    const srv = await startLifecycleServer([
      {
        id: "usr_1",
        email: "alice@finflow.com",
        firstName: "Alice",
        lastName: "Fin",
        passwordHash,
        status: "ACTIVE",
      },
      {
        id: "usr_2",
        email: "bob@finflow.com",
        firstName: "Bob",
        lastName: "Fin",
        passwordHash,
        status: "ACTIVE",
      },
    ]);

    try {
      const loginAlice = await fetch(`${srv.baseUrl}/login`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          email: "alice@finflow.com",
          password: "StrongPassword123!",
        }),
      });
      const aliceCookie = extractCookieValue(
        loginAlice.headers.get("set-cookie"),
        "finflow_refresh_token",
      );
      const aliceJwt = await signAccessToken("usr_1");

      await fetch(`${srv.baseUrl}/login`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          email: "bob@finflow.com",
          password: "StrongPassword123!",
        }),
      });
      const bobSession = srv.sessions.find((s) => s.userId === "usr_2");
      assert.ok(bobSession);

      // List Alice's sessions
      const listRes = await fetch(`${srv.baseUrl}/sessions`, {
        headers: {
          Authorization: `Bearer ${aliceJwt}`,
          Cookie: `finflow_refresh_token=${aliceCookie}`,
        },
      });
      assert.equal(listRes.status, 200);
      const listBody = (await listRes.json()) as {
        data: { sessions: Array<Record<string, unknown>> };
      };
      assert.equal(listBody.data.sessions.length, 1);
      assert.equal(listBody.data.sessions[0].isCurrent, true);
      assert.equal("refreshTokenHash" in listBody.data.sessions[0], false);

      // Alice cannot revoke Bob's session
      const crossRevoke = await fetch(
        `${srv.baseUrl}/sessions/${bobSession.id}`,
        {
          method: "DELETE",
          headers: { Authorization: `Bearer ${aliceJwt}` },
        },
      );
      assert.equal(crossRevoke.status, 404);
      assert.equal(bobSession.revokedAt, null);

      // Alice revokes her own current session and cookie is cleared
      const ownRevoke = await fetch(
        `${srv.baseUrl}/sessions/${srv.sessions[0].id}`,
        {
          method: "DELETE",
          headers: {
            Authorization: `Bearer ${aliceJwt}`,
            Cookie: `finflow_refresh_token=${aliceCookie}`,
          },
        },
      );
      assert.equal(ownRevoke.status, 200);
      assert.ok(
        ownRevoke.headers.get("set-cookie")?.includes("finflow_refresh_token=;"),
      );
      assert.ok(srv.sessions[0].revokedAt !== null);
    } finally {
      await srv.close();
    }
  });

  it("handles forgot-password uniformly, hashes reset tokens, resets password, and rejects reused/expired tokens", async () => {
    const oldHash = await hashPassword("OldPassword123!");
    const srv = await startLifecycleServer([
      {
        id: "usr_1",
        email: "alice@finflow.com",
        firstName: "Alice",
        lastName: "Fin",
        passwordHash: oldHash,
        status: "ACTIVE",
      },
    ]);

    try {
      // Create an active session before reset
      await fetch(`${srv.baseUrl}/login`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          email: "alice@finflow.com",
          password: "OldPassword123!",
        }),
      });
      assert.equal(srv.sessions[0].revokedAt, null);

      // Unknown email vs existing email return identical generic response
      const unknownRes = await fetch(`${srv.baseUrl}/forgot-password`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email: "unknown@finflow.com" }),
      });
      const existingRes = await fetch(`${srv.baseUrl}/forgot-password`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email: "alice@finflow.com" }),
      });
      assert.equal(unknownRes.status, 200);
      assert.equal(existingRes.status, 200);
      const unknownBody = (await unknownRes.json()) as { message: string };
      const existingBody = (await existingRes.json()) as {
        message: string;
        data?: unknown;
      };
      assert.equal(unknownBody.message, existingBody.message);
      assert.equal(existingBody.data, undefined);

      // Raw token extracted from mock email provider; DB stores only SHA-256 hash
      assert.equal(srv.sentResetUrls.length, 1);
      const rawToken = new URL(srv.sentResetUrls[0]).searchParams.get("token");
      assert.ok(rawToken);
      assert.equal(srv.resetTokens.length, 1);
      assert.notEqual(srv.resetTokens[0].tokenHash, rawToken);
      assert.equal(
        srv.resetTokens[0].tokenHash,
        hashAuthToken(rawToken),
      );

      // Successful reset updates password & revokes all sessions
      const resetRes = await fetch(`${srv.baseUrl}/reset-password`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          token: rawToken,
          newPassword: "BrandNewStrongPassword123!",
        }),
      });
      assert.equal(resetRes.status, 200);
      assert.equal(
        await verifyPassword(
          "BrandNewStrongPassword123!",
          srv.users[0].passwordHash,
        ),
        true,
      );
      assert.ok(srv.sessions[0].revokedAt !== null);

      // Reusing the same reset token is rejected
      const reuseRes = await fetch(`${srv.baseUrl}/reset-password`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          token: rawToken,
          newPassword: "AnotherStrongPassword123!",
        }),
      });
      assert.equal(reuseRes.status, 401);

      // Expired reset token is rejected
      await fetch(`${srv.baseUrl}/forgot-password`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email: "alice@finflow.com" }),
      });
      const rawToken2 = new URL(srv.sentResetUrls[1]).searchParams.get("token");
      assert.ok(rawToken2);
      srv.resetTokens[1].expiresAt = new Date(Date.now() - 60_000);

      const expiredRes = await fetch(`${srv.baseUrl}/reset-password`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          token: rawToken2,
          newPassword: "AnotherStrongPassword123!",
        }),
      });
      assert.equal(expiredRes.status, 401);
    } finally {
      await srv.close();
    }
  });

  it("changes password, rejects wrong current password and reuse, enforces 12-char policy, and revokes sessions", async () => {
    const initialHash = await hashPassword("InitialStrongPass123!");
    const srv = await startLifecycleServer([
      {
        id: "usr_1",
        email: "alice@finflow.com",
        firstName: "Alice",
        lastName: "Fin",
        passwordHash: initialHash,
        status: "ACTIVE",
      },
    ]);

    try {
      await fetch(`${srv.baseUrl}/login`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          email: "alice@finflow.com",
          password: "InitialStrongPass123!",
        }),
      });
      const jwt = await signAccessToken("usr_1");

      // Short password rejected by shared policy
      const shortRes = await fetch(`${srv.baseUrl}/change-password`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${jwt}`,
        },
        body: JSON.stringify({
          currentPassword: "InitialStrongPass123!",
          newPassword: "short",
        }),
      });
      assert.equal(shortRes.status, 400);

      // Incorrect current password rejected
      const wrongCurrent = await fetch(`${srv.baseUrl}/change-password`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${jwt}`,
        },
        body: JSON.stringify({
          currentPassword: "WrongCurrentPassword!",
          newPassword: "UpdatedStrongPassword123!",
        }),
      });
      assert.equal(wrongCurrent.status, 401);

      // Reuse of current password rejected
      const reuseRes = await fetch(`${srv.baseUrl}/change-password`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${jwt}`,
        },
        body: JSON.stringify({
          currentPassword: "InitialStrongPass123!",
          newPassword: "InitialStrongPass123!",
        }),
      });
      assert.equal(reuseRes.status, 400);

      // Successful password change revokes all sessions
      const okRes = await fetch(`${srv.baseUrl}/change-password`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${jwt}`,
        },
        body: JSON.stringify({
          currentPassword: "InitialStrongPass123!",
          newPassword: "UpdatedStrongPassword123!",
        }),
      });
      assert.equal(okRes.status, 200);
      assert.equal(
        await verifyPassword(
          "UpdatedStrongPassword123!",
          srv.users[0].passwordHash,
        ),
        true,
      );
      assert.ok(srv.sessions[0].revokedAt !== null);
    } finally {
      await srv.close();
    }
  });
});
