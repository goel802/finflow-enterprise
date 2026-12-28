import { describe, it } from "node:test";
import assert from "node:assert/strict";
import http from "node:http";
import type { AddressInfo } from "node:net";
import cookieParser from "cookie-parser";
import express from "express";
import { parseEnv } from "../../../config/env.js";
import { hashAuthToken } from "../../../common/utils/auth-crypto.js";
import { errorHandler } from "../../../middleware/error-handler.js";
import { hashPassword } from "../password.service.js";
import { createAuthRouter } from "../auth.routes.js";
import { createLoginRateLimiter } from "../auth.rate-limit.js";
import {
  AuthenticationError,
  refreshAuthSession,
  type AuthUserRecord,
  type AuthUserRepository,
  type SecurityEvent,
} from "../auth.service.js";
import type {
  AuthSessionRecord,
  AuthSessionRepository,
} from "../session.repository.js";
import { verifyAccessToken } from "../token.service.js";

function createInMemorySessionRepo(users: AuthUserRecord[]) {
  const sessions: AuthSessionRecord[] = [];
  let seq = 1;

  const repo: AuthSessionRepository = {
    async createSession(input) {
      const record: AuthSessionRecord = {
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
      sessions.push(record);
      return { ...record };
    },

    async findSessionByTokenHash(tokenHash) {
      const found = sessions.find((s) => s.refreshTokenHash === tokenHash);
      const snapshot = found ? { ...found } : null;
      await new Promise<void>((resolve) => setImmediate(resolve));
      if (!snapshot) return null;
      const user = users.find((u) => u.id === snapshot.userId);
      if (!user) return null;
      return { ...snapshot, user: { ...user } };
    },

    async rotateSessionAtomically(input) {
      // Simulate atomic SQL updateMany(WHERE id = ? AND revokedAt IS NULL)
      const target = sessions.find(
        (s) => s.id === input.sessionId && s.revokedAt === null,
      );
      if (!target) {
        return null;
      }
      target.revokedAt = input.now;
      target.lastUsedAt = input.now;

      const created: AuthSessionRecord = {
        id: `sess_${seq++}`,
        userId: input.userId,
        refreshTokenHash: input.newRefreshTokenHash,
        tokenFamilyId: input.tokenFamilyId,
        userAgent: input.userAgent,
        ipAddress: input.ipAddress,
        expiresAt: input.newExpiresAt,
        revokedAt: null,
        lastUsedAt: input.now,
        createdAt: new Date(),
      };
      sessions.push(created);
      return { ...created };
    },

    async revokeTokenFamily(tokenFamilyId, revokedAt) {
      let count = 0;
      for (const s of sessions) {
        if (s.tokenFamilyId === tokenFamilyId && s.revokedAt === null) {
          s.revokedAt = revokedAt;
          count += 1;
        }
      }
      return count;
    },
  };

  return { repo, sessions };
}

function extractCookieValue(setCookieHeader: string | null, name: string): string {
  assert.ok(setCookieHeader, "Expected Set-Cookie header");
  const match = setCookieHeader.match(new RegExp(`${name}=([^;]+)`));
  assert.ok(match?.[1], `Expected cookie ${name} in Set-Cookie`);
  return decodeURIComponent(match[1]);
}

async function startSessionTestServer(users: AuthUserRecord[]) {
  const userRepository: AuthUserRepository = {
    async findByEmail(email) {
      return users.find((u) => u.email === email) ?? null;
    },
  };
  const { repo: sessionRepository, sessions } =
    createInMemorySessionRepo(users);
  const securityEvents: SecurityEvent[] = [];

  const app = express();
  app.use(express.json());
  app.use(cookieParser());
  app.use(
    "/api/v1/auth",
    createAuthRouter({
      rateLimiter: createLoginRateLimiter({ windowMs: 60_000, max: 50 }),
      refreshLimiter: createLoginRateLimiter({ windowMs: 60_000, max: 50 }),
      csrfMiddleware: (_req, _res, next) => next(),
      deps: {
        userRepository,
        sessionRepository,
        onSecurityEvent: (ev) => securityEvents.push(ev),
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
    sessions,
    securityEvents,
    close: () =>
      new Promise<void>((resolve, reject) =>
        server.close((err) => (err ? reject(err) : resolve())),
      ),
  };
}

describe("Phase 3.3 — JWT Access Tokens, Refresh Rotation & Security", () => {
  it("fails startup validation when JWT_ACCESS_SECRET is missing or too short", () => {
    assert.throws(
      () =>
        parseEnv({
          DATABASE_URL: "postgresql://u:p@localhost:5433/db",
          JWT_ACCESS_SECRET: "too-short",
        }),
      /JWT_ACCESS_SECRET/i,
    );
    assert.throws(
      () =>
        parseEnv({
          DATABASE_URL: "postgresql://u:p@localhost:5433/db",
        }),
      /JWT_ACCESS_SECRET/i,
    );
  });

  it("issues JWT access token, sets HttpOnly refresh cookie, omits refreshToken from JSON, and stores only hash", async () => {
    const passwordHash = await hashPassword("StrongPass!2026");
    const srv = await startSessionTestServer([
      {
        id: "usr_01",
        email: "admin@finflow.com",
        firstName: "Admin",
        lastName: "User",
        passwordHash,
        status: "ACTIVE",
      },
    ]);

    try {
      const res = await fetch(`${srv.baseUrl}/login`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          email: "admin@finflow.com",
          password: "StrongPass!2026",
        }),
      });
      assert.equal(res.status, 200);

      const setCookie = res.headers.get("set-cookie");
      assert.ok(setCookie?.includes("HttpOnly"));
      assert.ok(setCookie?.includes("Path=/api/v1/auth"));
      const rawRefresh = extractCookieValue(setCookie, "finflow_refresh_token");

      const body = (await res.json()) as {
        success: boolean;
        data: { accessToken: string; user: Record<string, unknown> };
      };
      assert.equal("refreshToken" in body.data, false);

      const claims = await verifyAccessToken(body.data.accessToken);
      assert.equal(claims.sub, "usr_01");
      assert.ok(claims.jti.length > 0);
      assert.equal("email" in claims, false);

      // Database holds only the SHA-256 hash, never the raw token
      assert.equal(srv.sessions.length, 1);
      assert.notEqual(srv.sessions[0].refreshTokenHash, rawRefresh);
      assert.equal(
        srv.sessions[0].refreshTokenHash,
        hashAuthToken(rawRefresh),
      );
    } finally {
      await srv.close();
    }
  });

  it("rotates refresh token cleanly and revokes family on sequential reuse", async () => {
    const passwordHash = await hashPassword("StrongPass!2026");
    const srv = await startSessionTestServer([
      {
        id: "usr_01",
        email: "admin@finflow.com",
        firstName: "Admin",
        lastName: "User",
        passwordHash,
        status: "ACTIVE",
      },
    ]);

    try {
      const loginRes = await fetch(`${srv.baseUrl}/login`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          email: "admin@finflow.com",
          password: "StrongPass!2026",
        }),
      });
      const firstToken = extractCookieValue(
        loginRes.headers.get("set-cookie"),
        "finflow_refresh_token",
      );

      // Valid rotation
      const refreshRes = await fetch(`${srv.baseUrl}/refresh`, {
        method: "POST",
        headers: { Cookie: `finflow_refresh_token=${firstToken}` },
      });
      assert.equal(refreshRes.status, 200);
      const secondToken = extractCookieValue(
        refreshRes.headers.get("set-cookie"),
        "finflow_refresh_token",
      );
      assert.notEqual(secondToken, firstToken);
      const refreshBody = (await refreshRes.json()) as {
        data: { accessToken: string };
      };
      const rotatedClaims = await verifyAccessToken(
        refreshBody.data.accessToken,
      );
      assert.equal(rotatedClaims.sub, "usr_01");

      // Sequential reuse of old token triggers 401 and revokes entire family
      const reuseRes = await fetch(`${srv.baseUrl}/refresh`, {
        method: "POST",
        headers: { Cookie: `finflow_refresh_token=${firstToken}` },
      });
      assert.equal(reuseRes.status, 401);
      assert.equal(srv.securityEvents.length, 1);
      assert.equal(
        srv.securityEvents[0].event,
        "refresh_token_reuse_detected",
      );
      assert.ok(srv.sessions.every((s) => s.revokedAt !== null));

      // Second token is now also revoked because the family was compromised
      const blockedRes = await fetch(`${srv.baseUrl}/refresh`, {
        method: "POST",
        headers: { Cookie: `finflow_refresh_token=${secondToken}` },
      });
      assert.equal(blockedRes.status, 401);
    } finally {
      await srv.close();
    }
  });

  it("rejects missing, invalid, expired, and revoked refresh tokens", async () => {
    const passwordHash = await hashPassword("StrongPass!2026");
    const srv = await startSessionTestServer([
      {
        id: "usr_01",
        email: "admin@finflow.com",
        firstName: "Admin",
        lastName: "User",
        passwordHash,
        status: "ACTIVE",
      },
    ]);

    try {
      // Missing cookie
      const missingRes = await fetch(`${srv.baseUrl}/refresh`, {
        method: "POST",
      });
      assert.equal(missingRes.status, 401);

      // Invalid cookie
      const invalidRes = await fetch(`${srv.baseUrl}/refresh`, {
        method: "POST",
        headers: { Cookie: "finflow_refresh_token=nonexistent-token" },
      });
      assert.equal(invalidRes.status, 401);

      // Expired session
      const loginRes = await fetch(`${srv.baseUrl}/login`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          email: "admin@finflow.com",
          password: "StrongPass!2026",
        }),
      });
      const token = extractCookieValue(
        loginRes.headers.get("set-cookie"),
        "finflow_refresh_token",
      );
      srv.sessions[0].expiresAt = new Date(Date.now() - 60_000);

      const expiredRes = await fetch(`${srv.baseUrl}/refresh`, {
        method: "POST",
        headers: { Cookie: `finflow_refresh_token=${token}` },
      });
      assert.equal(expiredRes.status, 401);

      // Revoked session
      srv.sessions[0].expiresAt = new Date(Date.now() + 60_000);
      srv.sessions[0].revokedAt = new Date();
      const revokedRes = await fetch(`${srv.baseUrl}/refresh`, {
        method: "POST",
        headers: { Cookie: `finflow_refresh_token=${token}` },
      });
      assert.equal(revokedRes.status, 401);
    } finally {
      await srv.close();
    }
  });

  it("handles concurrent refresh requests safely without revoking the winning session", async () => {
    const passwordHash = await hashPassword("StrongPass!2026");
    const users: AuthUserRecord[] = [
      {
        id: "usr_01",
        email: "admin@finflow.com",
        firstName: "Admin",
        lastName: "User",
        passwordHash,
        status: "ACTIVE",
      },
    ];
    const srv = await startSessionTestServer(users);

    try {
      const loginRes = await fetch(`${srv.baseUrl}/login`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          email: "admin@finflow.com",
          password: "StrongPass!2026",
        }),
      });
      const token = extractCookieValue(
        loginRes.headers.get("set-cookie"),
        "finflow_refresh_token",
      );

      const { repo: concurrentRepo, sessions } =
        createInMemorySessionRepo(users);
      // Seed the active session into concurrentRepo
      await concurrentRepo.createSession({
        userId: "usr_01",
        refreshTokenHash: hashAuthToken(token),
        tokenFamilyId: "fam_concurrent_01",
        userAgent: null,
        ipAddress: null,
        expiresAt: new Date(Date.now() + 60_000),
      });

      const results = await Promise.allSettled([
        refreshAuthSession(
          token,
          { userAgent: null, ipAddress: null },
          { sessionRepository: concurrentRepo },
        ),
        refreshAuthSession(
          token,
          { userAgent: null, ipAddress: null },
          { sessionRepository: concurrentRepo },
        ),
      ]);

      const fulfilled = results.filter((r) => r.status === "fulfilled");
      const rejected = results.filter((r) => r.status === "rejected");

      assert.equal(fulfilled.length, 1);
      assert.equal(rejected.length, 1);
      assert.ok(rejected[0].reason instanceof AuthenticationError);

      // Winning session must still be active and usable
      const winnerToken = fulfilled[0].value.refreshToken;
      const followUp = await refreshAuthSession(
        winnerToken,
        { userAgent: null, ipAddress: null },
        { sessionRepository: concurrentRepo },
      );
      assert.equal(followUp.user.id, "usr_01");
      assert.equal(sessions.filter((s) => s.revokedAt === null).length, 1);
    } finally {
      await srv.close();
    }
  });
});
