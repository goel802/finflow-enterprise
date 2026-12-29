import { randomUUID } from "node:crypto";
import http from "node:http";
import type { AddressInfo } from "node:net";
import type { Express } from "express";
import { prisma } from "../../infrastructure/database/prisma.js";
import { hashPassword } from "../../modules/auth/password.service.js";
import { signAccessToken } from "../../modules/auth/token.service.js";
import {
  provisionDefaultRolesWithTx,
  syncPermissionCatalog,
} from "../../modules/rbac/rbac.seed.js";

export interface TestActor {
  userId: string;
  email: string;
  password: string;
  accessToken: string;
  membershipId: string | null;
}

export interface TenantScopedMockRecord {
  id: string;
  organizationId: string;
  name: string;
  amountCents?: number;
}

export interface MultiTenantFixture {
  runId: string;
  orgA: { id: string; name: string; slug: string };
  orgB: { id: string; name: string; slug: string };
  rolesA: Record<string, { id: string; name: string }>;
  rolesB: Record<string, { id: string; name: string }>;
  actors: {
    ownerA: TestActor;
    adminA: TestActor;
    financeManagerA: TestActor;
    financeExecutiveA: TestActor;
    salesManagerA: TestActor;
    viewerA: TestActor;
    ownerB: TestActor;
    adminB: TestActor;
    financeManagerB: TestActor;
    viewerB: TestActor;
    dualOrgUser: TestActor & { membershipIdB: string };
    inactiveMembershipUser: TestActor;
    revokedMembershipUser: TestActor;
    inactiveAccountUser: TestActor;
  };
  domainRecords: {
    customers: Map<string, TenantScopedMockRecord>;
    partners: Map<string, TenantScopedMockRecord>;
    commissions: Map<string, TenantScopedMockRecord>;
    payouts: Map<string, TenantScopedMockRecord>;
    invoices: Map<string, TenantScopedMockRecord>;
    payments: Map<string, TenantScopedMockRecord>;
  };
  cleanup: () => Promise<void>;
}

export async function startTestServer(expressApp: Express): Promise<{
  baseUrl: string;
  apiBase: string;
  close: () => Promise<void>;
}> {
  const server = http.createServer(expressApp);
  await new Promise<void>((resolveListen) =>
    server.listen(0, "127.0.0.1", resolveListen),
  );
  const { port } = server.address() as AddressInfo;
  return {
    baseUrl: `http://127.0.0.1:${port}`,
    apiBase: `http://127.0.0.1:${port}/api/v1`,
    close: () => new Promise<void>((resolveClose) => server.close(() => resolveClose())),
  };
}

export async function createMultiTenantFixtures(): Promise<MultiTenantFixture> {
  const runId = randomUUID().slice(0, 8);
  const defaultPassword = `TestPass!${runId}`;
  const passwordHash = await hashPassword(defaultPassword);

  const createdOrgIds: string[] = [];
  const createdUserIds: string[] = [];

  const permissionMap = await syncPermissionCatalog(prisma);

  const createOrgWithRoles = async (label: string) => {
    const slug = `test-${label.toLowerCase()}-${runId}`;
    const org = await prisma.organization.create({
      data: {
        name: `Test ${label} ${runId}`,
        slug,
        status: "ACTIVE",
      },
    });
    createdOrgIds.push(org.id);

    await prisma.$transaction(async (tx) => {
      await provisionDefaultRolesWithTx(tx, org.id, permissionMap);
    });

    const roleRows = await prisma.role.findMany({
      where: { organizationId: org.id },
      select: { id: true, name: true },
    });
    const rolesMap: Record<string, { id: string; name: string }> = {};
    for (const r of roleRows) {
      rolesMap[r.name] = r;
    }
    return { org, rolesMap };
  };

  const { org: orgA, rolesMap: rolesA } = await createOrgWithRoles("OrgA");
  const { org: orgB, rolesMap: rolesB } = await createOrgWithRoles("OrgB");

  const createUserWithMembership = async (
    key: string,
    options?: {
      orgId?: string;
      roleId?: string;
      userStatus?: "ACTIVE" | "INACTIVE" | "SUSPENDED";
      membershipStatus?: "ACTIVE" | "INVITED" | "SUSPENDED" | "REMOVED";
    },
  ): Promise<TestActor> => {
    const email = `${key}-${runId}@finflow.test`;
    const user = await prisma.user.create({
      data: {
        firstName: key,
        lastName: `Fixture-${runId}`,
        email,
        passwordHash,
        status: options?.userStatus ?? "ACTIVE",
        emailVerifiedAt: new Date(),
      },
    });
    createdUserIds.push(user.id);

    let membershipId: string | null = null;
    if (options?.orgId) {
      const membership = await prisma.organizationMembership.create({
        data: {
          userId: user.id,
          organizationId: options.orgId,
          status: options.membershipStatus ?? "ACTIVE",
          joinedAt: new Date(),
        },
      });
      membershipId = membership.id;

      if (options.roleId) {
        await prisma.membershipRole.create({
          data: {
            membershipId: membership.id,
            roleId: options.roleId,
            organizationId: options.orgId,
          },
        });
      }
    }

    const accessToken = await signAccessToken(user.id);
    return {
      userId: user.id,
      email,
      password: defaultPassword,
      accessToken,
      membershipId,
    };
  };

  const ownerA = await createUserWithMembership("owner-a", {
    orgId: orgA.id,
    roleId: rolesA.OWNER.id,
  });
  const adminA = await createUserWithMembership("admin-a", {
    orgId: orgA.id,
    roleId: rolesA.ADMIN.id,
  });
  const financeManagerA = await createUserWithMembership("finmgr-a", {
    orgId: orgA.id,
    roleId: rolesA.FINANCE_MANAGER.id,
  });
  const financeExecutiveA = await createUserWithMembership("finexec-a", {
    orgId: orgA.id,
    roleId: rolesA.FINANCE_EXECUTIVE.id,
  });
  const salesManagerA = await createUserWithMembership("salesmgr-a", {
    orgId: orgA.id,
    roleId: rolesA.SALES_MANAGER.id,
  });
  const viewerA = await createUserWithMembership("viewer-a", {
    orgId: orgA.id,
    roleId: rolesA.VIEWER.id,
  });

  const ownerB = await createUserWithMembership("owner-b", {
    orgId: orgB.id,
    roleId: rolesB.OWNER.id,
  });
  const adminB = await createUserWithMembership("admin-b", {
    orgId: orgB.id,
    roleId: rolesB.ADMIN.id,
  });
  const financeManagerB = await createUserWithMembership("finmgr-b", {
    orgId: orgB.id,
    roleId: rolesB.FINANCE_MANAGER.id,
  });
  const viewerB = await createUserWithMembership("viewer-b", {
    orgId: orgB.id,
    roleId: rolesB.VIEWER.id,
  });

  const dualBase = await createUserWithMembership("dual-org", {
    orgId: orgA.id,
    roleId: rolesA.ADMIN.id,
  });
  const dualMembershipB = await prisma.organizationMembership.create({
    data: {
      userId: dualBase.userId,
      organizationId: orgB.id,
      status: "ACTIVE",
      joinedAt: new Date(),
    },
  });
  await prisma.membershipRole.create({
    data: {
      membershipId: dualMembershipB.id,
      roleId: rolesB.VIEWER.id,
      organizationId: orgB.id,
    },
  });

  const inactiveMembershipUser = await createUserWithMembership("inactive-mem", {
    orgId: orgA.id,
    roleId: rolesA.ADMIN.id,
    membershipStatus: "SUSPENDED",
  });
  const revokedMembershipUser = await createUserWithMembership("revoked-mem", {
    orgId: orgA.id,
    roleId: rolesA.ADMIN.id,
    membershipStatus: "REMOVED",
  });
  const inactiveAccountUser = await createUserWithMembership("inactive-acct", {
    orgId: orgA.id,
    roleId: rolesA.VIEWER.id,
    userStatus: "INACTIVE",
  });

  const makeMockDomainMap = (prefix: string) =>
    new Map<string, TenantScopedMockRecord>([
      [
        `${prefix}-a-${runId}`,
        {
          id: `${prefix}-a-${runId}`,
          organizationId: orgA.id,
          name: `Org A ${prefix} ${runId}`,
          amountCents: 100_00,
        },
      ],
      [
        `${prefix}-b-${runId}`,
        {
          id: `${prefix}-b-${runId}`,
          organizationId: orgB.id,
          name: `Org B ${prefix} ${runId}`,
          amountCents: 200_00,
        },
      ],
    ]);

  const domainRecords = {
    customers: makeMockDomainMap("cust"),
    partners: makeMockDomainMap("part"),
    commissions: makeMockDomainMap("comm"),
    payouts: makeMockDomainMap("payt"),
    invoices: makeMockDomainMap("inv"),
    payments: makeMockDomainMap("paym"),
  };

  const cleanup = async () => {
    if (createdUserIds.length > 0) {
      await prisma.authSession.deleteMany({
        where: { userId: { in: createdUserIds } },
      });
      await prisma.passwordResetToken.deleteMany({
        where: { userId: { in: createdUserIds } },
      });
    }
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
  };

  return {
    runId,
    orgA: { id: orgA.id, name: orgA.name, slug: orgA.slug },
    orgB: { id: orgB.id, name: orgB.name, slug: orgB.slug },
    rolesA,
    rolesB,
    actors: {
      ownerA,
      adminA,
      financeManagerA,
      financeExecutiveA,
      salesManagerA,
      viewerA,
      ownerB,
      adminB,
      financeManagerB,
      viewerB,
      dualOrgUser: { ...dualBase, membershipIdB: dualMembershipB.id },
      inactiveMembershipUser,
      revokedMembershipUser,
      inactiveAccountUser,
    },
    domainRecords,
    cleanup,
  };
}
