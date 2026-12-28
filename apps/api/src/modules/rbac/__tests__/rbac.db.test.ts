import { after, describe, it } from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { prisma } from "../../../infrastructure/database/prisma.js";
import { provisionDefaultRolesForOrganization } from "../rbac.seed.js";
import { DEFAULT_ROLE_DEFINITIONS } from "../permissions.catalog.js";

describe("Phase 4.1 — RBAC Database Constraints & Idempotent Provisioning", () => {
  const createdOrgIds: string[] = [];
  const createdUserIds: string[] = [];

  after(async () => {
    // Clean up only records created by this test suite in safe FK order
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

  it("enforces unique role names per organization and prevents duplicate RolePermission / MembershipRole rows", async () => {
    const suffix = randomUUID().slice(0, 8);
    const org = await prisma.organization.create({
      data: {
        name: `Test Org ${suffix}`,
        slug: `test-org-${suffix}`,
      },
    });
    createdOrgIds.push(org.id);

    const user = await prisma.user.create({
      data: {
        firstName: "Rbac",
        lastName: "Tester",
        email: `rbac-${suffix}@finflow.test`,
        passwordHash: "$argon2id$v=19$m=19456,t=2,p=1$test$test",
      },
    });
    createdUserIds.push(user.id);

    const membership = await prisma.organizationMembership.create({
      data: {
        userId: user.id,
        organizationId: org.id,
      },
    });

    const role = await prisma.role.create({
      data: {
        organizationId: org.id,
        name: "CUSTOM_AUDITOR",
        description: "Custom auditor role",
      },
    });

    // Duplicate role name in same org must fail
    await assert.rejects(
      () =>
        prisma.role.create({
          data: {
            organizationId: org.id,
            name: "CUSTOM_AUDITOR",
            description: "Duplicate role",
          },
        }),
      (err: { code?: string }) => err.code === "P2002",
    );

    const perm = await prisma.permission.upsert({
      where: { key: "customers.read" },
      update: {},
      create: {
        key: "customers.read",
        name: "View Customers",
        description: "View customer profiles",
        module: "customers",
      },
    });

    await prisma.rolePermission.create({
      data: { roleId: role.id, permissionId: perm.id },
    });

    // Duplicate RolePermission must fail
    await assert.rejects(
      () =>
        prisma.rolePermission.create({
          data: { roleId: role.id, permissionId: perm.id },
        }),
      (err: { code?: string }) => err.code === "P2002",
    );

    // Same-org MembershipRole succeeds
    await prisma.membershipRole.create({
      data: {
        membershipId: membership.id,
        roleId: role.id,
        organizationId: org.id,
      },
    });

    // Duplicate MembershipRole must fail
    await assert.rejects(
      () =>
        prisma.membershipRole.create({
          data: {
            membershipId: membership.id,
            roleId: role.id,
            organizationId: org.id,
          },
        }),
      (err: { code?: string }) => err.code === "P2002",
    );
  });

  it("rejects cross-organization role assignment at the database foreign-key level", async () => {
    const suffix = randomUUID().slice(0, 8);
    const orgA = await prisma.organization.create({
      data: { name: `Org A ${suffix}`, slug: `org-a-${suffix}` },
    });
    const orgB = await prisma.organization.create({
      data: { name: `Org B ${suffix}`, slug: `org-b-${suffix}` },
    });
    createdOrgIds.push(orgA.id, orgB.id);

    const user = await prisma.user.create({
      data: {
        firstName: "Cross",
        lastName: "Tenant",
        email: `cross-${suffix}@finflow.test`,
        passwordHash: "$argon2id$v=19$m=19456,t=2,p=1$test$test",
      },
    });
    createdUserIds.push(user.id);

    const membershipA = await prisma.organizationMembership.create({
      data: { userId: user.id, organizationId: orgA.id },
    });

    const roleB = await prisma.role.create({
      data: {
        organizationId: orgB.id,
        name: "ORG_B_ROLE",
        description: "Belongs strictly to Org B",
      },
    });

    // Attempting to assign Org B's role to Org A's membership must fail via composite FK
    await assert.rejects(
      () =>
        prisma.membershipRole.create({
          data: {
            membershipId: membershipA.id,
            roleId: roleB.id,
            organizationId: orgA.id,
          },
        }),
      (err: { code?: string }) => err.code === "P2003",
    );
  });

  it("provisions default organization roles and permissions idempotently", async () => {
    const suffix = randomUUID().slice(0, 8);
    const org = await prisma.organization.create({
      data: { name: `Seed Org ${suffix}`, slug: `seed-org-${suffix}` },
    });
    createdOrgIds.push(org.id);

    const firstRun = await provisionDefaultRolesForOrganization(org.id);
    assert.equal(firstRun.rolesProvisioned, DEFAULT_ROLE_DEFINITIONS.length);

    const secondRun = await provisionDefaultRolesForOrganization(org.id);
    assert.equal(secondRun.rolesProvisioned, DEFAULT_ROLE_DEFINITIONS.length);

    const orgRoles = await prisma.role.findMany({
      where: { organizationId: org.id },
      include: { rolePermissions: { include: { permission: true } } },
    });
    assert.equal(orgRoles.length, DEFAULT_ROLE_DEFINITIONS.length);

    const viewer = orgRoles.find((r) => r.name === "VIEWER");
    assert.ok(viewer);
    assert.ok(
      viewer.rolePermissions.every((rp) => rp.permission.key.endsWith(".read")),
    );

    const owner = orgRoles.find((r) => r.name === "OWNER");
    assert.ok(owner);
    assert.equal(owner.rolePermissions.length, firstRun.permissionsSynced);
  });
});
