import { after, describe, it } from "node:test";
import assert from "node:assert/strict";
import { createHash, randomUUID } from "node:crypto";
import http from "node:http";
import type { AddressInfo } from "node:net";
import { app } from "../../../app.js";
import { prisma } from "../../../infrastructure/database/prisma.js";
import { ORGANIZATION_ID_HEADER } from "../../../middleware/organization-context.js";
import { signAccessToken } from "../../auth/token.service.js";

function sha256Hex(raw: string): string {
  return createHash("sha256").update(raw).digest("hex");
}

describe("Phase 4.6 — User Invitations & Membership Role Assignment APIs", () => {
  const createdOrgIds: string[] = [];
  const createdUserIds: string[] = [];

  after(async () => {
    if (createdOrgIds.length > 0) {
      await prisma.invitationRole.deleteMany({
        where: { organizationId: { in: createdOrgIds } },
      });
      await prisma.invitation.deleteMany({
        where: { organizationId: { in: createdOrgIds } },
      });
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

  it("covers invitation creation, listing, resend, revoke, acceptance (new & existing users), and membership role assignment", async () => {
    const suffix = randomUUID().slice(0, 8);
    const ownerA = await prisma.user.create({
      data: {
        firstName: "Alice",
        lastName: "Owner",
        email: `alice-inv-${suffix}@finflow.test`,
        passwordHash: "$argon2id$v=19$m=19456,t=2,p=1$test$test",
      },
    });
    const ownerB = await prisma.user.create({
      data: {
        firstName: "Bob",
        lastName: "OtherOrg",
        email: `bob-inv-${suffix}@finflow.test`,
        passwordHash: "$argon2id$v=19$m=19456,t=2,p=1$test$test",
      },
    });
    const existingMember = await prisma.user.create({
      data: {
        firstName: "Carol",
        lastName: "Existing",
        email: `carol-inv-${suffix}@finflow.test`,
        passwordHash: "$argon2id$v=19$m=19456,t=2,p=1$test$test",
      },
    });
    createdUserIds.push(ownerA.id, ownerB.id, existingMember.id);

    const ownerAToken = await signAccessToken(ownerA.id);
    const ownerBToken = await signAccessToken(ownerB.id);
    const carolToken = await signAccessToken(existingMember.id);

    const server = http.createServer(app);
    await new Promise<void>((r) => server.listen(0, "127.0.0.1", r));
    const { port } = server.address() as AddressInfo;
    const apiBase = `http://127.0.0.1:${port}/api/v1`;

    try {
      // Create Org A (Alice is OWNER) and Org B (Bob is OWNER)
      const createOrgARes = await fetch(`${apiBase}/organizations`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${ownerAToken}`,
        },
        body: JSON.stringify({ name: `Inv Org A ${suffix}` }),
      });
      assert.equal(createOrgARes.status, 201);
      const orgAData = (await createOrgARes.json()) as {
        data: { organization: { id: string; membership: { id: string } } };
      };
      const orgAId = orgAData.data.organization.id;
      const aliceMembershipId = orgAData.data.organization.membership.id;
      createdOrgIds.push(orgAId);

      const createOrgBRes = await fetch(`${apiBase}/organizations`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${ownerBToken}`,
        },
        body: JSON.stringify({ name: `Inv Org B ${suffix}` }),
      });
      assert.equal(createOrgBRes.status, 201);
      const orgBData = (await createOrgBRes.json()) as {
        data: { organization: { id: string } };
      };
      const orgBId = orgBData.data.organization.id;
      createdOrgIds.push(orgBId);

      // Fetch roles for Org A and Org B
      const orgARoles = await prisma.role.findMany({
        where: { organizationId: orgAId },
      });
      const orgBRoles = await prisma.role.findMany({
        where: { organizationId: orgBId },
      });
      const ownerRoleA = orgARoles.find((r) => r.name === "OWNER")!;
      const adminRoleA = orgARoles.find((r) => r.name === "ADMIN")!;
      const viewerRoleA = orgARoles.find((r) => r.name === "VIEWER")!;
      const financeRoleA = orgARoles.find((r) => r.name === "FINANCE_MANAGER")!;
      const viewerRoleB = orgBRoles.find((r) => r.name === "VIEWER")!;

      // 1. Create invitation for a new user (VIEWER role)
      const newInviteeEmail = `NewUser-${suffix}@FinFlow.Test`;
      const createInvRes = await fetch(
        `${apiBase}/organizations/${orgAId}/invitations`,
        {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            Authorization: `Bearer ${ownerAToken}`,
            [ORGANIZATION_ID_HEADER]: orgAId,
          },
          body: JSON.stringify({
            email: newInviteeEmail,
            roleIds: [viewerRoleA.id],
            message: "Welcome to Org A",
          }),
        },
      );
      assert.equal(createInvRes.status, 201);
      const createInvBody = (await createInvRes.json()) as {
        success: boolean;
        data: {
          invitation: {
            id: string;
            email: string;
            status: string;
            roles: Array<{ id: string; name: string }>;
          };
          emailDelivered: boolean;
        };
      };
      assert.equal(createInvBody.success, true);
      assert.equal(
        createInvBody.data.invitation.email,
        newInviteeEmail.toLowerCase(),
      );
      assert.equal(createInvBody.data.invitation.status, "pending");
      assert.equal(createInvBody.data.invitation.roles[0]?.name, "VIEWER");
      // Ensure raw token / tokenHash never leaks in response
      const rawJsonCreate = JSON.stringify(createInvBody);
      assert.equal(rawJsonCreate.includes("invitationTokenHash"), false);

      const inv1Id = createInvBody.data.invitation.id;

      // 2. Reject duplicate pending invitation for same normalized email
      const dupInvRes = await fetch(
        `${apiBase}/organizations/${orgAId}/invitations`,
        {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            Authorization: `Bearer ${ownerAToken}`,
            [ORGANIZATION_ID_HEADER]: orgAId,
          },
          body: JSON.stringify({
            email: `  ${newInviteeEmail.toUpperCase()}  `,
            roleIds: [viewerRoleA.id],
          }),
        },
      );
      assert.equal(dupInvRes.status, 409);

      // 3. Reject invitation with role from another organization (Org B)
      const crossOrgRoleInvRes = await fetch(
        `${apiBase}/organizations/${orgAId}/invitations`,
        {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            Authorization: `Bearer ${ownerAToken}`,
            [ORGANIZATION_ID_HEADER]: orgAId,
          },
          body: JSON.stringify({
            email: `cross-${suffix}@finflow.test`,
            roleIds: [viewerRoleB.id],
          }),
        },
      );
      assert.equal(crossOrgRoleInvRes.status, 400);

      // 4. Reject invitation assigning OWNER role
      const ownerRoleInvRes = await fetch(
        `${apiBase}/organizations/${orgAId}/invitations`,
        {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            Authorization: `Bearer ${ownerAToken}`,
            [ORGANIZATION_ID_HEADER]: orgAId,
          },
          body: JSON.stringify({
            email: `owner-invite-${suffix}@finflow.test`,
            roleIds: [ownerRoleA.id],
          }),
        },
      );
      assert.equal(ownerRoleInvRes.status, 403);

      // 5. Reject invitation for email with active membership in Org A
      const existingOwnerInvRes = await fetch(
        `${apiBase}/organizations/${orgAId}/invitations`,
        {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            Authorization: `Bearer ${ownerAToken}`,
            [ORGANIZATION_ID_HEADER]: orgAId,
          },
          body: JSON.stringify({
            email: ownerA.email,
            roleIds: [viewerRoleA.id],
          }),
        },
      );
      assert.equal(existingOwnerInvRes.status, 409);

      // 6. List invitations (pagination, search, status filter, no hash leak)
      const listInvRes = await fetch(
        `${apiBase}/organizations/${orgAId}/invitations?status=pending&search=${encodeURIComponent(suffix)}`,
        {
          headers: {
            Authorization: `Bearer ${ownerAToken}`,
            [ORGANIZATION_ID_HEADER]: orgAId,
          },
        },
      );
      assert.equal(listInvRes.status, 200);
      const listInvBody = (await listInvRes.json()) as {
        data: {
          invitations: Array<{ id: string; status: string }>;
          pagination: { total: number };
        };
      };
      assert.equal(listInvBody.data.pagination.total, 1);
      assert.equal(listInvBody.data.invitations[0]?.id, inv1Id);
      assert.equal(
        JSON.stringify(listInvBody).includes("invitationTokenHash"),
        false,
      );

      // 7. Resend invitation rotates tokenHash
      const beforeResend = await prisma.invitation.findUniqueOrThrow({
        where: { id: inv1Id },
        select: { invitationTokenHash: true },
      });
      const resendRes = await fetch(
        `${apiBase}/organizations/${orgAId}/invitations/${inv1Id}/resend`,
        {
          method: "POST",
          headers: {
            Authorization: `Bearer ${ownerAToken}`,
            [ORGANIZATION_ID_HEADER]: orgAId,
          },
        },
      );
      assert.equal(resendRes.status, 200);
      const afterResend = await prisma.invitation.findUniqueOrThrow({
        where: { id: inv1Id },
        select: { invitationTokenHash: true },
      });
      assert.notEqual(
        beforeResend.invitationTokenHash,
        afterResend.invitationTokenHash,
      );

      // 8. Accept invitation for NEW user (set known token hash in DB for test verification)
      const rawToken1 = `inv-token-1-${randomUUID()}`;
      await prisma.invitation.update({
        where: { id: inv1Id },
        data: { invitationTokenHash: sha256Hex(rawToken1) },
      });

      // Missing password/name for new user -> 400
      const badNewAcceptRes = await fetch(`${apiBase}/invitations/accept`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ token: rawToken1 }),
      });
      assert.equal(badNewAcceptRes.status, 400);

      // Valid new user acceptance -> 200
      const acceptNewRes = await fetch(`${apiBase}/invitations/accept`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          token: rawToken1,
          firstName: "Dave",
          lastName: "Newcomer",
          password: "StrongPassword123!",
        }),
      });
      assert.equal(acceptNewRes.status, 200);
      const acceptNewBody = (await acceptNewRes.json()) as {
        data: {
          userId: string;
          organizationId: string;
          membershipId: string;
          roles: Array<{ name: string }>;
        };
      };
      createdUserIds.push(acceptNewBody.data.userId);
      assert.equal(acceptNewBody.data.organizationId, orgAId);
      assert.equal(acceptNewBody.data.roles[0]?.name, "VIEWER");
      assert.equal(JSON.stringify(acceptNewBody).includes("passwordHash"), false);

      const daveToken = await signAccessToken(acceptNewBody.data.userId);
      const daveMembershipId = acceptNewBody.data.membershipId;

      // 9. Reusing already-accepted invitation -> 401
      const reuseRes = await fetch(`${apiBase}/invitations/accept`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ token: rawToken1 }),
      });
      assert.equal(reuseRes.status, 401);

      // 10. Dave (VIEWER) cannot create or list invitations -> 403
      const viewerListRes = await fetch(
        `${apiBase}/organizations/${orgAId}/invitations`,
        {
          headers: {
            Authorization: `Bearer ${daveToken}`,
            [ORGANIZATION_ID_HEADER]: orgAId,
          },
        },
      );
      assert.equal(viewerListRes.status, 403);

      const viewerInviteRes = await fetch(
        `${apiBase}/organizations/${orgAId}/invitations`,
        {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            Authorization: `Bearer ${daveToken}`,
            [ORGANIZATION_ID_HEADER]: orgAId,
          },
          body: JSON.stringify({
            email: `unauth-${suffix}@finflow.test`,
            roleIds: [viewerRoleA.id],
          }),
        },
      );
      assert.equal(viewerInviteRes.status, 403);

      // 11. Revoke invitation & reject acceptance
      const inv2Res = await fetch(
        `${apiBase}/organizations/${orgAId}/invitations`,
        {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            Authorization: `Bearer ${ownerAToken}`,
            [ORGANIZATION_ID_HEADER]: orgAId,
          },
          body: JSON.stringify({
            email: `revoked-${suffix}@finflow.test`,
            roleIds: [viewerRoleA.id],
          }),
        },
      );
      assert.equal(inv2Res.status, 201);
      const inv2Id = (
        (await inv2Res.json()) as { data: { invitation: { id: string } } }
      ).data.invitation.id;
      const rawToken2 = `inv-token-2-${randomUUID()}`;
      await prisma.invitation.update({
        where: { id: inv2Id },
        data: { invitationTokenHash: sha256Hex(rawToken2) },
      });

      const revokeRes = await fetch(
        `${apiBase}/organizations/${orgAId}/invitations/${inv2Id}`,
        {
          method: "DELETE",
          headers: {
            Authorization: `Bearer ${ownerAToken}`,
            [ORGANIZATION_ID_HEADER]: orgAId,
          },
        },
      );
      assert.equal(revokeRes.status, 200);

      const acceptRevokedRes = await fetch(`${apiBase}/invitations/accept`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ token: rawToken2 }),
      });
      assert.equal(acceptRevokedRes.status, 401);

      // 12. Expired invitation token -> 401
      const inv3Res = await fetch(
        `${apiBase}/organizations/${orgAId}/invitations`,
        {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            Authorization: `Bearer ${ownerAToken}`,
            [ORGANIZATION_ID_HEADER]: orgAId,
          },
          body: JSON.stringify({
            email: `expired-${suffix}@finflow.test`,
            roleIds: [viewerRoleA.id],
          }),
        },
      );
      assert.equal(inv3Res.status, 201);
      const inv3Id = (
        (await inv3Res.json()) as { data: { invitation: { id: string } } }
      ).data.invitation.id;
      const rawToken3 = `inv-token-3-${randomUUID()}`;
      await prisma.invitation.update({
        where: { id: inv3Id },
        data: {
          invitationTokenHash: sha256Hex(rawToken3),
          expiresAt: new Date(Date.now() - 60_000),
        },
      });
      const acceptExpiredRes = await fetch(`${apiBase}/invitations/accept`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ token: rawToken3 }),
      });
      assert.equal(acceptExpiredRes.status, 401);

      // 13. Existing user acceptance (Carol accepts with matching Bearer token; wrong user fails)
      const inv4Res = await fetch(
        `${apiBase}/organizations/${orgAId}/invitations`,
        {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            Authorization: `Bearer ${ownerAToken}`,
            [ORGANIZATION_ID_HEADER]: orgAId,
          },
          body: JSON.stringify({
            email: existingMember.email,
            roleIds: [adminRoleA.id],
          }),
        },
      );
      assert.equal(inv4Res.status, 201);
      const inv4Id = (
        (await inv4Res.json()) as { data: { invitation: { id: string } } }
      ).data.invitation.id;
      const rawToken4 = `inv-token-4-${randomUUID()}`;
      await prisma.invitation.update({
        where: { id: inv4Id },
        data: { invitationTokenHash: sha256Hex(rawToken4) },
      });

      // Wrong authenticated user (Dave) -> 401
      const wrongUserAccept = await fetch(`${apiBase}/invitations/accept`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${daveToken}`,
        },
        body: JSON.stringify({ token: rawToken4 }),
      });
      assert.equal(wrongUserAccept.status, 401);

      // Correct authenticated user (Carol) -> 200
      const carolAccept = await fetch(`${apiBase}/invitations/accept`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${carolToken}`,
        },
        body: JSON.stringify({ token: rawToken4 }),
      });
      assert.equal(carolAccept.status, 200);
      const carolAcceptBody = (await carolAccept.json()) as {
        data: { membershipId: string; roles: Array<{ name: string }> };
      };
      const carolMembershipId = carolAcceptBody.data.membershipId;
      assert.equal(carolAcceptBody.data.roles[0]?.name, "ADMIN");

      // 14. Membership role assignment
      // GET roles for Dave
      const getRolesRes = await fetch(
        `${apiBase}/organizations/${orgAId}/members/${daveMembershipId}/roles`,
        {
          headers: {
            Authorization: `Bearer ${ownerAToken}`,
            [ORGANIZATION_ID_HEADER]: orgAId,
          },
        },
      );
      assert.equal(getRolesRes.status, 200);

      // Dave (VIEWER) lacks roles.assign -> 403
      const daveAssignRes = await fetch(
        `${apiBase}/organizations/${orgAId}/members/${daveMembershipId}/roles`,
        {
          method: "PUT",
          headers: {
            "Content-Type": "application/json",
            Authorization: `Bearer ${daveToken}`,
            [ORGANIZATION_ID_HEADER]: orgAId,
          },
          body: JSON.stringify({ roleIds: [financeRoleA.id] }),
        },
      );
      assert.equal(daveAssignRes.status, 403);

      // Carol (ADMIN, has roles.assign) cannot assign OWNER role -> 403
      const carolEscalateRes = await fetch(
        `${apiBase}/organizations/${orgAId}/members/${daveMembershipId}/roles`,
        {
          method: "PUT",
          headers: {
            "Content-Type": "application/json",
            Authorization: `Bearer ${carolToken}`,
            [ORGANIZATION_ID_HEADER]: orgAId,
          },
          body: JSON.stringify({ roleIds: [ownerRoleA.id] }),
        },
      );
      assert.equal(carolEscalateRes.status, 403);

      // Owner Alice assigns FINANCE_MANAGER to Dave -> 200
      const assignFinanceRes = await fetch(
        `${apiBase}/organizations/${orgAId}/members/${daveMembershipId}/roles`,
        {
          method: "PUT",
          headers: {
            "Content-Type": "application/json",
            Authorization: `Bearer ${ownerAToken}`,
            [ORGANIZATION_ID_HEADER]: orgAId,
          },
          body: JSON.stringify({ roleIds: [financeRoleA.id] }),
        },
      );
      assert.equal(assignFinanceRes.status, 200);
      const assignFinanceBody = (await assignFinanceRes.json()) as {
        data: { roles: Array<{ name: string }> };
      };
      assert.equal(assignFinanceBody.data.roles[0]?.name, "FINANCE_MANAGER");

      // Owner Alice cannot assign role from Org B -> 400
      const crossOrgAssignRes = await fetch(
        `${apiBase}/organizations/${orgAId}/members/${daveMembershipId}/roles`,
        {
          method: "PUT",
          headers: {
            "Content-Type": "application/json",
            Authorization: `Bearer ${ownerAToken}`,
            [ORGANIZATION_ID_HEADER]: orgAId,
          },
          body: JSON.stringify({ roleIds: [viewerRoleB.id] }),
        },
      );
      assert.equal(crossOrgAssignRes.status, 400);

      // Owner Alice cannot remove her own OWNER role when she is the last active OWNER -> 409
      const removeLastOwnerRes = await fetch(
        `${apiBase}/organizations/${orgAId}/members/${aliceMembershipId}/roles`,
        {
          method: "PUT",
          headers: {
            "Content-Type": "application/json",
            Authorization: `Bearer ${ownerAToken}`,
            [ORGANIZATION_ID_HEADER]: orgAId,
          },
          body: JSON.stringify({ roleIds: [adminRoleA.id] }),
        },
      );
      assert.equal(removeLastOwnerRes.status, 409);

      // Unknown invitation token -> 401
      const unknownTokenRes = await fetch(`${apiBase}/invitations/accept`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ token: "non-existent-token-123456" }),
      });
      assert.equal(unknownTokenRes.status, 401);

      // Ensure Carol's membership ID was valid
      assert.ok(carolMembershipId.length > 0);
    } finally {
      await new Promise<void>((r) => server.close(() => r()));
    }
  });
});
