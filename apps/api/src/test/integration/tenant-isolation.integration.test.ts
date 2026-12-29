import "../test-env.js";
import { after, before, describe, it } from "node:test";
import assert from "node:assert/strict";
import express from "express";
import { app } from "../../app.js";
import { prisma } from "../../infrastructure/database/prisma.js";
import {
  createTenantScope,
  requireOrganizationContext,
} from "../../infrastructure/database/tenant-scope.js";
import { authenticate } from "../../middleware/authenticate.js";
import { requirePermission } from "../../middleware/authorize.js";
import {
  ORGANIZATION_ID_HEADER,
  resolveOrganizationContext,
} from "../../middleware/organization-context.js";
import {
  createMultiTenantFixtures,
  startTestServer,
  type MultiTenantFixture,
  type TenantScopedMockRecord,
} from "../fixtures/multi-tenant.fixture.js";

function mountTenantScopedTestRoutes(fx: MultiTenantFixture) {
  const testApp = express();
  testApp.use(express.json());

  const handleGet =
    (map: Map<string, TenantScopedMockRecord>, permission: Parameters<typeof requirePermission>[0]) =>
    [
      authenticate,
      resolveOrganizationContext,
      requirePermission(permission),
      (req: express.Request, res: express.Response) => {
        const ctx = requireOrganizationContext(req);
        const scope = createTenantScope(ctx);
        const record = map.get(String(req.params.id));
        if (!record || record.organizationId !== scope.organizationId) {
          res.status(404).json({ success: false, message: "Resource not found" });
          return;
        }
        res.status(200).json({ success: true, data: record });
      },
    ];

  const handleUpdate =
    (map: Map<string, TenantScopedMockRecord>, permission: Parameters<typeof requirePermission>[0]) =>
    [
      authenticate,
      resolveOrganizationContext,
      requirePermission(permission),
      (req: express.Request, res: express.Response) => {
        const ctx = requireOrganizationContext(req);
        const scope = createTenantScope(ctx);
        const record = map.get(String(req.params.id));
        if (!record || record.organizationId !== scope.organizationId) {
          res.status(404).json({ success: false, message: "Resource not found" });
          return;
        }
        res.status(200).json({ success: true, data: { ...record, updated: true } });
      },
    ];

  const handleDelete =
    (map: Map<string, TenantScopedMockRecord>, permission: Parameters<typeof requirePermission>[0]) =>
    [
      authenticate,
      resolveOrganizationContext,
      requirePermission(permission),
      (req: express.Request, res: express.Response) => {
        const ctx = requireOrganizationContext(req);
        const scope = createTenantScope(ctx);
        const record = map.get(String(req.params.id));
        if (!record || record.organizationId !== scope.organizationId) {
          res.status(404).json({ success: false, message: "Resource not found" });
          return;
        }
        res.status(200).json({ success: true, deleted: true });
      },
    ];

  testApp.get("/scoped/customers/:id", ...handleGet(fx.domainRecords.customers, "customers.read"));
  testApp.patch("/scoped/partners/:id", ...handleUpdate(fx.domainRecords.partners, "partners.update"));
  testApp.delete("/scoped/commissions/:id", ...handleDelete(fx.domainRecords.commissions, "commissions.update"));
  testApp.get("/scoped/payouts/:id", ...handleGet(fx.domainRecords.payouts, "payouts.read"));
  testApp.get("/scoped/invoices/:id", ...handleGet(fx.domainRecords.invoices, "invoices.read"));
  testApp.get("/scoped/payments/:id", ...handleGet(fx.domainRecords.payments, "payments.read"));

  return testApp;
}

describe("Phase 4.7 — Multi-Tenant Isolation Integration Tests", () => {
  let fx: MultiTenantFixture;
  let apiBase: string;
  let closeAppServer: () => Promise<void>;
  let scopedBase: string;
  let closeScopedServer: () => Promise<void>;

  before(async () => {
    fx = await createMultiTenantFixtures();
    const mainSrv = await startTestServer(app);
    apiBase = mainSrv.apiBase;
    closeAppServer = mainSrv.close;

    const scopedApp = mountTenantScopedTestRoutes(fx);
    const scopedSrv = await startTestServer(scopedApp);
    scopedBase = scopedSrv.baseUrl;
    closeScopedServer = scopedSrv.close;
  });

  after(async () => {
    await closeScopedServer();
    await closeAppServer();
    await fx.cleanup();
  });

  it("enforces organization membership context, dual-org switching, and cross-tenant isolation on real APIs", async () => {
    const { ownerA, ownerB, dualOrgUser } = fx.actors;

    // 1. User A can access Organization A
    const okA = await fetch(`${apiBase}/organizations/${fx.orgA.id}`, {
      headers: {
        Authorization: `Bearer ${ownerA.accessToken}`,
        [ORGANIZATION_ID_HEADER]: fx.orgA.id,
      },
    });
    assert.equal(okA.status, 200);

    // 2. User A cannot access Organization B without membership
    const denyB = await fetch(`${apiBase}/organizations/${fx.orgB.id}`, {
      headers: {
        Authorization: `Bearer ${ownerA.accessToken}`,
        [ORGANIZATION_ID_HEADER]: fx.orgB.id,
      },
    });
    assert.equal(denyB.status, 403);

    // 3. Dual-org user can access Org A and Org B separately
    const dualA = await fetch(`${apiBase}/organizations/${fx.orgA.id}/members`, {
      headers: {
        Authorization: `Bearer ${dualOrgUser.accessToken}`,
        [ORGANIZATION_ID_HEADER]: fx.orgA.id,
      },
    });
    assert.equal(dualA.status, 200);

    const dualB = await fetch(`${apiBase}/organizations/${fx.orgB.id}/members`, {
      headers: {
        Authorization: `Bearer ${dualOrgUser.accessToken}`,
        [ORGANIZATION_ID_HEADER]: fx.orgB.id,
      },
    });
    assert.equal(dualB.status, 200);

    // 10 & 11. Cannot bypass isolation using body-supplied organizationId or query parameters
    const bodyBypass = await fetch(
      `${apiBase}/organizations/${fx.orgA.id}/members?organizationId=${fx.orgB.id}`,
      {
        headers: {
          Authorization: `Bearer ${ownerA.accessToken}`,
          [ORGANIZATION_ID_HEADER]: fx.orgA.id,
        },
      },
    );
    assert.equal(bodyBypass.status, 200);
    const bodyBypassJson = (await bodyBypass.json()) as {
      data: { members: Array<{ organizationId: string }> };
    };
    assert.ok(
      bodyBypassJson.data.members.every((m) => m.organizationId === fx.orgA.id),
    );

    const roleCreateBodyBypass = await fetch(`${apiBase}/roles`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${ownerA.accessToken}`,
        [ORGANIZATION_ID_HEADER]: fx.orgA.id,
      },
      body: JSON.stringify({
        name: `CUSTOM_ISOLATED_${fx.runId}`,
        description: "Created in Org A despite body orgId",
        organizationId: fx.orgB.id,
      }),
    });
    assert.equal(roleCreateBodyBypass.status, 201);
    const createdRole = (await roleCreateBodyBypass.json()) as {
      data: { role: { id: string; organizationId: string } };
    };
    assert.equal(createdRole.data.role.organizationId, fx.orgA.id);

    // 12. Cannot access nested routes belonging to another organization
    const nestedCrossTenant = await fetch(
      `${apiBase}/organizations/${fx.orgB.id}/members/${ownerB.membershipId}`,
      {
        headers: {
          Authorization: `Bearer ${ownerA.accessToken}`,
          [ORGANIZATION_ID_HEADER]: fx.orgA.id,
        },
      },
    );
    assert.equal(nestedCrossTenant.status, 403);
  });

  it("blocks cross-tenant access to customer, partner, commission, payout, invoice, and payment scopes", async () => {
    const { ownerA } = fx.actors;
    const custBId = `cust-b-${fx.runId}`;
    const partBId = `part-b-${fx.runId}`;
    const commBId = `comm-b-${fx.runId}`;
    const paytBId = `payt-b-${fx.runId}`;
    const invBId = `inv-b-${fx.runId}`;
    const paymBId = `paym-b-${fx.runId}`;

    const headers = {
      Authorization: `Bearer ${ownerA.accessToken}`,
      [ORGANIZATION_ID_HEADER]: fx.orgA.id,
    };

    assert.equal(
      (await fetch(`${scopedBase}/scoped/customers/${custBId}`, { headers })).status,
      404,
    );
    assert.equal(
      (
        await fetch(`${scopedBase}/scoped/partners/${partBId}`, {
          method: "PATCH",
          headers,
        })
      ).status,
      404,
    );
    assert.equal(
      (
        await fetch(`${scopedBase}/scoped/commissions/${commBId}`, {
          method: "DELETE",
          headers,
        })
      ).status,
      404,
    );
    assert.equal(
      (await fetch(`${scopedBase}/scoped/payouts/${paytBId}`, { headers })).status,
      404,
    );
    assert.equal(
      (await fetch(`${scopedBase}/scoped/invoices/${invBId}`, { headers })).status,
      404,
    );
    assert.equal(
      (await fetch(`${scopedBase}/scoped/payments/${paymBId}`, { headers })).status,
      404,
    );
  });

  it("rejects suspended organization access and suspended/revoked memberships immediately", async () => {
    const {
      ownerB,
      inactiveMembershipUser,
      revokedMembershipUser,
    } = fx.actors;

    // Inactive/suspended membership rejected
    const suspendedMemRes = await fetch(
      `${apiBase}/organizations/${fx.orgA.id}`,
      {
        headers: {
          Authorization: `Bearer ${inactiveMembershipUser.accessToken}`,
          [ORGANIZATION_ID_HEADER]: fx.orgA.id,
        },
      },
    );
    assert.equal(suspendedMemRes.status, 403);

    // Revoked membership rejected
    const revokedMemRes = await fetch(
      `${apiBase}/organizations/${fx.orgA.id}`,
      {
        headers: {
          Authorization: `Bearer ${revokedMembershipUser.accessToken}`,
          [ORGANIZATION_ID_HEADER]: fx.orgA.id,
        },
      },
    );
    assert.equal(revokedMemRes.status, 403);

    // Suspended organization rejected immediately
    await prisma.organization.update({
      where: { id: fx.orgB.id },
      data: { status: "SUSPENDED" },
    });

    const suspendedOrgRes = await fetch(
      `${apiBase}/organizations/${fx.orgB.id}`,
      {
        headers: {
          Authorization: `Bearer ${ownerB.accessToken}`,
          [ORGANIZATION_ID_HEADER]: fx.orgB.id,
        },
      },
    );
    assert.equal(suspendedOrgRes.status, 403);

    // Restore Org B to ACTIVE for subsequent test suites
    await prisma.organization.update({
      where: { id: fx.orgB.id },
      data: { status: "ACTIVE" },
    });
  });
});
