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

  it("Phase 12.4: retrieves details, updates profile safely, protects last OWNER, revokes sessions on suspend, and enforces tenant isolation", async () => {
    const adminA = {
      token: fixtures.actors.adminA.accessToken,
      orgId: fixtures.orgA.id,
    };

    const targetEmail = `Lifecycle.${randomUUID().slice(0, 6)}@example.com`;
    const created = await reqJson(
      "POST",
      "/users",
      {
        firstName: "Aarav",
        lastName: "Mehta",
        email: targetEmail,
        password: "StrongPassword123!",
      },
      adminA,
    );
    assert.equal(created.status, 201);
    const targetUserId = String((created.json.data as Record<string, unknown>).id);
    createdUserIds.push(targetUserId);

    // Seed an active AuthSession for the target user
    const session = await prisma.authSession.create({
      data: {
        userId: targetUserId,
        refreshTokenHash: `hash-${randomUUID()}`,
        tokenFamilyId: `fam-${randomUUID()}`,
        expiresAt: new Date(Date.now() + 24 * 60 * 60 * 1000),
      },
    });

    // GET details
    const detail = await reqJson("GET", `/users/${targetUserId}`, undefined, adminA);
    assert.equal(detail.status, 200);
    assert.equal("passwordHash" in (detail.json.data as Record<string, unknown>), false);

    // Cross-tenant GET -> 404
    const crossGet = await reqJson("GET", `/users/${targetUserId}`, undefined, {
      token: fixtures.actors.ownerB.accessToken,
      orgId: fixtures.orgB.id,
    });
    assert.equal(crossGet.status, 404);

    // Empty PATCH -> 400
    assert.equal((await reqJson("PATCH", `/users/${targetUserId}`, {}, adminA)).status, 400);

    // Prohibited field PATCH (passwordHash / status) -> 400
    assert.equal(
      (await reqJson("PATCH", `/users/${targetUserId}`, { status: "SUSPENDED" }, adminA)).status,
      400,
    );

    // Valid profile PATCH
    const updated = await reqJson(
      "PATCH",
      `/users/${targetUserId}`,
      { firstName: "Aarav-Updated" },
      adminA,
    );
    assert.equal(updated.status, 200);
    assert.equal((updated.json.data as Record<string, unknown>).firstName, "Aarav-Updated");

    // Last active OWNER protection -> 409
    const ownerSuspend = await reqJson(
      "PATCH",
      `/users/${fixtures.actors.ownerA.userId}/status`,
      { status: "SUSPENDED", reason: "Attempted lockout" },
      adminA,
    );
    assert.equal(ownerSuspend.status, 409);

    // Suspend target user -> revokes active AuthSession
    const suspendRes = await reqJson(
      "PATCH",
      `/users/${targetUserId}/status`,
      { status: "SUSPENDED", reason: "Compliance review" },
      adminA,
    );
    assert.equal(suspendRes.status, 200);
    assert.equal(
      ((suspendRes.json.data as Record<string, unknown>).membership as Record<string, unknown>).status,
      "SUSPENDED",
    );

    const revokedSession = await prisma.authSession.findUniqueOrThrow({
      where: { id: session.id },
    });
    assert.ok(revokedSession.revokedAt !== null);

    // Reactivate target user
    const reactivateRes = await reqJson(
      "PATCH",
      `/users/${targetUserId}/status`,
      { status: "ACTIVE", reason: "Review cleared" },
      adminA,
    );
    assert.equal(reactivateRes.status, 200);
    assert.equal(
      ((reactivateRes.json.data as Record<string, unknown>).membership as Record<string, unknown>).status,
      "ACTIVE",
    );
  });

  it("Phase 12.8: assigns, lists, revokes user roles, blocks cross-tenant roles, duplicates, and protects last OWNER", async () => {
    const adminA = {
      token: fixtures.actors.adminA.accessToken,
      orgId: fixtures.orgA.id,
    };

    const targetEmail = `RoleAssign.${randomUUID().slice(0, 6)}@example.com`;
    const created = await reqJson(
      "POST",
      "/users",
      {
        firstName: "Riya",
        lastName: "Verma",
        email: targetEmail,
        password: "StrongPassword123!",
      },
      adminA,
    );
    assert.equal(created.status, 201);
    const userId = String((created.json.data as Record<string, unknown>).id);
    createdUserIds.push(userId);

    const viewerRoleA = await prisma.role.findFirstOrThrow({
      where: { organizationId: fixtures.orgA.id, name: "VIEWER" },
    });
    const ownerRoleA = await prisma.role.findFirstOrThrow({
      where: { organizationId: fixtures.orgA.id, name: "OWNER" },
    });
    const viewerRoleB = await prisma.role.findFirstOrThrow({
      where: { organizationId: fixtures.orgB.id, name: "VIEWER" },
    });

    // Assign role (PUT replaces role set atomically)
    const putOk = await reqJson(
      "PUT",
      `/users/${userId}/roles`,
      { roleIds: [viewerRoleA.id] },
      adminA,
    );
    assert.equal(putOk.status, 200, JSON.stringify(putOk.json));

    // Duplicate roleIds -> 400
    const dup = await reqJson(
      "PUT",
      `/users/${userId}/roles`,
      { roleIds: [viewerRoleA.id, viewerRoleA.id] },
      adminA,
    );
    assert.equal(dup.status, 400);

    // Cross-tenant role from Org B -> 400
    const crossRole = await reqJson(
      "PUT",
      `/users/${userId}/roles`,
      { roleIds: [viewerRoleB.id] },
      adminA,
    );
    assert.equal(crossRole.status, 400);

    // List roles
    const listRes = await reqJson("GET", `/users/${userId}/roles`, undefined, adminA);
    assert.equal(listRes.status, 200);
    const roles = (listRes.json.data as Record<string, unknown>).roles as Array<Record<string, unknown>>;
    assert.equal(roles.length, 1);
    assert.equal(roles[0]?.id, viewerRoleA.id);

    // Last active OWNER protection on PUT replace -> 409
    const replaceOwner = await reqJson(
      "PUT",
      `/users/${fixtures.actors.ownerA.userId}/roles`,
      { roleIds: [viewerRoleA.id] },
      adminA,
    );
    assert.equal(replaceOwner.status, 409);

    // Last active OWNER protection on DELETE revoke -> 409
    const revokeOwner = await reqJson(
      "DELETE",
      `/users/${fixtures.actors.ownerA.userId}/roles/${ownerRoleA.id}`,
      undefined,
      adminA,
    );
    assert.equal(revokeOwner.status, 409);

    // Revoke VIEWER role from target user
    const revokeOk = await reqJson(
      "DELETE",
      `/users/${userId}/roles/${viewerRoleA.id}`,
      undefined,
      adminA,
    );
    assert.equal(revokeOk.status, 200);

    // Revoke again -> 404
    const revokeAgain = await reqJson(
      "DELETE",
      `/users/${userId}/roles/${viewerRoleA.id}`,
      undefined,
      adminA,
    );
    assert.equal(revokeAgain.status, 404);
  });
});
