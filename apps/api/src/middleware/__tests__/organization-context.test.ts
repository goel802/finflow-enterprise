import { after, describe, it } from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import http from "node:http";
import type { AddressInfo } from "node:net";
import express from "express";
import { prisma } from "../../infrastructure/database/prisma.js";
import {
  createTenantScope,
  requireOrganizationContext,
} from "../../infrastructure/database/tenant-scope.js";
import { signAccessToken } from "../../modules/auth/token.service.js";
import { createAuthenticateMiddleware } from "../authenticate.js";
import { errorHandler } from "../error-handler.js";
import {
  ORGANIZATION_ID_HEADER,
  resolveOrganizationContext,
} from "../organization-context.js";

function buildTenantTestApp() {
  const app = express();
  app.use(express.json());

  const auth = createAuthenticateMiddleware();

  app.get(
    "/api/v1/tenant/context",
    auth,
    resolveOrganizationContext,
    (req, res) => {
      const ctx = requireOrganizationContext(req);
      res.status(200).json({ success: true, data: { context: ctx } });
    },
  );

  app.get(
    "/api/v1/tenant/roles/:id",
    auth,
    resolveOrganizationContext,
    async (req, res, next) => {
      try {
        const ctx = requireOrganizationContext(req);
        const scope = createTenantScope(ctx);
        const roleId = String(req.params.id);

        const role = await prisma.role.findFirst({
          where: scope.where({ id: roleId }),
        });

        if (!role) {
          res.status(404).json({ success: false, message: "Resource not found" });
          return;
        }

        scope.assertOwned(role.organizationId);
        res.status(200).json({ success: true, data: { role } });
      } catch (err) {
        next(err);
      }
    },
  );

  app.post(
    "/api/v1/tenant/roles",
    auth,
    resolveOrganizationContext,
    async (req, res, next) => {
      try {
        const ctx = requireOrganizationContext(req);
        const scope = createTenantScope(ctx);
        const body = req.body as {
          name: string;
          description: string;
          organizationId?: string;
        };

        const data = scope.createData({
          name: body.name,
          description: body.description,
          organizationId: body.organizationId,
        });

        const created = await prisma.role.create({ data });
        res.status(201).json({ success: true, data: { role: created } });
      } catch (err) {
        next(err);
      }
    },
  );

  app.use(errorHandler);
  return app;
}

describe("Phase 4.2 — Organization Context & Tenant Isolation", () => {
  const createdOrgIds: string[] = [];
  const createdUserIds: string[] = [];

  after(async () => {
    if (createdOrgIds.length > 0) {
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

  it("enforces organization context, switching, cross-tenant isolation, body override protection, and immediate revocation", async () => {
    const suffix = randomUUID().slice(0, 8);
    const orgA = await prisma.organization.create({
      data: { name: `Tenant A ${suffix}`, slug: `tenant-a-${suffix}` },
    });
    const orgB = await prisma.organization.create({
      data: { name: `Tenant B ${suffix}`, slug: `tenant-b-${suffix}` },
    });
    const orgSuspended = await prisma.organization.create({
      data: {
        name: `Tenant Susp ${suffix}`,
        slug: `tenant-susp-${suffix}`,
        status: "SUSPENDED",
      },
    });
    createdOrgIds.push(orgA.id, orgB.id, orgSuspended.id);

    const userA = await prisma.user.create({
      data: {
        firstName: "User",
        lastName: "Alpha",
        email: `alpha-${suffix}@finflow.test`,
        passwordHash: "$argon2id$v=19$m=19456,t=2,p=1$test$test",
      },
    });
    const userB = await prisma.user.create({
      data: {
        firstName: "User",
        lastName: "Beta",
        email: `beta-${suffix}@finflow.test`,
        passwordHash: "$argon2id$v=19$m=19456,t=2,p=1$test$test",
      },
    });
    createdUserIds.push(userA.id, userB.id);

    // userA belongs to orgA (ACTIVE), orgB (ACTIVE), and orgSuspended (ACTIVE)
    const membershipAInA = await prisma.organizationMembership.create({
      data: { userId: userA.id, organizationId: orgA.id, status: "ACTIVE" },
    });
    await prisma.organizationMembership.create({
      data: { userId: userA.id, organizationId: orgB.id, status: "ACTIVE" },
    });
    await prisma.organizationMembership.create({
      data: {
        userId: userA.id,
        organizationId: orgSuspended.id,
        status: "ACTIVE",
      },
    });

    // userB belongs ONLY to orgB (ACTIVE) and has an INACTIVE membership in orgA
    await prisma.organizationMembership.create({
      data: { userId: userB.id, organizationId: orgB.id, status: "ACTIVE" },
    });
    await prisma.organizationMembership.create({
      data: { userId: userB.id, organizationId: orgA.id, status: "SUSPENDED" },
    });

    // Create a private role in Org B
    const orgBRole = await prisma.role.create({
      data: {
        organizationId: orgB.id,
        name: `PRIVATE_B_${suffix}`,
        description: "Org B private resource",
      },
    });

    const tokenA = await signAccessToken(userA.id);
    const tokenB = await signAccessToken(userB.id);

    const app = buildTenantTestApp();
    const server = http.createServer(app);
    await new Promise<void>((r) => server.listen(0, "127.0.0.1", r));
    const { port } = server.address() as AddressInfo;
    const baseUrl = `http://127.0.0.1:${port}/api/v1/tenant`;

    try {
      // 1. Missing X-Organization-Id header -> 400
      const missingHdr = await fetch(`${baseUrl}/context`, {
        headers: { Authorization: `Bearer ${tokenA}` },
      });
      assert.equal(missingHdr.status, 400);

      // 2. Invalid X-Organization-Id format -> 400
      const invalidHdr = await fetch(`${baseUrl}/context`, {
        headers: {
          Authorization: `Bearer ${tokenA}`,
          [ORGANIZATION_ID_HEADER]: "bad org id!",
        },
      });
      assert.equal(invalidHdr.status, 400);

      // 3. Non-existent organization -> 403
      const unknownOrg = await fetch(`${baseUrl}/context`, {
        headers: {
          Authorization: `Bearer ${tokenA}`,
          [ORGANIZATION_ID_HEADER]: "org_does_not_exist",
        },
      });
      assert.equal(unknownOrg.status, 403);

      // 4. Authenticated member accesses own org A -> 200
      const ownOrg = await fetch(`${baseUrl}/context`, {
        headers: {
          Authorization: `Bearer ${tokenA}`,
          [ORGANIZATION_ID_HEADER]: orgA.id,
        },
      });
      assert.equal(ownOrg.status, 200);
      const ownBody = (await ownOrg.json()) as {
        data: { context: { organizationId: string; membershipId: string } };
      };
      assert.equal(ownBody.data.context.organizationId, orgA.id);
      assert.equal(ownBody.data.context.membershipId, membershipAInA.id);

      // 5. Organization switching works for userA into orgB -> 200
      const switchValid = await fetch(`${baseUrl}/context`, {
        headers: {
          Authorization: `Bearer ${tokenA}`,
          [ORGANIZATION_ID_HEADER]: orgB.id,
        },
      });
      assert.equal(switchValid.status, 200);

      // 6. Inactive/suspended membership for userB in orgA -> 403
      const inactiveMembership = await fetch(`${baseUrl}/context`, {
        headers: {
          Authorization: `Bearer ${tokenB}`,
          [ORGANIZATION_ID_HEADER]: orgA.id,
        },
      });
      assert.equal(inactiveMembership.status, 403);

      // 7. Suspended organization for userA -> 403
      const suspendedOrgRes = await fetch(`${baseUrl}/context`, {
        headers: {
          Authorization: `Bearer ${tokenA}`,
          [ORGANIZATION_ID_HEADER]: orgSuspended.id,
        },
      });
      assert.equal(suspendedOrgRes.status, 403);

      // 8. Cross-organization resource access by URL ID (userA in orgA requesting orgB's role) -> 404
      const crossRead = await fetch(`${baseUrl}/roles/${orgBRole.id}`, {
        headers: {
          Authorization: `Bearer ${tokenA}`,
          [ORGANIZATION_ID_HEADER]: orgA.id,
        },
      });
      assert.equal(crossRead.status, 404);

      // 9. Body-supplied organizationId cannot override trusted context
      const createRes = await fetch(`${baseUrl}/roles`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${tokenA}`,
          [ORGANIZATION_ID_HEADER]: orgA.id,
        },
        body: JSON.stringify({
          name: `SCOPED_ROLE_${suffix}`,
          description: "Should be forced into orgA",
          organizationId: orgB.id,
        }),
      });
      assert.equal(createRes.status, 201);
      const createdBody = (await createRes.json()) as {
        data: { role: { organizationId: string } };
      };
      assert.equal(createdBody.data.role.organizationId, orgA.id);

      // 10. Revoking membership stops access immediately even with the same valid JWT
      await prisma.organizationMembership.update({
        where: { id: membershipAInA.id },
        data: { status: "REMOVED" },
      });
      const afterRevoke = await fetch(`${baseUrl}/context`, {
        headers: {
          Authorization: `Bearer ${tokenA}`,
          [ORGANIZATION_ID_HEADER]: orgA.id,
        },
      });
      assert.equal(afterRevoke.status, 403);
    } finally {
      await new Promise<void>((r, rej) => server.close((e) => (e ? rej(e) : r())));
    }
  });
});
