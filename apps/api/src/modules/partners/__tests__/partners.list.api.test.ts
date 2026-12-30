import "../../../test/test-env.js";
import { after, before, describe, it } from "node:test";
import assert from "node:assert/strict";
import { app } from "../../../app.js";
import { prisma } from "../../../infrastructure/database/prisma.js";
import { ORGANIZATION_ID_HEADER } from "../../../middleware/organization-context.js";
import {
  createMultiTenantFixtures,
  startTestServer,
  type MultiTenantFixture,
} from "../../../test/fixtures/multi-tenant.fixture.js";
import { signAccessToken } from "../../auth/token.service.js";

describe("Phase 6.3 — Partner Listing, Search, Filters & Pagination API Tests", () => {
  let fixtures: MultiTenantFixture;
  let apiBase: string;
  let closeServer: () => Promise<void>;
  let noReadUserId: string;
  let noReadToken: string;
  let emptyOrgId: string;

  before(async () => {
    fixtures = await createMultiTenantFixtures();
    const server = await startTestServer(app);
    apiBase = server.apiBase;
    closeServer = server.close;

    const noReadRole = await prisma.role.create({
      data: {
        organizationId: fixtures.orgA.id,
        name: `NO_PARTNER_READ_${fixtures.runId}`,
        description: "Role without partners.read",
      },
    });
    const noReadUser = await prisma.user.create({
      data: {
        firstName: "NoPrtRead",
        lastName: "Tester",
        email: `noprtread-${fixtures.runId}@finflow.test`,
        passwordHash: "$argon2id$v=19$m=19456,t=2,p=1$test$test",
      },
    });
    noReadUserId = noReadUser.id;
    noReadToken = await signAccessToken(noReadUser.id);
    const mem = await prisma.organizationMembership.create({
      data: {
        userId: noReadUser.id,
        organizationId: fixtures.orgA.id,
        status: "ACTIVE",
        joinedAt: new Date(),
      },
    });
    await prisma.membershipRole.create({
      data: {
        membershipId: mem.id,
        roleId: noReadRole.id,
        organizationId: fixtures.orgA.id,
      },
    });

    // Empty org where ownerA is ACTIVE OWNER
    const emptyOrg = await prisma.organization.create({
      data: {
        name: `Empty Partner Org ${fixtures.runId}`,
        slug: `empty-prt-org-${fixtures.runId}`,
        status: "ACTIVE",
      },
    });
    emptyOrgId = emptyOrg.id;
    const emptyOwnerRole = await prisma.role.create({
      data: {
        organizationId: emptyOrgId,
        name: "OWNER",
        description: "Owner",
        isSystemManaged: true,
      },
    });
    const readPerm = await prisma.permission.findUniqueOrThrow({
      where: { key: "partners.read" },
      select: { id: true },
    });
    await prisma.rolePermission.create({
      data: { roleId: emptyOwnerRole.id, permissionId: readPerm.id },
    });
    const emptyMem = await prisma.organizationMembership.create({
      data: {
        userId: fixtures.actors.ownerA.userId,
        organizationId: emptyOrgId,
        status: "ACTIVE",
        joinedAt: new Date(),
      },
    });
    await prisma.membershipRole.create({
      data: {
        membershipId: emptyMem.id,
        roleId: emptyOwnerRole.id,
        organizationId: emptyOrgId,
      },
    });

    // Seed Org A partners (including equal createdAt timestamps to test tie-breaker stability)
    const tiedTime = new Date("2026-12-10T10:00:00.000Z");
    const p1 = await prisma.partner.create({
      data: {
        organizationId: fixtures.orgA.id,
        partnerCode: "PTR-000001",
        partnerType: "INDIVIDUAL",
        firstName: "Rahul",
        lastName: "Sharma",
        email: "rahul.sharma@partner.test",
        phone: "+919810000001",
        taxId: "SECRET-TAX-PRT-1",
        registrationNumber: "SECRET-REG-1",
        status: "ACTIVE",
        verificationStatus: "VERIFIED",
        createdAt: new Date("2026-12-01T10:00:00.000Z"),
      },
    });
    await prisma.partnerBankAccount.create({
      data: {
        organizationId: fixtures.orgA.id,
        partnerId: p1.id,
        accountHolderName: "Rahul Sharma",
        bankName: "Dev Bank",
        accountNumberEncrypted: "enc:v1:must-never-appear-in-listing",
        accountNumberLast4: "4242",
        isPrimary: true,
      },
    });

    await prisma.partner.createMany({
      data: [
        {
          organizationId: fixtures.orgA.id,
          partnerCode: "PTR-000002",
          partnerType: "INDIVIDUAL",
          firstName: "Meera",
          lastName: "Nair",
          email: "meera.nair@partner.test",
          phone: "+919810000002",
          status: "PENDING",
          verificationStatus: "IN_REVIEW",
          createdAt: new Date("2026-12-05T10:00:00.000Z"),
        },
        {
          organizationId: fixtures.orgA.id,
          partnerCode: "PTR-000003",
          partnerType: "BUSINESS",
          businessName: "Apex Channel Partners",
          email: "hello@apexchannel.test",
          phone: "+919810000003",
          status: "ACTIVE",
          verificationStatus: "VERIFIED",
          createdAt: tiedTime,
        },
        {
          organizationId: fixtures.orgA.id,
          partnerCode: "PTR-000004",
          partnerType: "BUSINESS",
          businessName: "Zenith Distributors LLP",
          email: "ops@zenithdist.test",
          phone: "+919810000004",
          status: "SUSPENDED",
          verificationStatus: "REJECTED",
          createdAt: tiedTime,
        },
        {
          organizationId: fixtures.orgA.id,
          partnerCode: "PTR-000005",
          partnerType: "BUSINESS",
          businessName: "Nova Resellers Pvt Ltd",
          email: "sales@novaresellers.test",
          phone: "+919810000005",
          status: "INACTIVE",
          verificationStatus: "RESUBMISSION_REQUIRED",
          createdAt: new Date("2026-12-20T10:00:00.000Z"),
        },
        {
          organizationId: fixtures.orgA.id,
          partnerCode: "PTR-000006",
          partnerType: "BUSINESS",
          businessName: "Archived Partner Corp",
          status: "ARCHIVED",
          verificationStatus: "VERIFIED",
          deletedAt: new Date("2026-12-22T10:00:00.000Z"),
          createdAt: new Date("2026-12-22T10:00:00.000Z"),
        },
      ],
    });

    // Org B partner
    await prisma.partner.create({
      data: {
        organizationId: fixtures.orgB.id,
        partnerCode: "PTR-000001",
        partnerType: "BUSINESS",
        businessName: "OrgB Secret Partner",
        email: "secret@orgb-partner.test",
        status: "ACTIVE",
        verificationStatus: "VERIFIED",
      },
    });
  });

  after(async () => {
    await closeServer();
    const orgIds = [fixtures.orgA.id, fixtures.orgB.id, emptyOrgId].filter(
      Boolean,
    );
    await prisma.partnerActivity.deleteMany({
      where: { organizationId: { in: orgIds } },
    });
    await prisma.partnerVerification.deleteMany({
      where: { organizationId: { in: orgIds } },
    });
    await prisma.partnerBankAccount.deleteMany({
      where: { organizationId: { in: orgIds } },
    });
    await prisma.partnerDocument.deleteMany({
      where: { organizationId: { in: orgIds } },
    });
    await prisma.partnerContact.deleteMany({
      where: { organizationId: { in: orgIds } },
    });
    await prisma.partnerAddress.deleteMany({
      where: { organizationId: { in: orgIds } },
    });
    await prisma.partner.deleteMany({
      where: { organizationId: { in: orgIds } },
    });
    if (emptyOrgId) {
      await prisma.membershipRole.deleteMany({
        where: { organizationId: emptyOrgId },
      });
      await prisma.rolePermission.deleteMany({
        where: { role: { organizationId: emptyOrgId } },
      });
      await prisma.role.deleteMany({
        where: { organizationId: emptyOrgId },
      });
      await prisma.organizationMembership.deleteMany({
        where: { organizationId: emptyOrgId },
      });
      await prisma.organization.deleteMany({
        where: { id: emptyOrgId },
      });
    }
    await fixtures.cleanup();
    if (noReadUserId) {
      await prisma.user.deleteMany({ where: { id: noReadUserId } });
    }
  });

  it("handles empty partner lists, default/custom pagination, page beyond totalPages, and omits sensitive fields", async () => {
    const emptyRes = await fetch(`${apiBase}/partners`, {
      headers: {
        Authorization: `Bearer ${fixtures.actors.ownerA.accessToken}`,
        [ORGANIZATION_ID_HEADER]: emptyOrgId,
      },
    });
    assert.equal(emptyRes.status, 200);
    const emptyBody = (await emptyRes.json()) as {
      data: unknown[];
      pagination: {
        page: number;
        limit: number;
        totalItems: number;
        totalPages: number;
        hasNextPage: boolean;
        hasPreviousPage: boolean;
      };
    };
    assert.deepEqual(emptyBody.data, []);
    assert.deepEqual(emptyBody.pagination, {
      page: 1,
      limit: 10,
      totalItems: 0,
      totalPages: 0,
      hasNextPage: false,
      hasPreviousPage: false,
    });

    const orgAHeaders = {
      Authorization: `Bearer ${fixtures.actors.viewerA.accessToken}`,
      [ORGANIZATION_ID_HEADER]: fixtures.orgA.id,
    };

    // Default listing excludes ARCHIVED
    const defaultRes = await fetch(`${apiBase}/partners`, {
      headers: orgAHeaders,
    });
    assert.equal(defaultRes.status, 200);
    const defaultBody = (await defaultRes.json()) as {
      data: Array<Record<string, unknown>>;
      pagination: { totalItems: number; totalPages: number };
    };
    assert.equal(defaultBody.data.length, 5);
    assert.equal(defaultBody.pagination.totalItems, 5);

    // Sensitive fields must never appear
    for (const row of defaultBody.data) {
      assert.equal("accountNumberEncrypted" in row, false);
      assert.equal("taxId" in row, false);
      assert.equal("registrationNumber" in row, false);
      assert.equal("bankAccounts" in row, false);
    }

    // Custom pagination & page beyond totalPages
    const page2 = await fetch(`${apiBase}/partners?page=2&limit=2`, {
      headers: orgAHeaders,
    });
    const page2Body = (await page2.json()) as {
      data: unknown[];
      pagination: {
        page: number;
        limit: number;
        totalItems: number;
        totalPages: number;
        hasNextPage: boolean;
        hasPreviousPage: boolean;
      };
    };
    assert.equal(page2Body.data.length, 2);
    assert.deepEqual(page2Body.pagination, {
      page: 2,
      limit: 2,
      totalItems: 5,
      totalPages: 3,
      hasNextPage: true,
      hasPreviousPage: true,
    });

    const beyondRes = await fetch(`${apiBase}/partners?page=99&limit=2`, {
      headers: orgAHeaders,
    });
    const beyondBody = (await beyondRes.json()) as {
      data: unknown[];
      pagination: { hasNextPage: boolean; hasPreviousPage: boolean };
    };
    assert.equal(beyondBody.data.length, 0);
    assert.equal(beyondBody.pagination.hasNextPage, false);
    assert.equal(beyondBody.pagination.hasPreviousPage, true);
  });

  it("supports case-insensitive search across partnerCode, full name, businessName, email, and phone", async () => {
    const headers = {
      Authorization: `Bearer ${fixtures.actors.viewerA.accessToken}`,
      [ORGANIZATION_ID_HEADER]: fixtures.orgA.id,
    };

    const queries: Array<[string, string]> = [
      ["PTR-000002", "PTR-000002"],
      ["rahul sharma", "PTR-000001"],
      ["APEX", "PTR-000003"],
      ["ops@zenithdist.test", "PTR-000004"],
      ["9810000005", "PTR-000005"],
    ];

    for (const [term, expectedCode] of queries) {
      const res = await fetch(
        `${apiBase}/partners?search=${encodeURIComponent(term)}`,
        { headers },
      );
      assert.equal(res.status, 200);
      const body = (await res.json()) as {
        data: Array<{ partnerCode: string }>;
      };
      assert.equal(body.data.length, 1, `Expected 1 match for "${term}"`);
      assert.equal(body.data[0].partnerCode, expectedCode);
    }

    // Org B partner never appears in Org A search
    const crossSearch = await fetch(`${apiBase}/partners?search=OrgB`, {
      headers,
    });
    const crossBody = (await crossSearch.json()) as { data: unknown[] };
    assert.equal(crossBody.data.length, 0);
  });

  it("supports partnerType, status, verificationStatus, date range, combined filters, and deterministic sorting", async () => {
    const headers = {
      Authorization: `Bearer ${fixtures.actors.viewerA.accessToken}`,
      [ORGANIZATION_ID_HEADER]: fixtures.orgA.id,
    };

    // Combined filter: partnerType=BUSINESS & status=ACTIVE & verificationStatus=VERIFIED
    const combined = await fetch(
      `${apiBase}/partners?partnerType=BUSINESS&status=ACTIVE&verificationStatus=VERIFIED`,
      { headers },
    );
    const combinedBody = (await combined.json()) as {
      data: Array<{ partnerCode: string }>;
    };
    assert.equal(combinedBody.data.length, 1);
    assert.equal(combinedBody.data[0].partnerCode, "PTR-000003");

    // Date range + asc sort
    const dateAsc = await fetch(
      `${apiBase}/partners?startDate=2026-12-05&endDate=2026-12-15&sortBy=partnerCode&sortOrder=asc`,
      { headers },
    );
    const dateAscBody = (await dateAsc.json()) as {
      data: Array<{ partnerCode: string }>;
    };
    assert.deepEqual(
      dateAscBody.data.map((p) => p.partnerCode),
      ["PTR-000002", "PTR-000003", "PTR-000004"],
    );

    // Explicit ARCHIVED status filter
    const archived = await fetch(`${apiBase}/partners?status=ARCHIVED`, {
      headers,
    });
    const archivedBody = (await archived.json()) as {
      data: Array<{ partnerCode: string }>;
    };
    assert.equal(archivedBody.data.length, 1);
    assert.equal(archivedBody.data[0].partnerCode, "PTR-000006");

    // Stable tie-breaker ordering when createdAt values are equal
    const tied1 = await fetch(
      `${apiBase}/partners?startDate=2026-12-10&endDate=2026-12-10&sortBy=createdAt&sortOrder=asc`,
      { headers },
    );
    const tied2 = await fetch(
      `${apiBase}/partners?startDate=2026-12-10&endDate=2026-12-10&sortBy=createdAt&sortOrder=asc`,
      { headers },
    );
    const b1 = ((await tied1.json()) as { data: Array<{ id: string }> }).data;
    const b2 = ((await tied2.json()) as { data: Array<{ id: string }> }).data;
    assert.deepEqual(
      b1.map((x) => x.id),
      b2.map((x) => x.id),
    );
  });

  it("rejects invalid pagination, sortBy, date ranges, spoofed organizationId, unauthenticated, and unauthorized requests", async () => {
    const headers = {
      Authorization: `Bearer ${fixtures.actors.viewerA.accessToken}`,
      [ORGANIZATION_ID_HEADER]: fixtures.orgA.id,
    };

    const badQueries = [
      "limit=101",
      "limit=0",
      "page=0",
      "page=abc",
      "sortBy=accountNumberEncrypted",
      "sortOrder=sideways",
      "startDate=2026-12-20&endDate=2026-12-01",
      "startDate=invalid",
      `organizationId=${fixtures.orgB.id}`,
    ];
    for (const q of badQueries) {
      const res = await fetch(`${apiBase}/partners?${q}`, { headers });
      assert.equal(res.status, 400, `Expected 400 for query: ${q}`);
    }

    const unauth = await fetch(`${apiBase}/partners`, {
      headers: { [ORGANIZATION_ID_HEADER]: fixtures.orgA.id },
    });
    assert.equal(unauth.status, 401);

    const noPerm = await fetch(`${apiBase}/partners`, {
      headers: {
        Authorization: `Bearer ${noReadToken}`,
        [ORGANIZATION_ID_HEADER]: fixtures.orgA.id,
      },
    });
    assert.equal(noPerm.status, 403);

    const crossOrg = await fetch(`${apiBase}/partners`, {
      headers: {
        Authorization: `Bearer ${fixtures.actors.ownerA.accessToken}`,
        [ORGANIZATION_ID_HEADER]: fixtures.orgB.id,
      },
    });
    assert.equal(crossOrg.status, 403);
  });
});
