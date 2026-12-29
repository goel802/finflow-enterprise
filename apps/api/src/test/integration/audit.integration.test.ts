import "../test-env.js";
import { after, before, describe, it } from "node:test";
import assert from "node:assert/strict";
import { createHash, randomUUID } from "node:crypto";
import { app } from "../../app.js";
import { env } from "../../config/env.js";
import { prisma } from "../../infrastructure/database/prisma.js";
import { ORGANIZATION_ID_HEADER } from "../../middleware/organization-context.js";
import {
  defaultSecurityAuditLogger,
  type SecurityAuditRecord,
} from "../../modules/auth/security-audit.service.js";
import {
  createMultiTenantFixtures,
  startTestServer,
  type MultiTenantFixture,
} from "../fixtures/multi-tenant.fixture.js";

function parseCookies(setCookies: string[]): Record<string, string> {
  const jar: Record<string, string> = {};
  for (const header of setCookies) {
    const [pair] = header.split(";");
    const eqIdx = pair.indexOf("=");
    if (eqIdx > 0) {
      jar[pair.slice(0, eqIdx).trim()] = pair.slice(eqIdx + 1).trim();
    }
  }
  return jar;
}

describe("Phase 4.7 — Security Audit Logging Integration Tests", () => {
  let fx: MultiTenantFixture;
  let apiBase: string;
  let closeServer: () => Promise<void>;
  const capturedEvents: Array<Omit<SecurityAuditRecord, "timestamp">> = [];
  const originalRecord = defaultSecurityAuditLogger.record.bind(
    defaultSecurityAuditLogger,
  );
  const extraOrgIds: string[] = [];
  const extraUserIds: string[] = [];

  before(async () => {
    fx = await createMultiTenantFixtures();
    const srv = await startTestServer(app);
    apiBase = srv.apiBase;
    closeServer = srv.close;

    defaultSecurityAuditLogger.record = (event) => {
      capturedEvents.push(event);
      originalRecord(event);
    };
  });

  after(async () => {
    defaultSecurityAuditLogger.record = originalRecord;
    await closeServer();
    if (extraOrgIds.length > 0) {
      await prisma.membershipRole.deleteMany({
        where: { organizationId: { in: extraOrgIds } },
      });
      await prisma.rolePermission.deleteMany({
        where: { role: { organizationId: { in: extraOrgIds } } },
      });
      await prisma.role.deleteMany({
        where: { organizationId: { in: extraOrgIds } },
      });
      await prisma.organizationMembership.deleteMany({
        where: { organizationId: { in: extraOrgIds } },
      });
      await prisma.organization.deleteMany({
        where: { id: { in: extraOrgIds } },
      });
    }
    await fx.cleanup();
    if (extraUserIds.length > 0) {
      await prisma.user.deleteMany({ where: { id: { in: extraUserIds } } });
    }
  });

  it("records audit events for auth, org creation, member suspension, invitations, role/permission changes, and permission denials without secrets", async () => {
    const { ownerA, viewerA, financeExecutiveA } = fx.actors;

    // 1. Login success & failure
    const loginOk = await fetch(`${apiBase}/auth/login`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ email: ownerA.email, password: ownerA.password }),
    });
    assert.equal(loginOk.status, 200);
    const cookies = parseCookies(loginOk.headers.getSetCookie());

    await fetch(`${apiBase}/auth/login`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ email: ownerA.email, password: "WrongPassword1!" }),
    });

    // 2. Logout
    await fetch(`${apiBase}/auth/logout`, {
      method: "POST",
      headers: {
        Origin: env.CLIENT_URL,
        Cookie: Object.entries(cookies)
          .map(([k, v]) => `${k}=${v}`)
          .join("; "),
        "X-CSRF-Token": cookies[env.CSRF_COOKIE_NAME] ?? "",
      },
    });

    // 3. Organization creation
    const createOrgRes = await fetch(`${apiBase}/organizations`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${ownerA.accessToken}`,
      },
      body: JSON.stringify({ name: `Audit Org ${fx.runId}` }),
    });
    assert.equal(createOrgRes.status, 201);
    const createdOrgId = (
      (await createOrgRes.json()) as { data: { organization: { id: string } } }
    ).data.organization.id;
    extraOrgIds.push(createdOrgId);

    // 4. Member suspension
    const suspendRes = await fetch(
      `${apiBase}/organizations/${fx.orgA.id}/members/${financeExecutiveA.membershipId}`,
      {
        method: "PATCH",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${ownerA.accessToken}`,
          [ORGANIZATION_ID_HEADER]: fx.orgA.id,
        },
        body: JSON.stringify({ status: "SUSPENDED" }),
      },
    );
    assert.equal(suspendRes.status, 200);

    // 5. Invitation creation & acceptance + revocation
    const invCreateRes = await fetch(
      `${apiBase}/organizations/${fx.orgA.id}/invitations`,
      {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${ownerA.accessToken}`,
          [ORGANIZATION_ID_HEADER]: fx.orgA.id,
        },
        body: JSON.stringify({
          email: `audit-inv-${fx.runId}@finflow.test`,
          roleIds: [fx.rolesA.VIEWER.id],
        }),
      },
    );
    assert.equal(invCreateRes.status, 201);
    const invId = (
      (await invCreateRes.json()) as { data: { invitation: { id: string } } }
    ).data.invitation.id;
    const rawTok = `audit-tok-${randomUUID()}`;
    await prisma.invitation.update({
      where: { id: invId },
      data: {
        invitationTokenHash: createHash("sha256").update(rawTok).digest("hex"),
      },
    });
    const acceptRes = await fetch(`${apiBase}/invitations/accept`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        token: rawTok,
        firstName: "Audit",
        lastName: "Invitee",
        password: "StrongPassword123!",
      }),
    });
    assert.equal(acceptRes.status, 200);
    const acceptedUserId = (
      (await acceptRes.json()) as { data: { userId: string } }
    ).data.userId;
    extraUserIds.push(acceptedUserId);

    const invRevokeCreateRes = await fetch(
      `${apiBase}/organizations/${fx.orgA.id}/invitations`,
      {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${ownerA.accessToken}`,
          [ORGANIZATION_ID_HEADER]: fx.orgA.id,
        },
        body: JSON.stringify({
          email: `audit-rev-${fx.runId}@finflow.test`,
          roleIds: [fx.rolesA.VIEWER.id],
        }),
      },
    );
    const invRevokeId = (
      (await invRevokeCreateRes.json()) as {
        data: { invitation: { id: string } };
      }
    ).data.invitation.id;
    await fetch(
      `${apiBase}/organizations/${fx.orgA.id}/invitations/${invRevokeId}`,
      {
        method: "DELETE",
        headers: {
          Authorization: `Bearer ${ownerA.accessToken}`,
          [ORGANIZATION_ID_HEADER]: fx.orgA.id,
        },
      },
    );

    // 6. Role assignment & permission change
    await fetch(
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

    const customRoleRes = await fetch(`${apiBase}/roles`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${ownerA.accessToken}`,
        [ORGANIZATION_ID_HEADER]: fx.orgA.id,
      },
      body: JSON.stringify({ name: `AUDIT_ROLE_${fx.runId}` }),
    });
    const customRoleId = (
      (await customRoleRes.json()) as { data: { role: { id: string } } }
    ).data.role.id;
    const perm = await prisma.permission.findUniqueOrThrow({
      where: { key: "customers.read" },
      select: { id: true },
    });
    await fetch(`${apiBase}/roles/${customRoleId}/permissions`, {
      method: "PUT",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${ownerA.accessToken}`,
        [ORGANIZATION_ID_HEADER]: fx.orgA.id,
      },
      body: JSON.stringify({ permissionIds: [perm.id] }),
    });

    // 7. Authorization denial (VIEWER tries to create role -> 403 -> PERMISSION_DENIED)
    await fetch(`${apiBase}/roles`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${viewerA.accessToken}`,
        [ORGANIZATION_ID_HEADER]: fx.orgA.id,
      },
      body: JSON.stringify({ name: `DENIED_${fx.runId}` }),
    });

    const recordedTypes = new Set(capturedEvents.map((e) => e.eventType));
    for (const expected of [
      "LOGIN_SUCCESS",
      "LOGIN_FAILURE",
      "LOGOUT",
      "ORGANIZATION_CREATED",
      "MEMBER_SUSPENDED",
      "INVITATION_CREATED",
      "INVITATION_ACCEPTED",
      "INVITATION_REVOKED",
      "MEMBER_ROLE_ASSIGNED",
      "ROLE_PERMISSIONS_UPDATED",
      "PERMISSION_DENIED",
    ] as const) {
      assert.equal(
        recordedTypes.has(expected),
        true,
        `Expected audit event "${expected}" to be recorded`,
      );
    }

    // Ensure no secrets appear in captured audit metadata
    const serializedAudit = JSON.stringify(capturedEvents);
    assert.equal(serializedAudit.includes(ownerA.password), false);
    assert.equal(serializedAudit.includes(rawTok), false);
    assert.equal(serializedAudit.includes(env.JWT_ACCESS_SECRET), false);
  });
});
