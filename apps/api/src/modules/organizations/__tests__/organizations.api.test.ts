import { after, describe, it } from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import http from "node:http";
import type { AddressInfo } from "node:net";
import { app } from "../../../app.js";
import { prisma } from "../../../infrastructure/database/prisma.js";
import { ORGANIZATION_ID_HEADER } from "../../../middleware/organization-context.js";
import { signAccessToken } from "../../auth/token.service.js";

describe("Phase 4.5 — Organization & Membership Management APIs", () => {
  const createdOrgIds: string[] = [];
  const createdUserIds: string[] = [];

  after(async () => {
    if (createdOrgIds.length > 0) {
      await prisma.membershipRole.deleteMany({
        where: { organizationId: { in: createdOrgIds } },
      });
      await prisma.rolePermission.deleteMany({
        where: { role: { organizationId: { in: createdOrgIds } } },
      });
      await prisma.role.deleteMany({
        where: { organizationId: { in: createdOrgIds } },
      });
      await prisma.organizationMembership.deleteMany({
        where: { organizationId: { in: createdOrgIds } },
      });
      await prisma.organization.deleteMany({
        where: { id: { in: createdOrgIds } },
      });
    }
    if (createdUserIds.length > 0) {
      await prisma.user.deleteMany({
        where: { id: { in: createdUserIds } },
      });
    }
  });

  it("supports atomic org creation, role provisioning, scoping, member lifecycle, last-owner protection, and org switching", async () => {
    const suffix = randomUUID().slice(0, 8);
    const alice = await prisma.user.create({
      data: {
        firstName: "Alice",
        lastName: "Owner",
        email: `alice-org-${suffix}@finflow.test`,
        passwordHash: "$argon2id$v=19$m=19456,t=2,p=1$test$test",
      },
    });
    const bob = await prisma.user.create({
      data: {
        firstName: "Bob",
        lastName: "Viewer",
        email: `bob-org-${suffix}@finflow.test`,
        passwordHash: "$argon2id$v=19$m=19456,t=2,p=1$test$test",
      },
    });
    createdUserIds.push(alice.id, bob.id);

    const aliceToken = await signAccessToken(alice.id);
    const bobToken = await signAccessToken(bob.id);

    const server = http.createServer(app);
    await new Promise<void>((r) => server.listen(0, "127.0.0.1", r));
    const { port } = server.address() as AddressInfo;
    const baseUrl = `http://127.0.0.1:${port}/api/v1/organizations`;

    try {
      // 1–4. Alice creates Org A atomically -> 201, gets ACTIVE membership + 6 provisioned roles + OWNER role
      const createA = await fetch(baseUrl, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${aliceToken}`,
        },
        body: JSON.stringify({ name: `Acme FinFlow ${suffix}` }),
      });
      assert.equal(createA.status, 201);
      const bodyA = (await createA.json()) as {
        data: {
          organization: {
            id: string;
            name: string;
            slug: string;
            membership: { id: string; status: string; roles: Array<{ name: string }> };
          };
        };
      };
      const orgA = bodyA.data.organization;
      createdOrgIds.push(orgA.id);
      assert.equal(orgA.membership.status, "ACTIVE");
      assert.equal(orgA.membership.roles[0].name, "OWNER");

      const provisionedRoles = await prisma.role.findMany({
        where: { organizationId: orgA.id },
      });
      assert.equal(provisionedRoles.length, 6);

      // Bob creates Org B
      const createB = await fetch(baseUrl, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${bobToken}`,
        },
        body: JSON.stringify({ name: `Beta Corp ${suffix}` }),
      });
      assert.equal(createB.status, 201);
      const bodyB = (await createB.json()) as {
        data: { organization: { id: string } };
      };
      const orgBId = bodyB.data.organization.id;
      createdOrgIds.push(orgBId);

      // 5. Alice sees only Org A in GET /organizations
      const listAlice = await fetch(baseUrl, {
        headers: { Authorization: `Bearer ${aliceToken}` },
      });
      assert.equal(listAlice.status, 200);
      const listAliceBody = (await listAlice.json()) as {
        data: { organizations: Array<{ id: string }> };
      };
      assert.deepEqual(
        listAliceBody.data.organizations.map((o) => o.id),
        [orgA.id],
      );

      // 6. Alice cannot read Org B's details -> 403
      const crossDetail = await fetch(`${baseUrl}/${orgBId}`, {
        headers: {
          Authorization: `Bearer ${aliceToken}`,
          [ORGANIZATION_ID_HEADER]: orgBId,
        },
      });
      assert.equal(crossDetail.status, 403);

      // Add Bob as VIEWER in Org A
      const viewerRoleA = provisionedRoles.find((r) => r.name === "VIEWER");
      assert.ok(viewerRoleA);
      const bobMemInA = await prisma.organizationMembership.create({
        data: {
          userId: bob.id,
          organizationId: orgA.id,
          status: "ACTIVE",
          joinedAt: new Date(),
        },
      });
      await prisma.membershipRole.create({
        data: {
          membershipId: bobMemInA.id,
          roleId: viewerRoleA.id,
          organizationId: orgA.id,
        },
      });

      // 7. Unauthorized user (Bob VIEWER) cannot update Org A settings -> 403
      const bobPatchOrgA = await fetch(`${baseUrl}/${orgA.id}`, {
        method: "PATCH",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${bobToken}`,
          [ORGANIZATION_ID_HEADER]: orgA.id,
        },
        body: JSON.stringify({ name: "Hijacked Name" }),
      });
      assert.equal(bobPatchOrgA.status, 403);

      // Alice (OWNER) updates Org A -> 200
      const alicePatchOrgA = await fetch(`${baseUrl}/${orgA.id}`, {
        method: "PATCH",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${aliceToken}`,
          [ORGANIZATION_ID_HEADER]: orgA.id,
        },
        body: JSON.stringify({ name: `Acme Updated ${suffix}` }),
      });
      assert.equal(alicePatchOrgA.status, 200);

      // 8 & 14. Member listing is tenant-scoped and never exposes secrets
      const membersRes = await fetch(`${baseUrl}/${orgA.id}/members`, {
        headers: {
          Authorization: `Bearer ${aliceToken}`,
          [ORGANIZATION_ID_HEADER]: orgA.id,
        },
      });
      assert.equal(membersRes.status, 200);
      const membersText = await membersRes.text();
      assert.equal(membersText.includes("passwordHash"), false);
      const membersParsed = JSON.parse(membersText) as {
        data: { members: Array<{ organizationId: string }> };
      };
      assert.equal(membersParsed.data.members.length, 2);
      assert.ok(
        membersParsed.data.members.every((m) => m.organizationId === orgA.id),
      );

      // 9. Cross-organization membership update is rejected -> 403/404
      const crossMemberPatch = await fetch(
        `${baseUrl}/${orgBId}/members/${bobMemInA.id}`,
        {
          method: "PATCH",
          headers: {
            "Content-Type": "application/json",
            Authorization: `Bearer ${bobToken}`,
            [ORGANIZATION_ID_HEADER]: orgBId,
          },
          body: JSON.stringify({ status: "SUSPENDED" }),
        },
      );
      assert.equal(crossMemberPatch.status, 404);

      // 10. Unauthorized member (Bob VIEWER) cannot suspend Alice -> 403
      const unauthSuspend = await fetch(
        `${baseUrl}/${orgA.id}/members/${orgA.membership.id}`,
        {
          method: "PATCH",
          headers: {
            "Content-Type": "application/json",
            Authorization: `Bearer ${bobToken}`,
            [ORGANIZATION_ID_HEADER]: orgA.id,
          },
          body: JSON.stringify({ status: "SUSPENDED" }),
        },
      );
      assert.equal(unauthSuspend.status, 403);

      // 11. Last active OWNER (Alice) cannot be suspended or removed -> 409
      const suspendLastOwner = await fetch(
        `${baseUrl}/${orgA.id}/members/${orgA.membership.id}`,
        {
          method: "PATCH",
          headers: {
            "Content-Type": "application/json",
            Authorization: `Bearer ${aliceToken}`,
            [ORGANIZATION_ID_HEADER]: orgA.id,
          },
          body: JSON.stringify({ status: "SUSPENDED" }),
        },
      );
      assert.equal(suspendLastOwner.status, 409);

      const removeLastOwner = await fetch(
        `${baseUrl}/${orgA.id}/members/${orgA.membership.id}`,
        {
          method: "DELETE",
          headers: {
            Authorization: `Bearer ${aliceToken}`,
            [ORGANIZATION_ID_HEADER]: orgA.id,
          },
        },
      );
      assert.equal(removeLastOwner.status, 409);

      // 13. Bob can switch between Org A and Org B while both memberships are ACTIVE
      assert.equal(
        (
          await fetch(`${baseUrl}/${orgA.id}`, {
            headers: {
              Authorization: `Bearer ${bobToken}`,
              [ORGANIZATION_ID_HEADER]: orgA.id,
            },
          })
        ).status,
        200,
      );
      assert.equal(
        (
          await fetch(`${baseUrl}/${orgBId}`, {
            headers: {
              Authorization: `Bearer ${bobToken}`,
              [ORGANIZATION_ID_HEADER]: orgBId,
            },
          })
        ).status,
        200,
      );

      // 12. Alice removes Bob from Org A -> Bob's access to Org A stops immediately, Org B stays intact
      const removeBob = await fetch(
        `${baseUrl}/${orgA.id}/members/${bobMemInA.id}`,
        {
          method: "DELETE",
          headers: {
            Authorization: `Bearer ${aliceToken}`,
            [ORGANIZATION_ID_HEADER]: orgA.id,
          },
        },
      );
      assert.equal(removeBob.status, 200);

      assert.equal(
        (
          await fetch(`${baseUrl}/${orgA.id}`, {
            headers: {
              Authorization: `Bearer ${bobToken}`,
              [ORGANIZATION_ID_HEADER]: orgA.id,
            },
          })
        ).status,
        403,
      );
      assert.equal(
        (
          await fetch(`${baseUrl}/${orgBId}`, {
            headers: {
              Authorization: `Bearer ${bobToken}`,
              [ORGANIZATION_ID_HEADER]: orgBId,
            },
          })
        ).status,
        200,
      );
    } finally {
      await new Promise<void>((r, rej) => server.close((e) => (e ? rej(e) : r())));
    }
  });
});
