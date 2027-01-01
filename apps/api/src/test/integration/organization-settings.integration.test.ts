import "../test-env.js";
import { after, before, describe, it } from "node:test";
import assert from "node:assert/strict";
import { app } from "../../app.js";
import { prisma } from "../../infrastructure/database/prisma.js";
import { ORGANIZATION_ID_HEADER } from "../../middleware/organization-context.js";
import {
  createMultiTenantFixtures,
  startTestServer,
  type MultiTenantFixture,
} from "../fixtures/multi-tenant.fixture.js";

describe("Phase 12.9 — Organization Settings APIs (/api/v1/organizations/:id/settings)", () => {
  let fixtures: MultiTenantFixture;
  let apiBase: string;
  let closeServer: () => Promise<void>;

  before(async () => {
    fixtures = await createMultiTenantFixtures();
    const server = await startTestServer(app);
    apiBase = server.apiBase;
    closeServer = server.close;
  });

  after(async () => {
    await prisma.organizationSettings.deleteMany({
      where: { organizationId: { in: [fixtures.orgA.id, fixtures.orgB.id] } },
    });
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

  it("initializes defaults lazily, applies partial updates safely, validates fields, and enforces RBAC & tenant isolation", async () => {
    const adminA = {
      token: fixtures.actors.adminA.accessToken,
      orgId: fixtures.orgA.id,
    };

    // GET initializes defaults idempotently
    const get1 = await reqJson(
      "GET",
      `/organizations/${fixtures.orgA.id}/settings`,
      undefined,
      adminA,
    );
    assert.equal(get1.status, 200, JSON.stringify(get1.json));
    const s1 = get1.json.data as Record<string, unknown>;
    assert.equal(s1.timezone, "UTC");
    assert.equal(s1.defaultCurrency, "INR");
    assert.equal(s1.fiscalYearStartMonth, 4);

    // Partial update preserves unspecified fields
    const patch1 = await reqJson(
      "PATCH",
      `/organizations/${fixtures.orgA.id}/settings`,
      {
        legalName: "FinFlow India Pvt Ltd",
        timezone: "Asia/Kolkata",
        defaultCurrency: "USD",
        notificationPreferences: { invoiceNotifications: true },
      },
      adminA,
    );
    assert.equal(patch1.status, 200, JSON.stringify(patch1.json));
    const s2 = patch1.json.data as Record<string, unknown>;
    assert.equal(s2.legalName, "FinFlow India Pvt Ltd");
    assert.equal(s2.timezone, "Asia/Kolkata");
    assert.equal(s2.defaultCurrency, "USD");
    assert.equal(s2.fiscalYearStartMonth, 4); // preserved

    // Nested notificationPreferences merge preserves earlier flags
    const patch2 = await reqJson(
      "PATCH",
      `/organizations/${fixtures.orgA.id}/settings`,
      { notificationPreferences: { paymentNotifications: false } },
      adminA,
    );
    assert.equal(patch2.status, 200);
    const notif = (patch2.json.data as Record<string, unknown>)
      .notificationPreferences as Record<string, boolean>;
    assert.equal(notif.invoiceNotifications, true);
    assert.equal(notif.paymentNotifications, false);

    // Invalid timezone -> 400
    assert.equal(
      (
        await reqJson(
          "PATCH",
          `/organizations/${fixtures.orgA.id}/settings`,
          { timezone: "Mars/Olympus" },
          adminA,
        )
      ).status,
      400,
    );

    // Invalid currency -> 400
    assert.equal(
      (
        await reqJson(
          "PATCH",
          `/organizations/${fixtures.orgA.id}/settings`,
          { defaultCurrency: "INVALID" },
          adminA,
        )
      ).status,
      400,
    );

    // Invalid fiscal year month -> 400
    assert.equal(
      (
        await reqJson(
          "PATCH",
          `/organizations/${fixtures.orgA.id}/settings`,
          { fiscalYearStartMonth: 13 },
          adminA,
        )
      ).status,
      400,
    );

    // Unknown property (mass assignment) -> 400
    assert.equal(
      (
        await reqJson(
          "PATCH",
          `/organizations/${fixtures.orgA.id}/settings`,
          { organizationId: fixtures.orgB.id },
          adminA,
        )
      ).status,
      400,
    );

    // Cross-tenant access -> 403 (requireMatchingOrganizationParam)
    const cross = await reqJson(
      "GET",
      `/organizations/${fixtures.orgB.id}/settings`,
      undefined,
      adminA,
    );
    assert.equal(cross.status, 403);

    // Unauthenticated -> 401
    assert.equal(
      (await reqJson("GET", `/organizations/${fixtures.orgA.id}/settings`))
        .status,
      401,
    );

    // Viewer lacks settings.read -> 403
    assert.equal(
      (
        await reqJson(
          "GET",
          `/organizations/${fixtures.orgA.id}/settings`,
          undefined,
          {
            token: fixtures.actors.viewerA.accessToken,
            orgId: fixtures.orgA.id,
          },
        )
      ).status,
      403,
    );
  });
});
