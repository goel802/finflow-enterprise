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

describe("Phase 5.3 — Customer Listing API Tests", () => {
  let fixtures: MultiTenantFixture;
  let apiBase: string;
  let closeServer: () => Promise<void>;
  let noReadUserId: string;
  let noReadToken: string;

  before(async () => {
    fixtures = await createMultiTenantFixtures();
    const server = await startTestServer(app);
    apiBase = server.apiBase;
    closeServer = server.close;

    // Create a user in Org A with a custom role that has NO customers.read permission
    const noReadRole = await prisma.role.create({
      data: {
        organizationId: fixtures.orgA.id,
        name: `NO_CUSTOMER_READ_${fixtures.runId}`,
        description: "Role without customers.read",
      },
    });
    const noReadUser = await prisma.user.create({
      data: {
        firstName: "NoRead",
        lastName: "User",
        email: `noread-${fixtures.runId}@finflow.test`,
        passwordHash: "$argon2id$v=19$m=19456,t=2,p=1$test$test",
      },
    });
    noReadUserId = noReadUser.id;
    noReadToken = await signAccessToken(noReadUser.id);
    const membership = await prisma.organizationMembership.create({
      data: {
        userId: noReadUser.id,
        organizationId: fixtures.orgA.id,
        status: "ACTIVE",
        joinedAt: new Date(),
      },
    });
    await prisma.membershipRole.create({
      data: {
        membershipId: membership.id,
        roleId: noReadRole.id,
        organizationId: fixtures.orgA.id,
      },
    });

    // Seed Org A customers with deterministic timestamps for sorting & date-range tests
    await prisma.customer.createMany({
      data: [
        {
          organizationId: fixtures.orgA.id,
          customerCode: "CUS-000001",
          customerType: "INDIVIDUAL",
          firstName: "Aarav",
          lastName: "Sharma",
          email: "aarav.sharma@example.test",
          phone: "+919800000001",
          taxId: "SECRET-TAX-1",
          status: "ACTIVE",
          createdAt: new Date("2026-12-01T10:00:00.000Z"),
        },
        {
          organizationId: fixtures.orgA.id,
          customerCode: "CUS-000002",
          customerType: "INDIVIDUAL",
          firstName: "Bhavna",
          lastName: "Patel",
          email: "bhavna.patel@example.test",
          phone: "+919800000002",
          status: "INACTIVE",
          createdAt: new Date("2026-12-05T10:00:00.000Z"),
        },
        {
          organizationId: fixtures.orgA.id,
          customerCode: "CUS-000003",
          customerType: "BUSINESS",
          businessName: "Apex FinTech Solutions",
          email: "billing@apexfintech.test",
          phone: "+919800000003",
          status: "ACTIVE",
          createdAt: new Date("2026-12-10T10:00:00.000Z"),
        },
        {
          organizationId: fixtures.orgA.id,
          customerCode: "CUS-000004",
          customerType: "BUSINESS",
          businessName: "Zenith Logistics Ltd",
          email: "accounts@zenith.test",
          phone: "+919800000004",
          status: "ACTIVE",
          createdAt: new Date("2026-12-15T10:00:00.000Z"),
        },
        {
          organizationId: fixtures.orgA.id,
          customerCode: "CUS-000005",
          customerType: "INDIVIDUAL",
          firstName: "Chirag",
          lastName: "Verma",
          email: "chirag@example.test",
          phone: "+919800000005",
          status: "ACTIVE",
          createdAt: new Date("2026-12-20T10:00:00.000Z"),
        },
        {
          organizationId: fixtures.orgA.id,
          customerCode: "CUS-000006",
          customerType: "BUSINESS",
          businessName: "Archived Holdings Corp",
          email: "old@archived.test",
          phone: "+919800000006",
          status: "ARCHIVED",
          deletedAt: new Date("2026-12-21T10:00:00.000Z"),
          createdAt: new Date("2026-12-21T10:00:00.000Z"),
        },
      ],
    });

    // Seed Org B customer (must never appear in Org A listings)
    await prisma.customer.create({
      data: {
        organizationId: fixtures.orgB.id,
        customerCode: "CUS-000001",
        customerType: "BUSINESS",
        businessName: "OrgB Secret Enterprise",
        email: "secret@orgb.test",
        phone: "+919999999999",
        status: "ACTIVE",
      },
    });
  });

  after(async () => {
    await closeServer();
    const orgIds = [fixtures.orgA.id, fixtures.orgB.id];
    await prisma.customerActivity.deleteMany({
      where: { organizationId: { in: orgIds } },
    });
    await prisma.customerContact.deleteMany({
      where: { organizationId: { in: orgIds } },
    });
    await prisma.customerAddress.deleteMany({
      where: { organizationId: { in: orgIds } },
    });
    await prisma.customer.deleteMany({
      where: { organizationId: { in: orgIds } },
    });
    await fixtures.cleanup();
    if (noReadUserId) {
      await prisma.user.deleteMany({ where: { id: noReadUserId } });
    }
  });

  it("lists customers with default pagination, excludes archived/deleted records, and omits sensitive fields", async () => {
    const res = await fetch(`${apiBase}/customers`, {
      headers: {
        Authorization: `Bearer ${fixtures.actors.viewerA.accessToken}`,
        [ORGANIZATION_ID_HEADER]: fixtures.orgA.id,
      },
    });

    assert.equal(res.status, 200);
    const body = (await res.json()) as {
      success: boolean;
      message: string;
      data: Array<Record<string, unknown>>;
      pagination: {
        page: number;
        limit: number;
        totalItems: number;
        totalPages: number;
        hasNextPage: boolean;
        hasPreviousPage: boolean;
      };
    };

    assert.equal(body.success, true);
    assert.equal(body.message, "Customers fetched successfully");
    assert.equal(body.data.length, 5);
    assert.deepEqual(body.pagination, {
      page: 1,
      limit: 10,
      totalItems: 5,
      totalPages: 1,
      hasNextPage: false,
      hasPreviousPage: false,
    });

    // Default sort is createdAt DESC (CUS-000005 first, CUS-000001 last)
    assert.equal(body.data[0].customerCode, "CUS-000005");
    assert.equal(body.data[4].customerCode, "CUS-000001");

    // Sensitive/internal fields must not be exposed
    assert.equal("taxId" in body.data[4], false);
    assert.equal("notes" in body.data[4], false);
    assert.equal("createdBy" in body.data[4], false);
    assert.equal("deletedAt" in body.data[4], false);
    assert.equal("organizationId" in body.data[4], false);
  });

  it("supports custom pagination with accurate metadata across pages", async () => {
    const page2Res = await fetch(`${apiBase}/customers?page=2&limit=2`, {
      headers: {
        Authorization: `Bearer ${fixtures.actors.viewerA.accessToken}`,
        [ORGANIZATION_ID_HEADER]: fixtures.orgA.id,
      },
    });

    assert.equal(page2Res.status, 200);
    const page2 = (await page2Res.json()) as {
      data: Array<{ customerCode: string }>;
      pagination: {
        page: number;
        limit: number;
        totalItems: number;
        totalPages: number;
        hasNextPage: boolean;
        hasPreviousPage: boolean;
      };
    };

    assert.equal(page2.data.length, 2);
    assert.deepEqual(page2.pagination, {
      page: 2,
      limit: 2,
      totalItems: 5,
      totalPages: 3,
      hasNextPage: true,
      hasPreviousPage: true,
    });
  });

  it("searches across name, customerCode, email, and phone case-insensitively within the active org", async () => {
    const headers = {
      Authorization: `Bearer ${fixtures.actors.viewerA.accessToken}`,
      [ORGANIZATION_ID_HEADER]: fixtures.orgA.id,
    };

    const byFirstName = await fetch(`${apiBase}/customers?search=aarav`, {
      headers,
    });
    const byFirstNameBody = (await byFirstName.json()) as {
      data: Array<{ customerCode: string }>;
    };
    assert.equal(byFirstNameBody.data.length, 1);
    assert.equal(byFirstNameBody.data[0].customerCode, "CUS-000001");

    const byBusinessName = await fetch(`${apiBase}/customers?search=apex`, {
      headers,
    });
    const byBusinessNameBody = (await byBusinessName.json()) as {
      data: Array<{ customerCode: string }>;
    };
    assert.equal(byBusinessNameBody.data.length, 1);
    assert.equal(byBusinessNameBody.data[0].customerCode, "CUS-000003");

    const byCode = await fetch(`${apiBase}/customers?search=CUS-000004`, {
      headers,
    });
    const byCodeBody = (await byCode.json()) as {
      data: Array<{ customerCode: string }>;
    };
    assert.equal(byCodeBody.data.length, 1);
    assert.equal(byCodeBody.data[0].customerCode, "CUS-000004");

    const byEmail = await fetch(`${apiBase}/customers?search=bhavna.patel`, {
      headers,
    });
    const byEmailBody = (await byEmail.json()) as {
      data: Array<{ customerCode: string }>;
    };
    assert.equal(byEmailBody.data.length, 1);
    assert.equal(byEmailBody.data[0].customerCode, "CUS-000002");

    const byPhone = await fetch(`${apiBase}/customers?search=9800000005`, {
      headers,
    });
    const byPhoneBody = (await byPhone.json()) as {
      data: Array<{ customerCode: string }>;
    };
    assert.equal(byPhoneBody.data.length, 1);
    assert.equal(byPhoneBody.data[0].customerCode, "CUS-000005");

    // Org B's customer must not be returned in Org A search
    const crossOrgSearch = await fetch(`${apiBase}/customers?search=OrgB`, {
      headers,
    });
    const crossOrgBody = (await crossOrgSearch.json()) as {
      data: unknown[];
      pagination: {
        totalItems: number;
        totalPages: number;
        hasNextPage: boolean;
        hasPreviousPage: boolean;
      };
    };
    assert.equal(crossOrgBody.data.length, 0);
    assert.equal(crossOrgBody.pagination.totalItems, 0);
    assert.equal(crossOrgBody.pagination.totalPages, 0);
    assert.equal(crossOrgBody.pagination.hasNextPage, false);
    assert.equal(crossOrgBody.pagination.hasPreviousPage, false);
  });

  it("supports customerType, status (including explicit ARCHIVED), date-range, combined filters, and sorting", async () => {
    const headers = {
      Authorization: `Bearer ${fixtures.actors.viewerA.accessToken}`,
      [ORGANIZATION_ID_HEADER]: fixtures.orgA.id,
    };

    // Filter by customerType=BUSINESS and sortBy=businessName asc
    const bizRes = await fetch(
      `${apiBase}/customers?customerType=BUSINESS&sortBy=businessName&sortOrder=asc`,
      { headers },
    );
    const bizBody = (await bizRes.json()) as {
      data: Array<{ customerCode: string; businessName: string }>;
    };
    assert.equal(bizBody.data.length, 2);
    assert.equal(bizBody.data[0].businessName, "Apex FinTech Solutions");
    assert.equal(bizBody.data[1].businessName, "Zenith Logistics Ltd");

    // Filter by status=INACTIVE
    const inactiveRes = await fetch(`${apiBase}/customers?status=INACTIVE`, {
      headers,
    });
    const inactiveBody = (await inactiveRes.json()) as {
      data: Array<{ customerCode: string }>;
    };
    assert.equal(inactiveBody.data.length, 1);
    assert.equal(inactiveBody.data[0].customerCode, "CUS-000002");

    // Explicit status=ARCHIVED returns archived customers
    const archivedRes = await fetch(`${apiBase}/customers?status=ARCHIVED`, {
      headers,
    });
    const archivedBody = (await archivedRes.json()) as {
      data: Array<{ customerCode: string; status: string }>;
    };
    assert.equal(archivedBody.data.length, 1);
    assert.equal(archivedBody.data[0].customerCode, "CUS-000006");
    assert.equal(archivedBody.data[0].status, "ARCHIVED");

    // Date range + combined filter
    const rangeRes = await fetch(
      `${apiBase}/customers?createdFrom=2026-12-05&createdTo=2026-12-15&status=ACTIVE&sortBy=customerCode&sortOrder=asc`,
      { headers },
    );
    const rangeBody = (await rangeRes.json()) as {
      data: Array<{ customerCode: string }>;
    };
    assert.deepEqual(
      rangeBody.data.map((c) => c.customerCode),
      ["CUS-000003", "CUS-000004"],
    );
  });

  it("rejects invalid pagination, limit > 100, invalid sortBy, invalid date ranges, and unknown query params with 400", async () => {
    const headers = {
      Authorization: `Bearer ${fixtures.actors.viewerA.accessToken}`,
      [ORGANIZATION_ID_HEADER]: fixtures.orgA.id,
    };

    const invalidQueries = [
      "limit=101",
      "limit=0",
      "page=0",
      "page=abc",
      "sortBy=taxId",
      "sortOrder=random",
      "createdFrom=2026-12-20&createdTo=2026-12-01",
      "createdFrom=not-a-date",
      `organizationId=${fixtures.orgB.id}`,
    ];

    for (const q of invalidQueries) {
      const res = await fetch(`${apiBase}/customers?${q}`, { headers });
      assert.equal(res.status, 400, `Expected 400 for query: ${q}`);
    }
  });

  it("enforces authentication (401), customers.read permission (403), and cross-organization isolation (403)", async () => {
    // Unauthenticated -> 401
    const unauth = await fetch(`${apiBase}/customers`, {
      headers: { [ORGANIZATION_ID_HEADER]: fixtures.orgA.id },
    });
    assert.equal(unauth.status, 401);

    // Authenticated without customers.read -> 403
    const noPerm = await fetch(`${apiBase}/customers`, {
      headers: {
        Authorization: `Bearer ${noReadToken}`,
        [ORGANIZATION_ID_HEADER]: fixtures.orgA.id,
      },
    });
    assert.equal(noPerm.status, 403);

    // Org A user attempting to list Org B -> 403
    const crossOrg = await fetch(`${apiBase}/customers`, {
      headers: {
        Authorization: `Bearer ${fixtures.actors.ownerA.accessToken}`,
        [ORGANIZATION_ID_HEADER]: fixtures.orgB.id,
      },
    });
    assert.equal(crossOrg.status, 403);
  });
});
