import "../test-env.js";
import { after, before, describe, it } from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { app } from "../../app.js";
import { prisma } from "../../infrastructure/database/prisma.js";
import { ORGANIZATION_ID_HEADER } from "../../middleware/organization-context.js";
import {
  createMultiTenantFixtures,
  startTestServer,
  type MultiTenantFixture,
} from "../fixtures/multi-tenant.fixture.js";

describe("Phase 12.3 — User Management APIs (POST/GET /api/v1/users)", () => {
  let fixtures: MultiTenantFixture;
  let apiBase: string;
  let closeServer: () => Promise<void>;
  const createdUserIds: string[] = [];

  before(async () => {
    fixtures = await createMultiTenantFixtures();
    const server = await startTestServer(app);
    apiBase = server.apiBase;
    closeServer = server.close;
  });

  after(async () => {
    if (createdUserIds.length > 0) {
      await prisma.organizationMembership.deleteMany({
        where: { userId: { in: createdUserIds } },
      });
      await prisma.user.deleteMany({
        where: { id: { in: createdUserIds } },
      });
    }
    await closeServer();
    await fixtures.cleanup();
  });

  async function reqJson(
    method: string,
    pathUrl: string,
    body?: unknown,
    options?: { token?: string; orgId?: string },
  ) {
    const headers: Record<string, string> = {};
    if (body !== undefined) headers["content-type"] = "application/json";
    if (options?.token) headers.authorization = `Bearer ${options.token}`;
    if (options?.orgId) headers[ORGANIZATION_ID_HEADER] = options.orgId;
    const res = await fetch(`${apiBase}${pathUrl}`, {
      method,
      headers,
      body: body !== undefined ? JSON.stringify(body) : undefined,
    });
    const json = (await res.json()) as Record<string, unknown>;
    return { status: res.status, json };
  }

  it("creates, normalizes email, hides passwordHash, blocks duplicates/mass-assignment, and isolates tenants", async () => {
    const adminA = {
      token: fixtures.actors.adminA.accessToken,
      orgId: fixtures.orgA.id,
    };
    const email = `NewUser.${randomUUID().slice(0, 6)}@Example.COM`;

    // Valid creation
    const createRes = await reqJson(
      "POST",
      "/users",
      {
        firstName: "Priya",
        lastName: "Sharma",
        email,
        password: "StrongPassword123!",
      },
      adminA,
    );
    assert.equal(createRes.status, 201, JSON.stringify(createRes.json));
    const user = createRes.json.data as Record<string, unknown>;
    createdUserIds.push(String(user.id));

    assert.equal(user.email, email.toLowerCase());
    assert.equal("passwordHash" in user, false);
    assert.equal("password" in user, false);
    assert.equal(
      (user.membership as Record<string, unknown>).organizationId,
      fixtures.orgA.id,
    );

    // Duplicate email -> 409
    const dupRes = await reqJson(
      "POST",
      "/users",
      {
        firstName: "Priya",
        lastName: "Clone",
        email: email.toLowerCase(),
        password: "StrongPassword123!",
      },
      adminA,
    );
    assert.equal(dupRes.status, 409);

    // Mass-assignment (organizationId / roleIds) -> 400
    const massRes = await reqJson(
      "POST",
      "/users",
      {
        firstName: "Evil",
        lastName: "User",
        email: `evil-${randomUUID().slice(0, 6)}@example.com`,
        password: "StrongPassword123!",
        organizationId: fixtures.orgB.id,
      },
      adminA,
    );
    assert.equal(massRes.status, 400);

    // List + case-insensitive search in Org A finds Priya
    const searchA = await reqJson(
      "GET",
      `/users?search=sharma&page=1&limit=10&sortBy=email&sortOrder=asc`,
      undefined,
      adminA,
    );
    assert.equal(searchA.status, 200);
    const itemsA = (
      (searchA.json.data as Record<string, unknown>).items as Array<
        Record<string, unknown>
      >
    );
    assert.ok(itemsA.some((u) => u.id === user.id));
    for (const item of itemsA) {
      assert.equal("passwordHash" in item, false);
    }

    // Org B search MUST NOT see Org A's user
    const searchB = await reqJson(
      "GET",
      `/users?search=${encodeURIComponent(email.toLowerCase())}`,
      undefined,
      {
        token: fixtures.actors.ownerB.accessToken,
        orgId: fixtures.orgB.id,
      },
    );
    assert.equal(searchB.status, 200);
    const itemsB = (
      (searchB.json.data as Record<string, unknown>).items as Array<
        Record<string, unknown>
      >
    );
    assert.equal(itemsB.length, 0);

    // Unauthenticated -> 401
    assert.equal((await reqJson("GET", "/users")).status, 401);

    // Viewer lacks users.invite -> 403
    const viewerCreate = await reqJson(
      "POST",
      "/users",
      {
        firstName: "Blocked",
        lastName: "User",
        email: `blocked-${randomUUID().slice(0, 6)}@example.com`,
        password: "StrongPassword123!",
      },
      {
        token: fixtures.actors.viewerA.accessToken,
        orgId: fixtures.orgA.id,
      },
    );
    assert.equal(viewerCreate.status, 403);
  });
});
