import { describe, it } from "node:test";
import assert from "node:assert/strict";
import http from "node:http";
import type { AddressInfo } from "node:net";
import express from "express";
import { SignJWT } from "jose";
import { env } from "../../../config/env.js";
import { errorHandler } from "../../../middleware/error-handler.js";
import { createAuthenticateMiddleware } from "../../../middleware/authenticate.js";
import { createAuthRouter } from "../auth.routes.js";
import { createLoginRateLimiter } from "../auth.rate-limit.js";
import type {
  AuthUserRepository,
  CurrentUserProfile,
} from "../auth.service.js";
import { signAccessToken } from "../token.service.js";

async function startMeTestServer(users: CurrentUserProfile[]) {
  const userRepository: AuthUserRepository = {
    async findByEmail() {
      return null;
    },
    async findById(id: string) {
      return users.find((u) => u.id === id) ?? null;
    },
  };

  const app = express();
  app.use(express.json());
  app.use(
    "/api/v1/auth",
    createAuthRouter({
      rateLimiter: createLoginRateLimiter({ windowMs: 60_000, max: 50 }),
      authenticateMiddleware: createAuthenticateMiddleware(),
      deps: { userRepository },
    }),
  );
  app.use(errorHandler);

  const server = http.createServer(app);
  await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
  const { port } = server.address() as AddressInfo;
  const baseUrl = `http://127.0.0.1:${port}/api/v1/auth`;

  return {
    baseUrl,
    close: () =>
      new Promise<void>((resolve, reject) =>
        server.close((err) => (err ? reject(err) : resolve())),
      ),
  };
}

describe("Phase 3.4 — authenticate middleware & GET /api/v1/auth/user", () => {
  const activeUser: CurrentUserProfile = {
    id: "usr_active_01",
    email: "admin@finflow.com",
    firstName: "Admin",
    lastName: "User",
    status: "ACTIVE",
    emailVerifiedAt: new Date("2026-12-01T00:00:00Z"),
    createdAt: new Date("2026-11-01T00:00:00Z"),
  };

  it("authenticates a valid access token and returns safe user profile on GET /user without passwordHash", async () => {
    const srv = await startMeTestServer([activeUser]);
    try {
      const token = await signAccessToken(activeUser.id);
      const res = await fetch(`${srv.baseUrl}/user`, {
        headers: { Authorization: `Bearer ${token}` },
      });

      assert.equal(res.status, 200);
      const body = (await res.json()) as {
        success: boolean;
        message: string;
        data: { user: Record<string, unknown> };
      };
      assert.equal(body.success, true);
      assert.equal(body.data.user.id, activeUser.id);
      assert.equal(body.data.user.email, activeUser.email);
      assert.equal(body.data.user.firstName, activeUser.firstName);
      assert.equal(body.data.user.lastName, activeUser.lastName);
      assert.equal(body.data.user.status, "ACTIVE");
      assert.equal("passwordHash" in body.data.user, false);
      assert.equal("refreshTokenHash" in body.data.user, false);
    } finally {
      await srv.close();
    }
  });

  it("rejects missing, invalid Bearer format, and malformed Authorization headers with 401", async () => {
    const srv = await startMeTestServer([activeUser]);
    try {
      const missing = await fetch(`${srv.baseUrl}/user`);
      assert.equal(missing.status, 401);

      const basic = await fetch(`${srv.baseUrl}/user`, {
        headers: { Authorization: "Basic dXNlcjpwYXNz" },
      });
      assert.equal(basic.status, 401);

      const emptyBearer = await fetch(`${srv.baseUrl}/user`, {
        headers: { Authorization: "Bearer " },
      });
      assert.equal(emptyBearer.status, 401);

      const malformed = await fetch(`${srv.baseUrl}/user`, {
        headers: { Authorization: "Bearer not.a.jwt" },
      });
      assert.equal(malformed.status, 401);
    } finally {
      await srv.close();
    }
  });

  it("rejects expired, invalid signature, wrong issuer, wrong audience, and missing-sub tokens", async () => {
    const srv = await startMeTestServer([activeUser]);
    const validKey = new TextEncoder().encode(env.JWT_ACCESS_SECRET);
    const wrongKey = new TextEncoder().encode(
      "another_completely_different_32_byte_secret_key",
    );

    try {
      const expired = await new SignJWT({})
        .setProtectedHeader({ alg: "HS256" })
        .setSubject(activeUser.id)
        .setJti("jti_exp")
        .setIssuer(env.JWT_ISSUER)
        .setAudience(env.JWT_AUDIENCE)
        .setExpirationTime("-10s")
        .sign(validKey);
      assert.equal(
        (
          await fetch(`${srv.baseUrl}/user`, {
            headers: { Authorization: `Bearer ${expired}` },
          })
        ).status,
        401,
      );

      const badSig = await signAccessToken(activeUser.id, {
        secret: "another_completely_different_32_byte_secret_key",
      });
      assert.equal(
        (
          await fetch(`${srv.baseUrl}/user`, {
            headers: { Authorization: `Bearer ${badSig}` },
          })
        ).status,
        401,
      );

      const badIssuer = await signAccessToken(activeUser.id, {
        issuer: "evil-issuer",
      });
      assert.equal(
        (
          await fetch(`${srv.baseUrl}/user`, {
            headers: { Authorization: `Bearer ${badIssuer}` },
          })
        ).status,
        401,
      );

      const badAudience = await signAccessToken(activeUser.id, {
        audience: "wrong-audience",
      });
      assert.equal(
        (
          await fetch(`${srv.baseUrl}/user`, {
            headers: { Authorization: `Bearer ${badAudience}` },
          })
        ).status,
        401,
      );

      const missingSub = await new SignJWT({})
        .setProtectedHeader({ alg: "HS256" })
        .setJti("jti_nosub")
        .setIssuer(env.JWT_ISSUER)
        .setAudience(env.JWT_AUDIENCE)
        .setExpirationTime("5m")
        .sign(validKey);
      assert.equal(
        (
          await fetch(`${srv.baseUrl}/user`, {
            headers: { Authorization: `Bearer ${missingSub}` },
          })
        ).status,
        401,
      );

      void wrongKey;
    } finally {
      await srv.close();
    }
  });

  it("rejects missing, inactive, or suspended database users with 401", async () => {
    const inactiveUser: CurrentUserProfile = {
      ...activeUser,
      id: "usr_inactive_01",
      status: "INACTIVE",
    };
    const suspendedUser: CurrentUserProfile = {
      ...activeUser,
      id: "usr_suspended_01",
      status: "SUSPENDED",
    };
    const srv = await startMeTestServer([inactiveUser, suspendedUser]);

    try {
      const missingUserToken = await signAccessToken("usr_deleted_999");
      assert.equal(
        (
          await fetch(`${srv.baseUrl}/user`, {
            headers: { Authorization: `Bearer ${missingUserToken}` },
          })
        ).status,
        401,
      );

      const inactiveToken = await signAccessToken(inactiveUser.id);
      assert.equal(
        (
          await fetch(`${srv.baseUrl}/user`, {
            headers: { Authorization: `Bearer ${inactiveToken}` },
          })
        ).status,
        401,
      );

      const suspendedToken = await signAccessToken(suspendedUser.id);
      assert.equal(
        (
          await fetch(`${srv.baseUrl}/user`, {
            headers: { Authorization: `Bearer ${suspendedToken}` },
          })
        ).status,
        401,
      );
    } finally {
      await srv.close();
    }
  });
});
