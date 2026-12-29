import "../test-env.js";
import { after, before, describe, it } from "node:test";
import assert from "node:assert/strict";
import { createHash, randomUUID } from "node:crypto";
import { SignJWT } from "jose";
import { app } from "../../app.js";
import { env } from "../../config/env.js";
import { prisma } from "../../infrastructure/database/prisma.js";
import {
  createMultiTenantFixtures,
  startTestServer,
  type MultiTenantFixture,
} from "../fixtures/multi-tenant.fixture.js";

function parseCookies(setCookies: string[]): Record<string, string> {
  const jar: Record<string, string> = {};
  for (const header of setCookies) {
    const [pair] = header.split(";");
    const eqIdx = pair.indexOf("=");
    if (eqIdx > 0) {
      const name = pair.slice(0, eqIdx).trim();
      const val = pair.slice(eqIdx + 1).trim();
      jar[name] = val;
    }
  }
  return jar;
}

function buildCookieHeader(jar: Record<string, string>): string {
  return Object.entries(jar)
    .map(([k, v]) => `${k}=${v}`)
    .join("; ");
}

describe("Phase 4.7 — Authentication & Session Integration Tests", () => {
  let fx: MultiTenantFixture;
  let apiBase: string;
  let closeServer: () => Promise<void>;

  before(async () => {
    fx = await createMultiTenantFixtures();
    const srv = await startTestServer(app);
    apiBase = srv.apiBase;
    closeServer = srv.close;
  });

  after(async () => {
    await closeServer();
    await fx.cleanup();
  });

  it("handles valid login, invalid credentials, inactive user rejection, and token validation", async () => {
    const { ownerA, inactiveAccountUser } = fx.actors;

    // 1. Valid login
    const loginRes = await fetch(`${apiBase}/auth/login`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        email: ownerA.email,
        password: ownerA.password,
      }),
    });
    assert.equal(loginRes.status, 200);
    const loginBody = (await loginRes.json()) as {
      success: boolean;
      data: { accessToken: string; user: { id: string; email: string } };
    };
    assert.equal(loginBody.success, true);
    assert.ok(loginBody.data.accessToken.length > 20);
    assert.equal(loginBody.data.user.email, ownerA.email);
    const rawLogin = JSON.stringify(loginBody);
    assert.equal(rawLogin.includes("passwordHash"), false);
    assert.equal(rawLogin.includes("refreshTokenHash"), false);

    // 2. Invalid credentials
    const badLoginRes = await fetch(`${apiBase}/auth/login`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        email: ownerA.email,
        password: "WrongPassword999!",
      }),
    });
    assert.equal(badLoginRes.status, 401);

    // 3. Inactive user login rejection
    const inactiveLoginRes = await fetch(`${apiBase}/auth/login`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        email: inactiveAccountUser.email,
        password: inactiveAccountUser.password,
      }),
    });
    assert.equal(inactiveLoginRes.status, 401);

    // 4. Valid access token on /auth/user
    const meOkRes = await fetch(`${apiBase}/auth/user`, {
      headers: { Authorization: `Bearer ${loginBody.data.accessToken}` },
    });
    assert.equal(meOkRes.status, 200);

    // 5. Invalid access token
    const meInvalidRes = await fetch(`${apiBase}/auth/user`, {
      headers: { Authorization: "Bearer invalid.jwt.token" },
    });
    assert.equal(meInvalidRes.status, 401);

    // 6. Expired access token
    const secret = new TextEncoder().encode(env.JWT_ACCESS_SECRET);
    const expiredJwt = await new SignJWT({ jti: randomUUID() })
      .setProtectedHeader({ alg: "HS256" })
      .setSubject(ownerA.userId)
      .setIssuer(env.JWT_ISSUER)
      .setAudience(env.JWT_AUDIENCE)
      .setIssuedAt(Math.floor(Date.now() / 1000) - 3600)
      .setExpirationTime(Math.floor(Date.now() / 1000) - 60)
      .sign(secret);

    const meExpiredRes = await fetch(`${apiBase}/auth/user`, {
      headers: { Authorization: `Bearer ${expiredJwt}` },
    });
    assert.equal(meExpiredRes.status, 401);
  });

  it("enforces refresh token rotation, reuse detection, logout, and revoked session rejection", async () => {
    const { adminA } = fx.actors;

    const loginRes = await fetch(`${apiBase}/auth/login`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        email: adminA.email,
        password: adminA.password,
      }),
    });
    assert.equal(loginRes.status, 200);
    const cookies1 = parseCookies(loginRes.headers.getSetCookie());
    const csrf1 = cookies1[env.CSRF_COOKIE_NAME];
    assert.ok(cookies1[env.COOKIE_NAME]);
    assert.ok(csrf1);

    // Refresh token rotation
    const refreshRes = await fetch(`${apiBase}/auth/refresh`, {
      method: "POST",
      headers: {
        Origin: env.CLIENT_URL,
        Cookie: buildCookieHeader(cookies1),
        "X-CSRF-Token": csrf1,
      },
    });
    assert.equal(refreshRes.status, 200);
    const cookies2 = parseCookies(refreshRes.headers.getSetCookie());
    assert.ok(cookies2[env.COOKIE_NAME]);
    assert.notEqual(
      cookies2[env.COOKIE_NAME],
      cookies1[env.COOKIE_NAME],
    );

    // Reuse detection: replaying old rotated refresh token revokes the family
    const reuseRes = await fetch(`${apiBase}/auth/refresh`, {
      method: "POST",
      headers: {
        Origin: env.CLIENT_URL,
        Cookie: buildCookieHeader(cookies1),
        "X-CSRF-Token": csrf1,
      },
    });
    assert.equal(reuseRes.status, 401);

    // Subsequent refresh with cookies2 must now also be rejected because family was revoked
    const afterReuseRes = await fetch(`${apiBase}/auth/refresh`, {
      method: "POST",
      headers: {
        Origin: env.CLIENT_URL,
        Cookie: buildCookieHeader(cookies2),
        "X-CSRF-Token": cookies2[env.CSRF_COOKIE_NAME] ?? csrf1,
      },
    });
    assert.equal(afterReuseRes.status, 401);

    // Fresh login -> logout -> revoked session rejection
    const login2Res = await fetch(`${apiBase}/auth/login`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        email: adminA.email,
        password: adminA.password,
      }),
    });
    assert.equal(login2Res.status, 200);
    const cookies3 = parseCookies(login2Res.headers.getSetCookie());
    const csrf3 = cookies3[env.CSRF_COOKIE_NAME];

    const logoutRes = await fetch(`${apiBase}/auth/logout`, {
      method: "POST",
      headers: {
        Origin: env.CLIENT_URL,
        Cookie: buildCookieHeader(cookies3),
        "X-CSRF-Token": csrf3,
      },
    });
    assert.equal(logoutRes.status, 200);

    const revokedRefreshRes = await fetch(`${apiBase}/auth/refresh`, {
      method: "POST",
      headers: {
        Origin: env.CLIENT_URL,
        Cookie: buildCookieHeader(cookies3),
        "X-CSRF-Token": csrf3,
      },
    });
    assert.equal(revokedRefreshRes.status, 401);
  });

  it("rejects expired and replayed password reset tokens", async () => {
    const { viewerA } = fx.actors;

    // Create an expired reset token
    const expiredRaw = `expired-reset-${randomUUID()}`;
    await prisma.passwordResetToken.create({
      data: {
        userId: viewerA.userId,
        tokenHash: createHash("sha256").update(expiredRaw).digest("hex"),
        expiresAt: new Date(Date.now() - 60_000),
      },
    });

    const expiredRes = await fetch(`${apiBase}/auth/reset-password`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        token: expiredRaw,
        newPassword: "NewStrongPassword123!",
      }),
    });
    assert.ok(expiredRes.status === 400 || expiredRes.status === 401);

    // Create a valid single-use reset token, use it once, then replay
    const validRaw = `valid-reset-${randomUUID()}`;
    await prisma.passwordResetToken.create({
      data: {
        userId: viewerA.userId,
        tokenHash: createHash("sha256").update(validRaw).digest("hex"),
        expiresAt: new Date(Date.now() + 15 * 60_000),
      },
    });

    const firstResetRes = await fetch(`${apiBase}/auth/reset-password`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        token: validRaw,
        newPassword: "NewStrongPassword123!",
      }),
    });
    assert.equal(firstResetRes.status, 200);

    const replayResetRes = await fetch(`${apiBase}/auth/reset-password`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        token: validRaw,
        newPassword: "AnotherStrongPassword123!",
      }),
    });
    assert.ok(replayResetRes.status === 400 || replayResetRes.status === 401);
  });
});
