import "../test-env.js";
import { after, before, describe, it } from "node:test";
import assert from "node:assert/strict";
import { app } from "../../app.js";
import { prisma } from "../../infrastructure/database/prisma.js";
import { ORGANIZATION_ID_HEADER } from "../../middleware/organization-context.js";
import { recordAuditEvent } from "../../modules/audit/audit.service.js";
import {
  createMultiTenantFixtures,
  startTestServer,
  type MultiTenantFixture,
} from "../fixtures/multi-tenant.fixture.js";

describe("Phase 12.11 — Audit Logs APIs (/api/v1/audit-logs)", () => {
  let fixtures: MultiTenantFixture;
  let apiBase: string;
  let closeServer: () => Promise<void>;
  let orgALogId: string;
  let orgBLogId: string;

  before(async () => {
    fixtures = await createMultiTenantFixtures();
    const server = await startTestServer(app);
    apiBase = server.apiBase;
    closeServer = server.close;

    const logA = await recordAuditEvent({
      organizationId: fixtures.orgA.id,
      actorUserId: fixtures.actors.adminA.userId,
      eventType: "USER_ROLE_ASSIGNED",
      action: "roles.assign",
      resourceType: "User",
      resourceId: fixtures.actors.viewerA.userId,
      description: "Assigned VIEWER role",
      metadata: {
        roleName: "VIEWER",
        passwordHash: "secret-hash-should-redact",
        nested: { apiKey: "top-secret-key" },
      },
      requestId: "req-audit-test-1",
    });
    orgALogId = logA.id;

    const logB = await recordAuditEvent({
      organizationId: fixtures.orgB.id,
      actorUserId: fixtures.actors.ownerB.userId,
      eventType: "ORGANIZATION_UPDATED",
      action: "settings.update",
      resourceType: "Organization",
      resourceId: fixtures.orgB.id,
    });
    orgBLogId = logB.id;
  });

  after(async () => {
    await prisma.auditLog.deleteMany({
      where: { organizationId: { in: [fixtures.orgA.id, fixtures.orgB.id] } },
    });
    await closeServer();
    await fixtures.cleanup();
  });

  async function reqJson(
    method: string,
    pathUrl: string,
    options?: { token?: string; orgId?: string; body?: unknown },
  ) {
    const headers: Record<string, string> = {};
    if (options?.body !== undefined) headers["content-type"] = "application/json";
    if (options?.token) headers.authorization = `Bearer ${options.token}`;
    if (options?.orgId) headers[ORGANIZATION_ID_HEADER] = options.orgId;
    const res = await fetch(`${apiBase}${pathUrl}`, {
      method,
      headers,
      body: options?.body !== undefined ? JSON.stringify(options.body) : undefined,
    });
    const json = (await res.json()) as Record<string, unknown>;
    return { status: res.status, json };
  }

  it("redacts sensitive metadata, filters logs, isolates tenants, enforces RBAC, and prevents mutation", async () => {
    const adminA = {
      token: fixtures.actors.adminA.accessToken,
      orgId: fixtures.orgA.id,
    };

    // List & filter
    const listRes = await reqJson(
      "GET",
      `/audit-logs?eventType=USER_ROLE_ASSIGNED&actorUserId=${fixtures.actors.adminA.userId}`,
      adminA,
    );
    assert.equal(listRes.status, 200, JSON.stringify(listRes.json));
    const items = (listRes.json.data as Record<string, unknown>).items as Array<
      Record<string, unknown>
    >;
    assert.equal(items.length, 1);
    assert.equal(items[0]?.id, orgALogId);

    // Metadata redaction verified
    const meta = items[0]?.metadata as Record<string, unknown>;
    assert.equal(meta.roleName, "VIEWER");
    assert.equal(meta.passwordHash, "[REDACTED]");
    assert.equal((meta.nested as Record<string, unknown>).apiKey, "[REDACTED]");

    // Single detail
    const detail = await reqJson("GET", `/audit-logs/${orgALogId}`, adminA);
    assert.equal(detail.status, 200);

    // Cross-tenant detail -> 404
    const crossDetail = await reqJson("GET", `/audit-logs/${orgBLogId}`, adminA);
    assert.equal(crossDetail.status, 404);

    // Append-only: no PATCH/DELETE endpoints exist -> 404
    assert.equal(
      (await reqJson("PATCH", `/audit-logs/${orgALogId}`, { ...adminA, body: {} })).status,
      404,
    );
    assert.equal(
      (await reqJson("DELETE", `/audit-logs/${orgALogId}`, adminA)).status,
      404,
    );

    // Unauthenticated -> 401
    assert.equal((await reqJson("GET", "/audit-logs")).status, 401);

    // Viewer lacks audit_logs.read -> 403
    assert.equal(
      (
        await reqJson("GET", "/audit-logs", {
          token: fixtures.actors.viewerA.accessToken,
          orgId: fixtures.orgA.id,
        })
      ).status,
      403,
    );
  });
});
