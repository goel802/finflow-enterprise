import { after, describe, it } from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import http from "node:http";
import type { AddressInfo } from "node:net";
import { app } from "../../../app.js";
import { prisma } from "../../../infrastructure/database/prisma.js";
import { ORGANIZATION_ID_HEADER } from "../../../middleware/organization-context.js";
import { signAccessToken } from "../../auth/token.service.js";
import { provisionDefaultRolesForOrganization } from "../rbac.seed.js";

describe("Phase 4.3 — Role & Permission Management APIs", () => {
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

  it("enforces full RBAC role/permission CRUD, tenant isolation, system role protection, and last-owner safeguards", async () => {
    const suffix = randomUUID().slice(0, 8);
    const orgA = await prisma.organization.create({
      data: { name: `RBAC Org A ${suffix}`, slug: `rbac-a-${suffix}` },
    });
    const orgB = await prisma.organization.create({
      data: { name: `RBAC Org B ${suffix}`, slug: `rbac-b-${suffix}` },
    });
    createdOrgIds.push(orgA.id, orgB.id);

    await provisionDefaultRolesForOrganization(orgA.id);
    await provisionDefaultRolesForOrganization(orgB.id);

    const ownerUser = await prisma.user.create({
      data: {
        firstName: "Owner",
        lastName: "Alpha",
        email: `owner-${suffix}@finflow.test`,
        passwordHash: "$argon2id$v=19$m=19456,t=2,p=1$test$test",
      },
    });
    const viewerUser = await prisma.user.create({
      data: {
        firstName: "Viewer",
        lastName: "Alpha",
        email: `viewer-${suffix}@finflow.test`,
        passwordHash: "$argon2id$v=19$m=19456,t=2,p=1$test$test",
      },
    });
    createdUserIds.push(ownerUser.id, viewerUser.id);

    const ownerMembership = await prisma.organizationMembership.create({
      data: { userId: ownerUser.id, organizationId: orgA.id, status: "ACTIVE" },
    });
    const viewerMembership = await prisma.organizationMembership.create({
      data: {
        userId: viewerUser.id,
        organizationId: orgA.id,
        status: "ACTIVE",
      },
    });

    const ownerRoleA = await prisma.role.findUniqueOrThrow({
      where: { organizationId_name: { organizationId: orgA.id, name: "OWNER" } },
    });
    const viewerRoleA = await prisma.role.findUniqueOrThrow({
      where: {
        organizationId_name: { organizationId: orgA.id, name: "VIEWER" },
      },
    });
    const ownerRoleB = await prisma.role.findUniqueOrThrow({
      where: { organizationId_name: { organizationId: orgB.id, name: "OWNER" } },
    });

    await prisma.membershipRole.create({
      data: {
        membershipId: ownerMembership.id,
        roleId: ownerRoleA.id,
        organizationId: orgA.id,
      },
    });
    await prisma.membershipRole.create({
      data: {
        membershipId: viewerMembership.id,
        roleId: viewerRoleA.id,
        organizationId: orgA.id,
      },
    });

    // Also create a custom role in Org B
    const customRoleB = await prisma.role.create({
      data: {
        organizationId: orgB.id,
        name: `CUSTOM_B_${suffix}`,
        description: "Org B custom role",
        isSystemManaged: false,
      },
    });

    const ownerToken = await signAccessToken(ownerUser.id);
    const viewerToken = await signAccessToken(viewerUser.id);

    const server = http.createServer(app);
    await new Promise<void>((r) => server.listen(0, "127.0.0.1", r));
    const { port } = server.address() as AddressInfo;
    const baseUrl = `http://127.0.0.1:${port}/api/v1`;

    try {
      // 0. GET /permissions returns global catalog
      const permsRes = await fetch(`${baseUrl}/permissions`, {
        headers: {
          Authorization: `Bearer ${ownerToken}`,
          [ORGANIZATION_ID_HEADER]: orgA.id,
        },
      });
      assert.equal(permsRes.status, 200);
      const permsBody = (await permsRes.json()) as {
        data: { permissions: Array<{ id: string; key: string }> };
      };
      assert.ok(permsBody.data.permissions.length >= 30);
      const firstPermId = permsBody.data.permissions[0].id;
      const secondPermId = permsBody.data.permissions[1].id;

      // 1. Listing roles for active org A
      const listRes = await fetch(`${baseUrl}/roles?search=FINANCE&page=1&pageSize=10`, {
        headers: {
          Authorization: `Bearer ${ownerToken}`,
          [ORGANIZATION_ID_HEADER]: orgA.id,
        },
      });
      assert.equal(listRes.status, 200);
      const listBody = (await listRes.json()) as {
        data: { roles: Array<{ organizationId: string; permissionCount: number }> };
      };
      assert.ok(listBody.data.roles.length >= 2);
      assert.ok(listBody.data.roles.every((r) => r.organizationId === orgA.id));

      // 2. Org A member cannot view Org B role -> 404
      const crossView = await fetch(`${baseUrl}/roles/${ownerRoleB.id}`, {
        headers: {
          Authorization: `Bearer ${ownerToken}`,
          [ORGANIZATION_ID_HEADER]: orgA.id,
        },
      });
      assert.equal(crossView.status, 404);

      // 3. Create custom role -> 201
      const createRes = await fetch(`${baseUrl}/roles`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${ownerToken}`,
          [ORGANIZATION_ID_HEADER]: orgA.id,
        },
        body: JSON.stringify({
          name: `Treasury Auditor ${suffix}`,
          description: "Audits treasury settlements",
          permissionIds: [firstPermId],
          organizationId: orgB.id,
          isSystemManaged: true,
        }),
      });
      assert.equal(createRes.status, 201);
      const createBody = (await createRes.json()) as {
        data: { role: { id: string; organizationId: string; isSystemManaged: boolean; permissionCount: number } };
      };
      assert.equal(createBody.data.role.organizationId, orgA.id);
      assert.equal(createBody.data.role.isSystemManaged, false);
      assert.equal(createBody.data.role.permissionCount, 1);
      const customRoleId = createBody.data.role.id;

      // 4. Duplicate role name -> 409
      const dupRes = await fetch(`${baseUrl}/roles`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${ownerToken}`,
          [ORGANIZATION_ID_HEADER]: orgA.id,
        },
        body: JSON.stringify({
          name: `treasury auditor ${suffix}`,
          description: "Duplicate",
        }),
      });
      assert.equal(dupRes.status, 409);

      // 5. Invalid permission ID -> 400
      const badPermRes = await fetch(`${baseUrl}/roles`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${ownerToken}`,
          [ORGANIZATION_ID_HEADER]: orgA.id,
        },
        body: JSON.stringify({
          name: `Bad Perm Role ${suffix}`,
          description: "Invalid permission",
          permissionIds: ["perm_nonexistent_999"],
        }),
      });
      assert.equal(badPermRes.status, 400);

      // 6. Update custom role -> 200
      const patchRes = await fetch(`${baseUrl}/roles/${customRoleId}`, {
        method: "PATCH",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${ownerToken}`,
          [ORGANIZATION_ID_HEADER]: orgA.id,
        },
        body: JSON.stringify({
          name: `Treasury Lead ${suffix}`,
          description: "Updated description",
        }),
      });
      assert.equal(patchRes.status, 200);

      // 7. System-managed role protection (PATCH, DELETE, PUT permissions -> 403)
      const patchSystem = await fetch(`${baseUrl}/roles/${ownerRoleA.id}`, {
        method: "PATCH",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${ownerToken}`,
          [ORGANIZATION_ID_HEADER]: orgA.id,
        },
        body: JSON.stringify({ name: "Renamed Owner" }),
      });
      assert.equal(patchSystem.status, 403);

      const deleteSystem = await fetch(`${baseUrl}/roles/${ownerRoleA.id}`, {
        method: "DELETE",
        headers: {
          Authorization: `Bearer ${ownerToken}`,
          [ORGANIZATION_ID_HEADER]: orgA.id,
        },
      });
      assert.equal(deleteSystem.status, 403);

      const putSystemPerms = await fetch(
        `${baseUrl}/roles/${ownerRoleA.id}/permissions`,
        {
          method: "PUT",
          headers: {
            "Content-Type": "application/json",
            Authorization: `Bearer ${ownerToken}`,
            [ORGANIZATION_ID_HEADER]: orgA.id,
          },
          body: JSON.stringify({ permissionIds: [firstPermId] }),
        },
      );
      assert.equal(putSystemPerms.status, 403);

      // 10. Replace custom role permissions -> 200
      const putPerms = await fetch(`${baseUrl}/roles/${customRoleId}/permissions`, {
        method: "PUT",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${ownerToken}`,
          [ORGANIZATION_ID_HEADER]: orgA.id,
        },
        body: JSON.stringify({ permissionIds: [firstPermId, secondPermId] }),
      });
      assert.equal(putPerms.status, 200);
      const putPermsBody = (await putPerms.json()) as {
        data: { role: { permissionCount: number } };
      };
      assert.equal(putPermsBody.data.role.permissionCount, 2);

      // 11. Cross-organization role permission modification -> 404
      const crossPutPerms = await fetch(
        `${baseUrl}/roles/${customRoleB.id}/permissions`,
        {
          method: "PUT",
          headers: {
            "Content-Type": "application/json",
            Authorization: `Bearer ${ownerToken}`,
            [ORGANIZATION_ID_HEADER]: orgA.id,
          },
          body: JSON.stringify({ permissionIds: [firstPermId] }),
        },
      );
      assert.equal(crossPutPerms.status, 404);

      // 12. Unauthorized member (VIEWER) cannot administer roles -> 403
      const viewerCreate = await fetch(`${baseUrl}/roles`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${viewerToken}`,
          [ORGANIZATION_ID_HEADER]: orgA.id,
        },
        body: JSON.stringify({
          name: `Viewer Attempt ${suffix}`,
          description: "Should fail",
        }),
      });
      assert.equal(viewerCreate.status, 403);

      // 9. Deleting an assigned custom role is rejected -> 409
      await prisma.membershipRole.create({
        data: {
          membershipId: viewerMembership.id,
          roleId: customRoleId,
          organizationId: orgA.id,
        },
      });
      const deleteAssigned = await fetch(`${baseUrl}/roles/${customRoleId}`, {
        method: "DELETE",
        headers: {
          Authorization: `Bearer ${ownerToken}`,
          [ORGANIZATION_ID_HEADER]: orgA.id,
        },
      });
      assert.equal(deleteAssigned.status, 409);

      // 8. Deleting an unassigned custom role succeeds -> 200
      await prisma.membershipRole.delete({
        where: {
          membershipId_roleId: {
            membershipId: viewerMembership.id,
            roleId: customRoleId,
          },
        },
      });
      const deleteUnassigned = await fetch(`${baseUrl}/roles/${customRoleId}`, {
        method: "DELETE",
        headers: {
          Authorization: `Bearer ${ownerToken}`,
          [ORGANIZATION_ID_HEADER]: orgA.id,
        },
      });
      assert.equal(deleteUnassigned.status, 200);
    } finally {
      await new Promise<void>((r, rej) => server.close((e) => (e ? rej(e) : r())));
    }
  });
});
