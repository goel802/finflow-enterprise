import { describe, it } from "node:test";
import assert from "node:assert/strict";
import http from "node:http";
import type { AddressInfo } from "node:net";
import cookieParser from "cookie-parser";
import express from "express";
import { verifyPassword } from "../password.service.js";
import { createAuthRouter } from "../auth.routes.js";
import { createLoginRateLimiter } from "../auth.rate-limit.js";
import type { AuthUserRecord, AuthUserRepository } from "../auth.service.js";
import type { AuthSessionRepository } from "../session.repository.js";
import { errorHandler } from "../../../middleware/error-handler.js";

async function startRegisterTestApp(initialUsers: AuthUserRecord[] = []) {
  const users = [...initialUsers];
  const repository: AuthUserRepository = {
    async findByEmail(email) {
      return users.find((u) => u.email === email) ?? null;
    },
    async createUser(input) {
      const created: AuthUserRecord = {
        id: `usr_test_${users.length + 1}`,
        email: input.email,
        firstName: input.firstName,
        lastName: input.lastName,
        passwordHash: input.passwordHash,
        status: "ACTIVE",
      };
      users.push(created);
      return created;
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
      registerLimiter: createLoginRateLimiter({
        windowMs: 60_000,
        max: 20,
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

  return {
    baseUrl: `http://127.0.0.1:${port}/api/v1/auth`,
    users,
    close: () =>
      new Promise<void>((resolve, reject) =>
        server.close((err) => (err ? reject(err) : resolve())),
      ),
  };
}

describe("POST /api/v1/auth/register", () => {
  it("registers a new user, hashes password with Argon2id, sets cookies, and returns 201", async () => {
    const server = await startRegisterTestApp();
    try {
      const res = await fetch(`${server.baseUrl}/register`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          firstName: "  Jane ",
          lastName: " Doe ",
          email: "  Jane.Doe@FinFlow.COM ",
          password: "SecurePassword!2026",
        }),
      });

      const body = (await res.json()) as {
        success: boolean;
        message: string;
        data: {
          accessToken: string;
          user: {
            id: string;
            email: string;
            firstName: string;
            lastName: string;
          };
        };
      };

      assert.equal(res.status, 201);
      assert.equal(body.success, true);
      assert.equal(body.data.user.email, "jane.doe@finflow.com");
      assert.equal(body.data.user.firstName, "Jane");
      assert.equal(body.data.user.lastName, "Doe");
      assert.equal(typeof body.data.accessToken, "string");
      assert.equal(
        "passwordHash" in (body.data.user as Record<string, unknown>),
        false,
      );

      const cookies = res.headers.getSetCookie();
      assert.equal(
        cookies.some((c) => c.startsWith("finflow_refresh_token=")),
        true,
      );
      assert.equal(
        cookies.some((c) => c.startsWith("finflow_csrf_token=")),
        true,
      );

      assert.equal(server.users.length, 1);
      assert.equal(
        await verifyPassword("SecurePassword!2026", server.users[0]!.passwordHash),
        true,
      );
    } finally {
      await server.close();
    }
  });

  it("returns 409 when registering with an already existing normalized email", async () => {
    const server = await startRegisterTestApp([
      {
        id: "usr_existing_01",
        email: "existing@finflow.com",
        firstName: "Existing",
        lastName: "User",
        passwordHash: "$argon2id$v=19$m=19456,t=2,p=1$fake$fake",
        status: "ACTIVE",
      },
    ]);

    try {
      const res = await fetch(`${server.baseUrl}/register`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          firstName: "New",
          lastName: "User",
          email: "  EXISTING@finflow.com ",
          password: "AnotherStrongPassword!2026",
        }),
      });

      const body = (await res.json()) as { success: boolean; message: string };
      assert.equal(res.status, 409);
      assert.equal(body.success, false);
    } finally {
      await server.close();
    }
  });

  it("returns 400 when password violates the 12-character policy or required fields are missing", async () => {
    const server = await startRegisterTestApp();
    try {
      const res = await fetch(`${server.baseUrl}/register`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          firstName: "",
          lastName: "User",
          email: "not-an-email",
          password: "short",
        }),
      });

      const body = (await res.json()) as {
        success: boolean;
        errors: Record<string, string[]>;
      };
      assert.equal(res.status, 400);
      assert.equal(body.success, false);
      assert.ok(body.errors.firstName);
      assert.ok(body.errors.email);
      assert.ok(body.errors.password);
    } finally {
      await server.close();
    }
  });
});
