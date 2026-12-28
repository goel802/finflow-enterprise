import { describe, it } from "node:test";
import assert from "node:assert/strict";
import http from "node:http";
import type { AddressInfo } from "node:net";
import cookieParser from "cookie-parser";
import cors from "cors";
import express from "express";
import helmet from "helmet";
import { parseEnv } from "../../../config/env.js";
import { buildCorsOptions, buildHelmetOptions } from "../../../config/security.js";
import { createCsrfProtection } from "../../../middleware/csrf.js";
import { errorHandler } from "../../../middleware/error-handler.js";
import { createEndpointRateLimiter } from "../auth.rate-limit.js";
import { createAuthRouter } from "../auth.routes.js";
import { hashPassword } from "../password.service.js";
import type { AuthUserRecord, AuthUserRepository } from "../auth.service.js";
import type {
  AuthSessionRecord,
  AuthSessionRepository,
} from "../session.repository.js";
import type {
  SecurityAuditLogger,
  SecurityAuditRecord,
} from "../security-audit.service.js";

function extractCookieValue(
  setCookieHeaders: string[],
  name: string,
): string | null {
  for (const header of setCookieHeaders) {
    const match = header.match(new RegExp(`${name}=([^;]+)`));
    if (match?.[1]) return decodeURIComponent(match[1]);
  }
  return null;
}

describe("Phase 3.6 — Authentication Security Hardening", () => {
  it("rejects wildcard CORS origins with credentials and invalid production env configs", () => {
    assert.throws(() => buildCorsOptions("*"), /wildcard|\*/i);
    assert.throws(
      () =>
        parseEnv({
          NODE_ENV: "production",
          DATABASE_URL: "postgresql://u:p@localhost:5433/db",
          JWT_ACCESS_SECRET: "a_very_secure_32_char_secret_key_here",
          COOKIE_SECURE: "false",
          REDIS_URL: "redis://127.0.0.1:6379",
        }),
      /COOKIE_SECURE/i,
    );
    assert.throws(
      () =>
        parseEnv({
          NODE_ENV: "production",
          DATABASE_URL: "postgresql://u:p@localhost:5433/db",
          JWT_ACCESS_SECRET: "a_very_secure_32_char_secret_key_here",
          COOKIE_SECURE: "true",
        }),
      /REDIS_URL/i,
    );
  });

  it("enforces fail_closed Redis policy (HTTP 503) and supports memory_fallback", async () => {
    const app = express();
    app.get(
      "/closed",
      createEndpointRateLimiter({
        prefix: "test-closed",
        windowMs: 60_000,
        max: 5,
        failurePolicy: "fail_closed",
        redisReadyCheck: async () => false,
      }),
      (_req, res) => res.json({ ok: true }),
    );
    app.get(
      "/fallback",
      createEndpointRateLimiter({
        prefix: "test-fallback",
        windowMs: 60_000,
        max: 2,
        failurePolicy: "memory_fallback",
        redisReadyCheck: async () => false,
      }),
      (_req, res) => res.json({ ok: true }),
    );

    const server = http.createServer(app);
    await new Promise<void>((r) => server.listen(0, "127.0.0.1", r));
    const { port } = server.address() as AddressInfo;

    try {
      const closedRes = await fetch(`http://127.0.0.1:${port}/closed`);
      assert.equal(closedRes.status, 503);

      assert.equal((await fetch(`http://127.0.0.1:${port}/fallback`)).status, 200);
      assert.equal((await fetch(`http://127.0.0.1:${port}/fallback`)).status, 200);
      const limited = await fetch(`http://127.0.0.1:${port}/fallback`);
      assert.equal(limited.status, 429);
      assert.ok(limited.headers.get("retry-after"));
    } finally {
      await new Promise<void>((r, rej) => server.close((e) => (e ? rej(e) : r())));
    }
  });

  it("enforces Helmet security headers, strict CORS origin checking, and HSTS only in production", async () => {
    const prodHelmet = buildHelmetOptions("production");
    assert.ok(prodHelmet.hsts);
    const devHelmet = buildHelmetOptions("development");
    assert.equal(devHelmet.hsts, false);

    const app = express();
    app.use(helmet(devHelmet));
    app.use(cors(buildCorsOptions("http://localhost:3000")));
    app.get("/ping", (_req, res) => res.json({ ok: true }));
    app.use(errorHandler);

    const server = http.createServer(app);
    await new Promise<void>((r) => server.listen(0, "127.0.0.1", r));
    const { port } = server.address() as AddressInfo;

    try {
      const allowed = await fetch(`http://127.0.0.1:${port}/ping`, {
        headers: { Origin: "http://localhost:3000" },
      });
      assert.equal(allowed.status, 200);
      assert.equal(
        allowed.headers.get("access-control-allow-origin"),
        "http://localhost:3000",
      );
      assert.equal(allowed.headers.get("x-content-type-options"), "nosniff");
      assert.equal(allowed.headers.get("referrer-policy"), "no-referrer");
      assert.equal(allowed.headers.get("x-frame-options"), "DENY");
      assert.ok(allowed.headers.get("content-security-policy"));

      const blocked = await fetch(`http://127.0.0.1:${port}/ping`, {
        headers: { Origin: "https://evil.example" },
      });
      assert.equal(blocked.status, 403);
    } finally {
      await new Promise<void>((r, rej) => server.close((e) => (e ? rej(e) : r())));
    }
  });

  it("enforces CSRF tokens and trusted Origin on /refresh and /logout, and records sanitized audit events", async () => {
    const passwordHash = await hashPassword("StrongPassword123!");
    const users: AuthUserRecord[] = [
      {
        id: "usr_sec_1",
        email: "sec@finflow.com",
        firstName: "Sec",
        lastName: "User",
        passwordHash,
        status: "ACTIVE",
      },
    ];
    const sessions: AuthSessionRecord[] = [];
    const auditEvents: Array<Omit<SecurityAuditRecord, "timestamp">> = [];
    let seq = 1;

    const auditLogger: SecurityAuditLogger = {
      record(event) {
        auditEvents.push(event);
      },
    };
    const userRepository: AuthUserRepository = {
      async findByEmail(email) {
        return users.find((u) => u.email === email) ?? null;
      },
    };
    const sessionRepository: AuthSessionRepository = {
      async createSession(input) {
        const rec: AuthSessionRecord = {
          id: `sess_${seq++}`,
          ...input,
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
        return { ...found, user: { ...users[0] } };
      },
      async rotateSessionAtomically(input) {
        const target = sessions.find(
          (s) => s.id === input.sessionId && s.revokedAt === null,
        );
        if (!target) return null;
        target.revokedAt = input.now;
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
    };

    const app = express();
    app.use(express.json());
    app.use(cookieParser());
    app.use(
      "/api/v1/auth",
      createAuthRouter({
        rateLimiter: createEndpointRateLimiter({
          prefix: "sec-login",
          windowMs: 60_000,
          max: 50,
          failurePolicy: "memory_fallback",
        }),
        refreshLimiter: createEndpointRateLimiter({
          prefix: "sec-refresh",
          windowMs: 60_000,
          max: 10,
          failurePolicy: "memory_fallback",
        }),
        forgotPasswordLimiter: createEndpointRateLimiter({
          prefix: "sec-forgot",
          windowMs: 60_000,
          max: 1,
          failurePolicy: "memory_fallback",
        }),
        resetPasswordLimiter: createEndpointRateLimiter({
          prefix: "sec-reset",
          windowMs: 60_000,
          max: 1,
          failurePolicy: "memory_fallback",
        }),
        csrfMiddleware: createCsrfProtection({
          trustedOrigin: "http://localhost:3000",
        }),
        deps: {
          userRepository,
          sessionRepository,
          auditLogger,
        },
      }),
    );
    app.use(errorHandler);

    const server = http.createServer(app);
    await new Promise<void>((r) => server.listen(0, "127.0.0.1", r));
    const { port } = server.address() as AddressInfo;
    const baseUrl = `http://127.0.0.1:${port}/api/v1/auth`;

    try {
      // Login sets refresh + CSRF cookies and logs LOGIN_SUCCESS
      const loginRes = await fetch(`${baseUrl}/login`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          email: "sec@finflow.com",
          password: "StrongPassword123!",
        }),
      });
      assert.equal(loginRes.status, 200);
      const setCookies = loginRes.headers.getSetCookie();
      const refreshToken = extractCookieValue(setCookies, "finflow_refresh_token");
      const csrfToken = extractCookieValue(setCookies, "finflow_csrf_token");
      assert.ok(refreshToken);
      assert.ok(csrfToken);

      // Missing CSRF token rejected with 403
      const noCsrf = await fetch(`${baseUrl}/refresh`, {
        method: "POST",
        headers: {
          Origin: "http://localhost:3000",
          Cookie: `finflow_refresh_token=${refreshToken}`,
        },
      });
      assert.equal(noCsrf.status, 403);

      // Untrusted Origin rejected with 403
      const badOrigin = await fetch(`${baseUrl}/refresh`, {
        method: "POST",
        headers: {
          Origin: "https://attacker.example",
          Cookie: `finflow_refresh_token=${refreshToken}; finflow_csrf_token=${csrfToken}`,
          "X-CSRF-Token": csrfToken,
        },
      });
      assert.equal(badOrigin.status, 403);

      // Valid CSRF + Origin accepted
      const validRefresh = await fetch(`${baseUrl}/refresh`, {
        method: "POST",
        headers: {
          Origin: "http://localhost:3000",
          Cookie: `finflow_refresh_token=${refreshToken}; finflow_csrf_token=${csrfToken}`,
          "X-CSRF-Token": csrfToken,
        },
      });
      assert.equal(validRefresh.status, 200);
      const rotatedRefresh = extractCookieValue(
        validRefresh.headers.getSetCookie(),
        "finflow_refresh_token",
      );
      assert.ok(rotatedRefresh);

      // Valid CSRF logout accepted and audited
      const logoutRes = await fetch(`${baseUrl}/logout`, {
        method: "POST",
        headers: {
          Origin: "http://localhost:3000",
          Cookie: `finflow_refresh_token=${rotatedRefresh}; finflow_csrf_token=${csrfToken}`,
          "X-CSRF-Token": csrfToken,
        },
      });
      assert.equal(logoutRes.status, 200);

      // Audit events recorded without secrets
      const eventTypes = auditEvents.map((e) => e.eventType);
      assert.ok(eventTypes.includes("LOGIN_SUCCESS"));
      assert.ok(eventTypes.includes("LOGOUT"));
      const serializedAudit = JSON.stringify(auditEvents);
      assert.equal(serializedAudit.includes("StrongPassword123!"), false);
      assert.equal(serializedAudit.includes(refreshToken), false);
    } finally {
      await new Promise<void>((r, rej) => server.close((e) => (e ? rej(e) : r())));
    }
  });
});
