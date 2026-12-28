import { after, describe, it } from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import http from "node:http";
import type { AddressInfo } from "node:net";
import express from "express";
import { prisma } from "../../infrastructure/database/prisma.js";
import { signAccessToken } from "../../modules/auth/token.service.js";
import type {
  SecurityAuditLogger,
  SecurityAuditRecord,
} from "../../modules/auth/security-audit.service.js";
import { provisionDefaultRolesForOrganization } from "../../modules/rbac/rbac.seed.js";
import { createAuthenticateMiddleware } from "../authenticate.js";
import {
  requireAllPermissions,
  requireAnyPermission,
  requirePermission,
} from "../authorize.js";
import { errorHandler } from "../error-handler.js";
import {
  ORGANIZATION_ID_HEADER,
  resolveOrganizationContext,
} from "../organization-context.js";

describe("Phase 4.4 — Authorization Middleware", () => {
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

  it("enforces permissions, multi-role combination, any/all policies, cross-org isolation, immediate updates, unknown keys, and fail-closed errors", async () => {
    const suffix = randomUUID().slice(0, 8);
    const orgA = await prisma.organization.create({
      data: { name: `AuthZ Org A ${suffix}`, slug: `authz-a-${suffix}` },
    });
    const orgB = await prisma.organization.create({
      data: { name: `AuthZ Org B ${suffix}`, slug: `authz-b-${suffix}` },
    });
    const orgSusp = await prisma.organization.create({
      data: {
        name: `AuthZ Org Susp ${suffix}`,
        slug: `authz-susp-${suffix}`,
        status: "SUSPENDED",
      },
    });
    createdOrgIds.push(orgA.id, orgB.id, orgSusp.id);

    await provisionDefaultRolesForOrganization(orgA.id);
    await provisionDefaultRolesForOrganization(orgB.id);

    const user = await prisma.user.create({
      data: {
        firstName: "AuthZ",
        lastName: "Tester",
        email: `authz-${suffix}@finflow.test`,
        passwordHash: "$argon2id$v=19$m=19456,t=2,p=1$test$test",
      },
    });
    createdUserIds.push(user.id);

    // User is OWNER in Org A, VIEWER in Org B, and OWNER in orgSusp
    const memA = await prisma.organizationMembership.create({
      data: { userId: user.id, organizationId: orgA.id, status: "ACTIVE" },
    });
    const memB = await prisma.organizationMembership.create({
      data: { userId: user.id, organizationId: orgB.id, status: "ACTIVE" },
    });
    await prisma.organizationMembership.create({
      data: { userId: user.id, organizationId: orgSusp.id, status: "ACTIVE" },
    });

    const ownerRoleA = await prisma.role.findUniqueOrThrow({
      where: { organizationId_name: { organizationId: orgA.id, name: "OWNER" } },
    });
    const viewerRoleB = await prisma.role.findUniqueOrThrow({
      where: {
        organizationId_name: { organizationId: orgB.id, name: "VIEWER" },
      },
    });

    await prisma.membershipRole.create({
      data: {
        membershipId: memA.id,
        roleId: ownerRoleA.id,
        organizationId: orgA.id,
      },
    });
    await prisma.membershipRole.create({
      data: {
        membershipId: memB.id,
        roleId: viewerRoleB.id,
        organizationId: orgB.id,
      },
    });

    // Custom role in Org B with ONLY payouts.approve to test multi-role combination
    const payoutsApprovePerm = await prisma.permission.findUniqueOrThrow({
      where: { key: "payouts.approve" },
    });
    const customApproverB = await prisma.role.create({
      data: {
        organizationId: orgB.id,
        name: `PAYOUT_APPROVER_${suffix}`,
        description: "Approves payouts only",
        isSystemManaged: false,
      },
    });
    await prisma.rolePermission.create({
      data: {
        roleId: customApproverB.id,
        permissionId: payoutsApprovePerm.id,
      },
    });

    const auditEvents: Array<Omit<SecurityAuditRecord, "timestamp">> = [];
    const auditLogger: SecurityAuditLogger = {
      record(ev) {
        auditEvents.push(ev);
      },
    };

    const app = express();
    const auth = createAuthenticateMiddleware();

    // Missing org context test route
    app.get(
      "/no-org-ctx",
      auth,
      requirePermission("customers.read", { auditLogger }),
      (_req, res) => res.json({ ok: true }),
    );

    // Single permission
    app.get(
      "/customers",
      auth,
      resolveOrganizationContext,
      requirePermission("customers.read", { auditLogger }),
      (_req, res) => res.json({ ok: true }),
    );
    app.post(
      "/payouts/approve",
      auth,
      resolveOrganizationContext,
      requirePermission("payouts.approve", { auditLogger }),
      (_req, res) => res.json({ ok: true }),
    );

    // Any & All policies
    app.get(
      "/any-customer-op",
      auth,
      resolveOrganizationContext,
      requireAnyPermission(["customers.read", "customers.update"], {
        auditLogger,
      }),
      (_req, res) => res.json({ ok: true }),
    );
    app.get(
      "/all-reports-op",
      auth,
      resolveOrganizationContext,
      requireAllPermissions(["reports.read", "reports.export"], {
        auditLogger,
      }),
      (_req, res) => res.json({ ok: true }),
    );

    // Unknown permission key
    app.get(
      "/unknown-perm",
      auth,
      resolveOrganizationContext,
      requirePermission("nonexistent.permission", { auditLogger }),
      (_req, res) => res.json({ ok: true }),
    );

    // Failing resolver (DB outage simulation)
    app.get(
      "/db-error",
      auth,
      resolveOrganizationContext,
      requirePermission("customers.read", {
        auditLogger,
        resolvePermissions: async () => {
          throw new Error("Simulated DB connection drop");
        },
      }),
      (_req, res) => res.json({ ok: true }),
    );

    app.use(errorHandler);

    const server = http.createServer(app);
    await new Promise<void>((r) => server.listen(0, "127.0.0.1", r));
    const { port } = server.address() as AddressInfo;
    const baseUrl = `http://127.0.0.1:${port}`;
    const token = await signAccessToken(user.id);

    try {
      // 3. Unauthenticated request -> 401
      assert.equal((await fetch(`${baseUrl}/customers`)).status, 401);

      // 4. Missing organization context -> 403
      assert.equal(
        (
          await fetch(`${baseUrl}/no-org-ctx`, {
            headers: { Authorization: `Bearer ${token}` },
          })
        ).status,
        403,
      );

      // 1. Valid permission in Org A (OWNER) -> 200
      assert.equal(
        (
          await fetch(`${baseUrl}/customers`, {
            headers: {
              Authorization: `Bearer ${token}`,
              [ORGANIZATION_ID_HEADER]: orgA.id,
            },
          })
        ).status,
        200,
      );

      // 7. OWNER in Org A cannot use Org A permissions in Org B (where user is VIEWER) -> 403
      assert.equal(
        (
          await fetch(`${baseUrl}/payouts/approve`, {
            method: "POST",
            headers: {
              Authorization: `Bearer ${token}`,
              [ORGANIZATION_ID_HEADER]: orgB.id,
            },
          })
        ).status,
        403,
      );
      assert.ok(
        auditEvents.some(
          (e) =>
            e.eventType === "PERMISSION_DENIED" &&
            e.organizationId === orgB.id &&
            e.action === "payouts.approve",
        ),
      );

      // 10. requireAnyPermission succeeds for VIEWER in Org B (has customers.read) -> 200
      assert.equal(
        (
          await fetch(`${baseUrl}/any-customer-op`, {
            headers: {
              Authorization: `Bearer ${token}`,
              [ORGANIZATION_ID_HEADER]: orgB.id,
            },
          })
        ).status,
        200,
      );

      // 9. requireAllPermissions fails for VIEWER in Org B (has reports.read, lacks reports.export) -> 403
      assert.equal(
        (
          await fetch(`${baseUrl}/all-reports-op`, {
            headers: {
              Authorization: `Bearer ${token}`,
              [ORGANIZATION_ID_HEADER]: orgB.id,
            },
          })
        ).status,
        403,
      );
      // Succeeds in Org A (OWNER has both) -> 200
      assert.equal(
        (
          await fetch(`${baseUrl}/all-reports-op`, {
            headers: {
              Authorization: `Bearer ${token}`,
              [ORGANIZATION_ID_HEADER]: orgA.id,
            },
          })
        ).status,
        200,
      );

      // 8 & 11. Assigning custom role in Org B combines permissions & takes effect immediately -> 200
      await prisma.membershipRole.create({
        data: {
          membershipId: memB.id,
          roleId: customApproverB.id,
          organizationId: orgB.id,
        },
      });
      assert.equal(
        (
          await fetch(`${baseUrl}/payouts/approve`, {
            method: "POST",
            headers: {
              Authorization: `Bearer ${token}`,
              [ORGANIZATION_ID_HEADER]: orgB.id,
            },
          })
        ).status,
        200,
      );
      // Removing permission from custom role takes effect immediately -> 403
      await prisma.rolePermission.delete({
        where: {
          roleId_permissionId: {
            roleId: customApproverB.id,
            permissionId: payoutsApprovePerm.id,
          },
        },
      });
      assert.equal(
        (
          await fetch(`${baseUrl}/payouts/approve`, {
            method: "POST",
            headers: {
              Authorization: `Bearer ${token}`,
              [ORGANIZATION_ID_HEADER]: orgB.id,
            },
          })
        ).status,
        403,
      );

      // 13. Unknown permission key -> 403
      assert.equal(
        (
          await fetch(`${baseUrl}/unknown-perm`, {
            headers: {
              Authorization: `Bearer ${token}`,
              [ORGANIZATION_ID_HEADER]: orgA.id,
            },
          })
        ).status,
        403,
      );

      // 14. Database/resolver error fails closed -> 503
      assert.equal(
        (
          await fetch(`${baseUrl}/db-error`, {
            headers: {
              Authorization: `Bearer ${token}`,
              [ORGANIZATION_ID_HEADER]: orgA.id,
            },
          })
        ).status,
        503,
      );

      // 6. Suspended organization -> 403
      assert.equal(
        (
          await fetch(`${baseUrl}/customers`, {
            headers: {
              Authorization: `Bearer ${token}`,
              [ORGANIZATION_ID_HEADER]: orgSusp.id,
            },
          })
        ).status,
        403,
      );

      // 5 & 12. Inactive/revoked membership takes effect immediately -> 403
      await prisma.organizationMembership.update({
        where: { id: memA.id },
        data: { status: "SUSPENDED" },
      });
      assert.equal(
        (
          await fetch(`${baseUrl}/customers`, {
            headers: {
              Authorization: `Bearer ${token}`,
              [ORGANIZATION_ID_HEADER]: orgA.id,
            },
          })
        ).status,
        403,
      );
    } finally {
      await new Promise<void>((r, rej) => server.close((e) => (e ? rej(e) : r())));
    }
  });
});
