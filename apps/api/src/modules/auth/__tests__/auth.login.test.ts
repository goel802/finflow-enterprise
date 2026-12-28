import { describe, it } from "node:test";
import assert from "node:assert/strict";
import http from "node:http";
import type { AddressInfo } from "node:net";
import cookieParser from "cookie-parser";
import express from "express";
import { hashPassword, verifyPassword } from "../password.service.js";
import { createAuthRouter } from "../auth.routes.js";
import { createLoginRateLimiter } from "../auth.rate-limit.js";
import type { AuthUserRecord, AuthUserRepository } from "../auth.service.js";
import type { AuthSessionRepository } from "../session.repository.js";
import { errorHandler } from "../../../middleware/error-handler.js";

async function startTestApp(options?: {
  maxRequests?: number;
  users?: AuthUserRecord[];
}) {
  const users = options?.users ?? [];
  const repository: AuthUserRepository = {
    async findByEmail(email) {
      return users.find((u) => u.email === email) ?? null;
    },
  };

  const sessionRepository: AuthSessionRepository = {
    async createSession(input) {
      return {
        id: "sess_test_01",
        ...input,
        revokedAt: null,
        lastUsedAt: null,
        createdAt: new Date(),
      };
    },
    async findSessionByTokenHash() {
      return null;
    },
    async rotateSessionAtomically() {
      return null;
    },
    async revokeTokenFamily() {
      return 0;
    },
  };

  const app = express();
  app.use(express.json());
  app.use(cookieParser());
  app.use(
    "/api/v1/auth",
    createAuthRouter({
      rateLimiter: createLoginRateLimiter({
        windowMs: 60_000,
        max: options?.maxRequests ?? 20,
      }),
      deps: {
        userRepository: repository,
        sessionRepository,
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
    close: () =>
      new Promise<void>((resolve, reject) =>
        server.close((err) => (err ? reject(err) : resolve())),
      ),
  };
}

describe("Phase 3.2 — Password Hashing (Argon2id)", () => {
  it("hashes password with Argon2id and verifies correct/incorrect/malformed hashes", async () => {
    const plain = "TestPass!2026";
    const hash = await hashPassword(plain);

    assert.equal(hash.startsWith("$argon2id$"), true);
    assert.notEqual(hash, plain);

    assert.equal(await verifyPassword(plain, hash), true);
    assert.equal(await verifyPassword("WrongPass!2026", hash), false);
    assert.equal(await verifyPassword(plain, "malformed-hash"), false);
    assert.equal(await verifyPassword("", hash), false);
  });
});

describe("Phase 3.2 — POST /api/v1/auth/login", () => {
  it("returns 200 on valid credentials, normalizes email, and omits passwordHash", async () => {
    const passwordHash = await hashPassword("ValidPass123!");
    const server = await startTestApp({
      users: [
        {
          id: "usr_test_01",
          email: "admin@finflow.com",
          firstName: "Admin",
          lastName: "User",
          passwordHash,
          status: "ACTIVE",
        },
      ],
    });

    try {
      const res = await fetch(`${server.baseUrl}/login`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          email: "  Admin@FinFlow.COM ",
          password: "ValidPass123!",
        }),
      });
      const body = (await res.json()) as {
        success: boolean;
        message: string;
        data?: { user: Record<string, unknown> };
      };

      assert.equal(res.status, 200);
      assert.equal(body.success, true);
      assert.equal(body.message, "Login credentials verified successfully");
      assert.equal(body.data?.user.id, "usr_test_01");
      assert.equal(body.data?.user.email, "admin@finflow.com");
      assert.equal("passwordHash" in (body.data?.user ?? {}), false);
    } finally {
      await server.close();
    }
  });

  it("returns 401 with generic message for unknown email, wrong password, and inactive user", async () => {
    const passwordHash = await hashPassword("ValidPass123!");
    const server = await startTestApp({
      users: [
        {
          id: "usr_active",
          email: "active@finflow.com",
          firstName: "Active",
          lastName: "User",
          passwordHash,
          status: "ACTIVE",
        },
        {
          id: "usr_inactive",
          email: "inactive@finflow.com",
          firstName: "Inactive",
          lastName: "User",
          passwordHash,
          status: "INACTIVE",
        },
      ],
    });

    try {
      const unknownRes = await fetch(`${server.baseUrl}/login`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          email: "missing@finflow.com",
          password: "ValidPass123!",
        }),
      });
      assert.equal(unknownRes.status, 401);
      const unknownBody = (await unknownRes.json()) as {
        success: boolean;
        message: string;
      };
      assert.equal(unknownBody.message, "Invalid email or password");

      const wrongPassRes = await fetch(`${server.baseUrl}/login`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          email: "active@finflow.com",
          password: "WrongPassword!",
        }),
      });
      assert.equal(wrongPassRes.status, 401);

      const inactiveRes = await fetch(`${server.baseUrl}/login`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          email: "inactive@finflow.com",
          password: "ValidPass123!",
        }),
      });
      assert.equal(inactiveRes.status, 401);
      const inactiveBody = (await inactiveRes.json()) as { message: string };
      assert.equal(inactiveBody.message, "Invalid email or password");
    } finally {
      await server.close();
    }
  });

  it("returns 400 on invalid email or missing password", async () => {
    const server = await startTestApp();
    try {
      const badEmail = await fetch(`${server.baseUrl}/login`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email: "not-an-email", password: "abc" }),
      });
      assert.equal(badEmail.status, 400);

      const missingPassword = await fetch(`${server.baseUrl}/login`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email: "user@finflow.com", password: "" }),
      });
      assert.equal(missingPassword.status, 400);
    } finally {
      await server.close();
    }
  });

  it("enforces login rate limiting with HTTP 429", async () => {
    const server = await startTestApp({ maxRequests: 2 });
    try {
      for (let i = 0; i < 2; i += 1) {
        const res = await fetch(`${server.baseUrl}/login`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            email: "nobody@finflow.com",
            password: "Password123!",
          }),
        });
        assert.equal(res.status, 401);
      }

      const limited = await fetch(`${server.baseUrl}/login`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          email: "nobody@finflow.com",
          password: "Password123!",
        }),
      });
      assert.equal(limited.status, 429);
    } finally {
      await server.close();
    }
  });
});
