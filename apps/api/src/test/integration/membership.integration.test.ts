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

describe("Phase 4.7 — Owner Protection & Membership Security Integration Tests", () => {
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

  it("protects the last active OWNER from removal, suspension, role stripping, and permission stripping", async () => {
    const { ownerA } = fx.actors;
    const headers = {
      "Content-Type": "application/json",
      Authorization: `Bearer ${ownerA.accessToken}`,
      [ORGANIZATION_ID_HEADER]: fx.orgA.id,
    };

    // 1. Last active OWNER cannot be removed
    const removeOwner = await fetch(
      `${apiBase}/organizations/${fx.orgA.id}/members/${ownerA.membershipId}`,
      { method: "DELETE", headers },
    );
    assert.equal(removeOwner.status, 409);

    // 2. Last active OWNER cannot be suspended
    const suspendOwner = await fetch(
      `${apiBase}/organizations/${fx.orgA.id}/members/${ownerA.membershipId}`,
      {
        method: "PATCH",
        headers,
        body: JSON.stringify({ status: "SUSPENDED" }),
      },
    );
    assert.equal(suspendOwner.status, 409);

    // 3. Last active OWNER cannot lose OWNER role
    const stripOwnerRole = await fetch(
      `${apiBase}/organizations/${fx.orgA.id}/members/${ownerA.membershipId}/roles`,
      {
        method: "PUT",
        headers,
        body: JSON.stringify({ roleIds: [fx.rolesA.ADMIN.id] }),
      },
    );
    assert.equal(stripOwnerRole.status, 409);

    // 4. Last active OWNER role cannot lose essential ownership permissions
    const viewPerm = await prisma.permission.findUniqueOrThrow({
      where: { key: "customers.read" },
      select: { id: true },
    });
    const stripOwnerPerms = await fetch(
      `${apiBase}/roles/${fx.rolesA.OWNER.id}/permissions`,
      {
        method: "PUT",
        headers,
        body: JSON.stringify({ permissionIds: [viewPerm.id] }),
      },
    );
    assert.equal(stripOwnerPerms.status, 409);
  });

  it("prevents privilege escalation, self-assignment, cross-org role assignment, and system role deletion/rename", async () => {
    const { ownerA, adminA, viewerA } = fx.actors;

    // 1. ADMIN cannot assign OWNER role
    const adminAssignOwner = await fetch(
      `${apiBase}/organizations/${fx.orgA.id}/members/${viewerA.membershipId}/roles`,
      {
        method: "PUT",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${adminA.accessToken}`,
          [ORGANIZATION_ID_HEADER]: fx.orgA.id,
        },
        body: JSON.stringify({ roleIds: [fx.rolesA.OWNER.id] }),
      },
    );
    assert.equal(adminAssignOwner.status, 403);

    // 2. VIEWER cannot assign themselves unauthorized roles
    const selfAssign = await fetch(
      `${apiBase}/organizations/${fx.orgA.id}/members/${viewerA.membershipId}/roles`,
      {
        method: "PUT",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${viewerA.accessToken}`,
          [ORGANIZATION_ID_HEADER]: fx.orgA.id,
        },
        body: JSON.stringify({ roleIds: [fx.rolesA.ADMIN.id] }),
      },
    );
    assert.equal(selfAssign.status, 403);

    // 3. Cross-organization role assignment fails
    const crossOrgAssign = await fetch(
      `${apiBase}/organizations/${fx.orgA.id}/members/${viewerA.membershipId}/roles`,
      {
        method: "PUT",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${ownerA.accessToken}`,
          [ORGANIZATION_ID_HEADER]: fx.orgA.id,
        },
        body: JSON.stringify({ roleIds: [fx.rolesB.VIEWER.id] }),
      },
    );
    assert.equal(crossOrgAssign.status, 400);

    // 4. System-managed roles cannot be deleted or renamed
    const deleteSystemRole = await fetch(
      `${apiBase}/roles/${fx.rolesA.ADMIN.id}`,
      {
        method: "DELETE",
        headers: {
          Authorization: `Bearer ${ownerA.accessToken}`,
          [ORGANIZATION_ID_HEADER]: fx.orgA.id,
        },
      },
    );
    assert.equal(deleteSystemRole.status, 409);

    const renameSystemRole = await fetch(
      `${apiBase}/roles/${fx.rolesA.ADMIN.id}`,
      {
        method: "PATCH",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${ownerA.accessToken}`,
          [ORGANIZATION_ID_HEADER]: fx.orgA.id,
        },
        body: JSON.stringify({ name: `RENAMED_${fx.runId}` }),
      },
    );
    assert.equal(renameSystemRole.status, 409);
  });
});
