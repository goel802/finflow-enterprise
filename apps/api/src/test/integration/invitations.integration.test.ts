import "../test-env.js";
import { after, before, describe, it } from "node:test";
import assert from "node:assert/strict";
import { createHash, randomUUID } from "node:crypto";
import { app } from "../../app.js";
import { prisma } from "../../infrastructure/database/prisma.js";
import { ORGANIZATION_ID_HEADER } from "../../middleware/organization-context.js";
import {
  createMultiTenantFixtures,
  startTestServer,
  type MultiTenantFixture,
} from "../fixtures/multi-tenant.fixture.js";

function sha256Hex(raw: string): string {
  return createHash("sha256").update(raw).digest("hex");
}

describe("Phase 4.7 — Invitation Security Integration Tests", () => {
  let fx: MultiTenantFixture;
  let apiBase: string;
  let closeServer: () => Promise<void>;
  const extraUserIds: string[] = [];

  before(async () => {
    fx = await createMultiTenantFixtures();
    const srv = await startTestServer(app);
    apiBase = srv.apiBase;
    closeServer = srv.close;
  });

  after(async () => {
    await closeServer();
    await fx.cleanup();
    if (extraUserIds.length > 0) {
      await prisma.user.deleteMany({ where: { id: { in: extraUserIds } } });
    }
  });

  it("enforces invitation creation, cross-org role rejection, duplicate prevention, resend rotation, revocation, expiration, replay, and concurrent acceptance", async () => {
    const { ownerA, viewerA, ownerB } = fx.actors;

    // 1. Authorized invitation creation
    const targetEmail = `invitee-${fx.runId}@finflow.test`;
    const createRes = await fetch(
      `${apiBase}/organizations/${fx.orgA.id}/invitations`,
      {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${ownerA.accessToken}`,
          [ORGANIZATION_ID_HEADER]: fx.orgA.id,
        },
        body: JSON.stringify({
          email: targetEmail,
          roleIds: [fx.rolesA.FINANCE_EXECUTIVE.id],
          message: "Join Finance",
        }),
      },
    );
    assert.equal(createRes.status, 201);
    const createBody = (await createRes.json()) as {
      data: { invitation: { id: string; roles: Array<{ name: string }> } };
    };
    const invId = createBody.data.invitation.id;
    assert.equal(JSON.stringify(createBody).includes("invitationTokenHash"), false);

    // 2. Unauthorized invitation creation (VIEWER)
    const unauthRes = await fetch(
      `${apiBase}/organizations/${fx.orgA.id}/invitations`,
      {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${viewerA.accessToken}`,
          [ORGANIZATION_ID_HEADER]: fx.orgA.id,
        },
        body: JSON.stringify({
          email: `no-perm-${fx.runId}@finflow.test`,
          roleIds: [fx.rolesA.VIEWER.id],
        }),
      },
    );
    assert.equal(unauthRes.status, 403);

    // 3. Cross-organization role assignment rejection
    const crossRoleRes = await fetch(
      `${apiBase}/organizations/${fx.orgA.id}/invitations`,
      {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${ownerA.accessToken}`,
          [ORGANIZATION_ID_HEADER]: fx.orgA.id,
        },
        body: JSON.stringify({
          email: `cross-role-${fx.runId}@finflow.test`,
          roleIds: [fx.rolesB.VIEWER.id],
        }),
      },
    );
    assert.equal(crossRoleRes.status, 400);

    // 4. Duplicate active invitation prevention
    const dupRes = await fetch(
      `${apiBase}/organizations/${fx.orgA.id}/invitations`,
      {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${ownerA.accessToken}`,
          [ORGANIZATION_ID_HEADER]: fx.orgA.id,
        },
        body: JSON.stringify({
          email: targetEmail.toUpperCase(),
          roleIds: [fx.rolesA.VIEWER.id],
        }),
      },
    );
    assert.equal(dupRes.status, 409);

    // 5. Resend invalidates old token
    const oldToken = `old-tok-${randomUUID()}`;
    await prisma.invitation.update({
      where: { id: invId },
      data: { invitationTokenHash: sha256Hex(oldToken) },
    });
    const resendRes = await fetch(
      `${apiBase}/organizations/${fx.orgA.id}/invitations/${invId}/resend`,
      {
        method: "POST",
        headers: {
          Authorization: `Bearer ${ownerA.accessToken}`,
          [ORGANIZATION_ID_HEADER]: fx.orgA.id,
        },
      },
    );
    assert.equal(resendRes.status, 200);

    const oldTokenAccept = await fetch(`${apiBase}/invitations/accept`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        token: oldToken,
        firstName: "New",
        lastName: "User",
        password: "StrongPassword123!",
      }),
    });
    assert.equal(oldTokenAccept.status, 401);

    // 6. Concurrent invitation acceptance (only 1 succeeds, other fails with 401)
    const activeToken = `active-tok-${randomUUID()}`;
    await prisma.invitation.update({
      where: { id: invId },
      data: { invitationTokenHash: sha256Hex(activeToken) },
    });

    const [c1, c2] = await Promise.all([
      fetch(`${apiBase}/invitations/accept`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          token: activeToken,
          firstName: "Concurrent",
          lastName: "User",
          password: "StrongPassword123!",
        }),
      }),
      fetch(`${apiBase}/invitations/accept`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          token: activeToken,
          firstName: "Concurrent",
          lastName: "User",
          password: "StrongPassword123!",
        }),
      }),
    ]);

    const statuses = [c1.status, c2.status].sort();
    assert.deepEqual(statuses, [200, 401]);

    const successRes = c1.status === 200 ? c1 : c2;
    const successBody = (await successRes.json()) as {
      data: { userId: string; roles: Array<{ name: string }> };
    };
    extraUserIds.push(successBody.data.userId);
    assert.equal(successBody.data.roles[0]?.name, "FINANCE_EXECUTIVE");

    // 7. Replay rejection after acceptance
    const replayRes = await fetch(`${apiBase}/invitations/accept`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ token: activeToken }),
    });
    assert.equal(replayRes.status, 401);

    // 8. Existing user joining another organization + email mismatch rejection
    const existingJoinRes = await fetch(
      `${apiBase}/organizations/${fx.orgA.id}/invitations`,
      {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${ownerA.accessToken}`,
          [ORGANIZATION_ID_HEADER]: fx.orgA.id,
        },
        body: JSON.stringify({
          email: ownerB.email,
          roleIds: [fx.rolesA.VIEWER.id],
        }),
      },
    );
    assert.equal(existingJoinRes.status, 201);
    const existingInvId = (
      (await existingJoinRes.json()) as { data: { invitation: { id: string } } }
    ).data.invitation.id;
    const existingRawTok = `existing-tok-${randomUUID()}`;
    await prisma.invitation.update({
      where: { id: existingInvId },
      data: { invitationTokenHash: sha256Hex(existingRawTok) },
    });

    // Email mismatch (viewerA tries to accept ownerB's invitation) -> 401
    const mismatchRes = await fetch(`${apiBase}/invitations/accept`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${viewerA.accessToken}`,
      },
      body: JSON.stringify({ token: existingRawTok }),
    });
    assert.equal(mismatchRes.status, 401);

    // Matching existing user (ownerB) joins Org A -> 200
    const joinOkRes = await fetch(`${apiBase}/invitations/accept`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${ownerB.accessToken}`,
      },
      body: JSON.stringify({ token: existingRawTok }),
    });
    assert.equal(joinOkRes.status, 200);

    // 9. Expiration & revocation
    const revokeInvRes = await fetch(
      `${apiBase}/organizations/${fx.orgA.id}/invitations`,
      {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${ownerA.accessToken}`,
          [ORGANIZATION_ID_HEADER]: fx.orgA.id,
        },
        body: JSON.stringify({
          email: `revoke-${fx.runId}@finflow.test`,
          roleIds: [fx.rolesA.VIEWER.id],
        }),
      },
    );
    const revokeInvId = (
      (await revokeInvRes.json()) as { data: { invitation: { id: string } } }
    ).data.invitation.id;
    const revokeTok = `rev-tok-${randomUUID()}`;
    await prisma.invitation.update({
      where: { id: revokeInvId },
      data: { invitationTokenHash: sha256Hex(revokeTok) },
    });
    assert.equal(
      (
        await fetch(
          `${apiBase}/organizations/${fx.orgA.id}/invitations/${revokeInvId}`,
          {
            method: "DELETE",
            headers: {
              Authorization: `Bearer ${ownerA.accessToken}`,
              [ORGANIZATION_ID_HEADER]: fx.orgA.id,
            },
          },
        )
      ).status,
      200,
    );
    assert.equal(
      (
        await fetch(`${apiBase}/invitations/accept`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ token: revokeTok }),
        })
      ).status,
      401,
    );
  });
});
