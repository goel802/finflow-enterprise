import "../test-env.js";
import { after, before, describe, it } from "node:test";
import assert from "node:assert/strict";
import express from "express";
import { app } from "../../app.js";
import { prisma } from "../../infrastructure/database/prisma.js";
import { authenticate } from "../../middleware/authenticate.js";
import { requirePermission } from "../../middleware/authorize.js";
import {
  ORGANIZATION_ID_HEADER,
  resolveOrganizationContext,
} from "../../middleware/organization-context.js";
import type { PermissionKey } from "../../modules/rbac/permissions.catalog.js";
import {
  createMultiTenantFixtures,
  startTestServer,
  type MultiTenantFixture,
} from "../fixtures/multi-tenant.fixture.js";

function createRbacMatrixApp() {
  const matrixApp = express();
  matrixApp.use(express.json());

  const mountCheck = (path: string, perm: PermissionKey) => {
    matrixApp.get(
      path,
      authenticate,
      resolveOrganizationContext,
      requirePermission(perm),
      (_req, res) => {
        res.status(200).json({ success: true, permission: perm });
      },
    );
  };

  mountCheck("/rbac-check/customers-read", "customers.read");
  mountCheck("/rbac-check/customers-create", "customers.create");
  mountCheck("/rbac-check/partners-verify", "partners.verify");
  mountCheck("/rbac-check/payouts-approve", "payouts.approve");
  mountCheck("/rbac-check/payouts-read", "payouts.read");
  mountCheck("/rbac-check/invoices-issue", "invoices.issue");
  mountCheck("/rbac-check/payments-refund", "payments.refund");
  mountCheck("/rbac-check/reports-export", "reports.export");

  // Unknown permission key test (cast to simulate misconfigured route)
  matrixApp.get(
    "/rbac-check/unknown",
    authenticate,
    resolveOrganizationContext,
    requirePermission("nonexistent.permission" as PermissionKey),
    (_req, res) => {
      res.status(200).json({ success: true });
    },
  );

  // Failing resolver test (simulates DB/Redis outage -> must fail closed)
  matrixApp.get(
    "/rbac-check/db-failure",
    authenticate,
    resolveOrganizationContext,
    requirePermission("customers.read", {
      resolvePermissions: async () => {
        throw new Error("Simulated database/Redis outage");
      },
    }),
    (_req, res) => {
      res.status(200).json({ success: true });
    },
  );

  return matrixApp;
}

describe("Phase 4.7 — RBAC Integration Tests", () => {
  let fx: MultiTenantFixture;
  let apiBase: string;
  let closeAppServer: () => Promise<void>;
  let matrixBase: string;
  let closeMatrixServer: () => Promise<void>;

  before(async () => {
    fx = await createMultiTenantFixtures();
    const mainSrv = await startTestServer(app);
    apiBase = mainSrv.apiBase;
    closeAppServer = mainSrv.close;

    const matrixSrv = await startTestServer(createRbacMatrixApp());
    matrixBase = matrixSrv.baseUrl;
    closeMatrixServer = matrixSrv.close;
  });

  after(async () => {
    await closeMatrixServer();
    await closeAppServer();
    await fx.cleanup();
  });

  it("enforces role permissions for OWNER, ADMIN, FINANCE_MANAGER, FINANCE_EXECUTIVE, SALES_MANAGER, and VIEWER", async () => {
    const {
      ownerA,
      adminA,
      financeManagerA,
      financeExecutiveA,
      salesManagerA,
      viewerA,
    } = fx.actors;

    const headersFor = (token: string) => ({
      Authorization: `Bearer ${token}`,
      [ORGANIZATION_ID_HEADER]: fx.orgA.id,
    });

    // Missing authentication -> 401
    assert.equal((await fetch(`${apiBase}/roles`)).status, 401);

    // OWNER: org-level admin access (settings.update, roles.create, payouts.approve)
    assert.equal(
      (
        await fetch(`${apiBase}/organizations/${fx.orgA.id}`, {
          method: "PATCH",
          headers: { ...headersFor(ownerA.accessToken), "Content-Type": "application/json" },
          body: JSON.stringify({ name: fx.orgA.name }),
        })
      ).status,
      200,
    );
    assert.equal(
      (
        await fetch(`${matrixBase}/rbac-check/payouts-approve`, {
          headers: headersFor(ownerA.accessToken),
        })
      ).status,
      200,
    );

    // ADMIN: user & role management allowed, but not payouts.approve unless granted
    assert.equal(
      (
        await fetch(`${apiBase}/organizations/${fx.orgA.id}/members`, {
          headers: headersFor(adminA.accessToken),
        })
      ).status,
      200,
    );
    assert.equal(
      (
        await fetch(`${apiBase}/roles`, {
          headers: headersFor(adminA.accessToken),
        })
      ).status,
      200,
    );

    // FINANCE_MANAGER: finance approvals allowed, user/role administration denied
    assert.equal(
      (
        await fetch(`${matrixBase}/rbac-check/payouts-approve`, {
          headers: headersFor(financeManagerA.accessToken),
        })
      ).status,
      200,
    );
    assert.equal(
      (
        await fetch(`${matrixBase}/rbac-check/payments-refund`, {
          headers: headersFor(financeManagerA.accessToken),
        })
      ).status,
      200,
    );
    assert.equal(
      (
        await fetch(`${apiBase}/roles`, {
          method: "POST",
          headers: {
            ...headersFor(financeManagerA.accessToken),
            "Content-Type": "application/json",
          },
          body: JSON.stringify({ name: `FM_TRY_${fx.runId}` }),
        })
      ).status,
      403,
    );

    // FINANCE_EXECUTIVE: operational finance read/issue allowed, payouts.approve denied
    assert.equal(
      (
        await fetch(`${matrixBase}/rbac-check/payouts-read`, {
          headers: headersFor(financeExecutiveA.accessToken),
        })
      ).status,
      200,
    );
    assert.equal(
      (
        await fetch(`${matrixBase}/rbac-check/payouts-approve`, {
          headers: headersFor(financeExecutiveA.accessToken),
        })
      ).status,
      403,
    );

    // SALES_MANAGER: customers.create & partners.verify allowed, payouts.approve denied
    assert.equal(
      (
        await fetch(`${matrixBase}/rbac-check/customers-create`, {
          headers: headersFor(salesManagerA.accessToken),
        })
      ).status,
      200,
    );
    assert.equal(
      (
        await fetch(`${matrixBase}/rbac-check/partners-verify`, {
          headers: headersFor(salesManagerA.accessToken),
        })
      ).status,
      200,
    );
    assert.equal(
      (
        await fetch(`${matrixBase}/rbac-check/payouts-approve`, {
          headers: headersFor(salesManagerA.accessToken),
        })
      ).status,
      403,
    );

    // VIEWER: read-only allowed, create/approve denied
    assert.equal(
      (
        await fetch(`${matrixBase}/rbac-check/customers-read`, {
          headers: headersFor(viewerA.accessToken),
        })
      ).status,
      200,
    );
    assert.equal(
      (
        await fetch(`${matrixBase}/rbac-check/customers-create`, {
          headers: headersFor(viewerA.accessToken),
        })
      ).status,
      403,
    );
    assert.equal(
      (
        await fetch(`${matrixBase}/rbac-check/reports-export`, {
          headers: headersFor(viewerA.accessToken),
        })
      ).status,
      403,
    );

    // Unknown permission key -> denied (403)
    assert.equal(
      (
        await fetch(`${matrixBase}/rbac-check/unknown`, {
          headers: headersFor(ownerA.accessToken),
        })
      ).status,
      403,
    );

    // Simulated DB/Redis failure -> never grants access (500 fail-closed)
    assert.equal(
      (
        await fetch(`${matrixBase}/rbac-check/db-failure`, {
          headers: headersFor(ownerA.accessToken),
        })
      ).status,
      500,
    );
  });

  it("combines multiple roles and applies role/permission changes immediately", async () => {
    const { ownerA, viewerA } = fx.actors;

    // Assign both VIEWER and SALES_MANAGER to viewerA -> gains customers.create immediately
    const assignRes = await fetch(
      `${apiBase}/organizations/${fx.orgA.id}/members/${viewerA.membershipId}/roles`,
      {
        method: "PUT",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${ownerA.accessToken}`,
          [ORGANIZATION_ID_HEADER]: fx.orgA.id,
        },
        body: JSON.stringify({
          roleIds: [fx.rolesA.VIEWER.id, fx.rolesA.SALES_MANAGER.id],
        }),
      },
    );
    assert.equal(assignRes.status, 200);

    const allowedNow = await fetch(`${matrixBase}/rbac-check/customers-create`, {
      headers: {
        Authorization: `Bearer ${viewerA.accessToken}`,
        [ORGANIZATION_ID_HEADER]: fx.orgA.id,
      },
    });
    assert.equal(allowedNow.status, 200);

    // Revert viewerA back to VIEWER only -> immediately loses customers.create
    const revertRes = await fetch(
      `${apiBase}/organizations/${fx.orgA.id}/members/${viewerA.membershipId}/roles`,
      {
        method: "PUT",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${ownerA.accessToken}`,
          [ORGANIZATION_ID_HEADER]: fx.orgA.id,
        },
        body: JSON.stringify({ roleIds: [fx.rolesA.VIEWER.id] }),
      },
    );
    assert.equal(revertRes.status, 200);

    const deniedAgain = await fetch(`${matrixBase}/rbac-check/customers-create`, {
      headers: {
        Authorization: `Bearer ${viewerA.accessToken}`,
        [ORGANIZATION_ID_HEADER]: fx.orgA.id,
      },
    });
    assert.equal(deniedAgain.status, 403);

    // Verify custom role permission update takes effect immediately
    const perm = await prisma.permission.findUniqueOrThrow({
      where: { key: "reports.export" },
      select: { id: true },
    });
    const createCustomRole = await fetch(`${apiBase}/roles`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${ownerA.accessToken}`,
        [ORGANIZATION_ID_HEADER]: fx.orgA.id,
      },
      body: JSON.stringify({
        name: `EXPORTER_${fx.runId}`,
        permissionIds: [perm.id],
      }),
    });
    assert.equal(createCustomRole.status, 201);
    const customRoleId = (
      (await createCustomRole.json()) as { data: { role: { id: string } } }
    ).data.role.id;

    await fetch(
      `${apiBase}/organizations/${fx.orgA.id}/members/${viewerA.membershipId}/roles`,
      {
        method: "PUT",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${ownerA.accessToken}`,
          [ORGANIZATION_ID_HEADER]: fx.orgA.id,
        },
        body: JSON.stringify({ roleIds: [customRoleId] }),
      },
    );
    assert.equal(
      (
        await fetch(`${matrixBase}/rbac-check/reports-export`, {
          headers: {
            Authorization: `Bearer ${viewerA.accessToken}`,
            [ORGANIZATION_ID_HEADER]: fx.orgA.id,
          },
        })
      ).status,
      200,
    );

    // Remove reports.export from custom role -> denied immediately
    const readPerm = await prisma.permission.findUniqueOrThrow({
      where: { key: "reports.read" },
      select: { id: true },
    });
    const updatePerms = await fetch(`${apiBase}/roles/${customRoleId}/permissions`, {
      method: "PUT",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${ownerA.accessToken}`,
        [ORGANIZATION_ID_HEADER]: fx.orgA.id,
      },
      body: JSON.stringify({ permissionIds: [readPerm.id] }),
    });
    assert.equal(updatePerms.status, 200);
    assert.equal(
      (
        await fetch(`${matrixBase}/rbac-check/reports-export`, {
          headers: {
            Authorization: `Bearer ${viewerA.accessToken}`,
            [ORGANIZATION_ID_HEADER]: fx.orgA.id,
          },
        })
      ).status,
      403,
    );
  });
});
