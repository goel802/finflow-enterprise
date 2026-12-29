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
import {
  CustomerCodeConflictError,
  createCustomer,
  formatCustomerCode,
  parseCustomerCodeSequence,
} from "../customers.service.js";

describe("Phase 5.2 — Customer Creation API & Service Tests", () => {
  let fixtures: MultiTenantFixture;
  let apiBase: string;
  let closeServer: () => Promise<void>;

  before(async () => {
    fixtures = await createMultiTenantFixtures();
    const server = await startTestServer(app);
    apiBase = server.apiBase;
    closeServer = server.close;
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
  });

  it("formats and parses organization-scoped customer codes", () => {
    assert.equal(formatCustomerCode(1), "CUS-000001");
    assert.equal(formatCustomerCode(42), "CUS-000042");
    assert.equal(parseCustomerCodeSequence("CUS-000001"), 1);
    assert.equal(parseCustomerCodeSequence("CUS-000123"), 123);
    assert.equal(parseCustomerCodeSequence("OTHER-001"), 0);
  });

  it("creates an INDIVIDUAL customer with addresses and omits internal/sensitive fields", async () => {
    const res = await fetch(`${apiBase}/customers`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${fixtures.actors.salesManagerA.accessToken}`,
        [ORGANIZATION_ID_HEADER]: fixtures.orgA.id,
      },
      body: JSON.stringify({
        customerType: "INDIVIDUAL",
        firstName: "  Rahul ",
        lastName: " Sharma ",
        email: "Rahul@Example.com",
        phone: "+919876543210",
        taxId: "ABCDE1234F",
        notes: "Premium customer",
        addresses: [
          {
            addressType: "BILLING",
            addressLine1: "123 Main Street",
            city: "Gurugram",
            state: "Haryana",
            postalCode: "122001",
            country: "India",
            isDefault: true,
          },
        ],
        contacts: [],
      }),
    });

    assert.equal(res.status, 201);
    const body = (await res.json()) as {
      success: boolean;
      message: string;
      data: Record<string, unknown> & {
        id: string;
        customerCode: string;
        customerType: string;
        firstName: string;
        lastName: string;
        email: string;
        status: string;
        addresses: Array<{ addressType: string; isDefault: boolean }>;
        contacts: unknown[];
      };
    };

    assert.equal(body.success, true);
    assert.equal(body.message, "Customer created successfully");
    assert.equal(body.data.customerCode, "CUS-000001");
    assert.equal(body.data.customerType, "INDIVIDUAL");
    assert.equal(body.data.firstName, "Rahul");
    assert.equal(body.data.lastName, "Sharma");
    assert.equal(body.data.email, "rahul@example.com");
    assert.equal(body.data.status, "ACTIVE");
    assert.equal(body.data.addresses.length, 1);
    assert.equal(body.data.addresses[0].addressType, "BILLING");
    assert.equal(body.data.contacts.length, 0);

    // Ensure sensitive/internal fields are never exposed
    assert.equal("taxId" in body.data, false);
    assert.equal("createdBy" in body.data, false);
    assert.equal("updatedBy" in body.data, false);
    assert.equal("deletedAt" in body.data, false);
    assert.equal("organizationId" in body.data, false);

    // Verify CUSTOMER_CREATED activity was recorded
    const activities = await prisma.customerActivity.findMany({
      where: { customerId: body.data.id, organizationId: fixtures.orgA.id },
    });
    assert.equal(activities.length, 1);
    assert.equal(activities[0].activityType, "CUSTOMER_CREATED");
    assert.equal(activities[0].actorUserId, fixtures.actors.salesManagerA.userId);
  });

  it("creates a BUSINESS customer with contacts and increments customerCode in the same org", async () => {
    const res = await fetch(`${apiBase}/customers`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${fixtures.actors.adminA.accessToken}`,
        [ORGANIZATION_ID_HEADER]: fixtures.orgA.id,
      },
      body: JSON.stringify({
        customerType: "BUSINESS",
        businessName: "ABC Technologies Pvt Ltd",
        email: "contact@abc.com",
        phone: "+919876543210",
        taxId: "27AABCA1234F1Z5",
        notes: "Enterprise customer",
        addresses: [],
        contacts: [
          {
            firstName: "Amit",
            lastName: "Verma",
            email: "amit@abc.com",
            phone: "+919876543210",
            designation: "Finance Manager",
            isPrimary: true,
          },
        ],
      }),
    });

    assert.equal(res.status, 201);
    const body = (await res.json()) as {
      data: {
        customerCode: string;
        customerType: string;
        businessName: string;
        contacts: Array<{ firstName: string; isPrimary: boolean }>;
      };
    };
    assert.equal(body.data.customerCode, "CUS-000002");
    assert.equal(body.data.customerType, "BUSINESS");
    assert.equal(body.data.businessName, "ABC Technologies Pvt Ltd");
    assert.equal(body.data.contacts.length, 1);
    assert.equal(body.data.contacts[0].firstName, "Amit");
    assert.equal(body.data.contacts[0].isPrimary, true);
  });

  it("allows the same customerCode sequence (CUS-000001) in a separate organization", async () => {
    const res = await fetch(`${apiBase}/customers`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${fixtures.actors.ownerB.accessToken}`,
        [ORGANIZATION_ID_HEADER]: fixtures.orgB.id,
      },
      body: JSON.stringify({
        customerType: "BUSINESS",
        businessName: "Org B First Customer",
      }),
    });

    assert.equal(res.status, 201);
    const body = (await res.json()) as { data: { customerCode: string } };
    assert.equal(body.data.customerCode, "CUS-000001");
  });

  it("rejects missing required fields, invalid email/phone, invalid customerType, multiple primary contacts, and unexpected fields with 400", async () => {
    const headers = {
      "Content-Type": "application/json",
      Authorization: `Bearer ${fixtures.actors.ownerA.accessToken}`,
      [ORGANIZATION_ID_HEADER]: fixtures.orgA.id,
    };

    const invalidPayloads = [
      // Missing firstName/lastName for INDIVIDUAL
      { customerType: "INDIVIDUAL", firstName: "OnlyFirst" },
      // Missing businessName for BUSINESS
      { customerType: "BUSINESS", firstName: "Ignored" },
      // Invalid customerType
      { customerType: "PARTNER", firstName: "Bad", lastName: "Type" },
      // Invalid email
      {
        customerType: "INDIVIDUAL",
        firstName: "Bad",
        lastName: "Email",
        email: "not-an-email",
      },
      // Invalid phone
      {
        customerType: "INDIVIDUAL",
        firstName: "Bad",
        lastName: "Phone",
        phone: "abc",
      },
      // Multiple primary contacts
      {
        customerType: "BUSINESS",
        businessName: "Multi Primary Corp",
        contacts: [
          { firstName: "A", lastName: "One", isPrimary: true },
          { firstName: "B", lastName: "Two", isPrimary: true },
        ],
      },
      // Unexpected organizationId / createdBy spoofing
      {
        customerType: "BUSINESS",
        businessName: "Spoof Corp",
        organizationId: fixtures.orgB.id,
      },
    ];

    for (const payload of invalidPayloads) {
      const res = await fetch(`${apiBase}/customers`, {
        method: "POST",
        headers,
        body: JSON.stringify(payload),
      });
      assert.equal(res.status, 400);
    }
  });

  it("enforces authentication (401), customers.create permission (403), and cross-organization isolation (403)", async () => {
    const validBody = JSON.stringify({
      customerType: "INDIVIDUAL",
      firstName: "Auth",
      lastName: "Check",
    });

    // 401 when unauthenticated
    const unauthRes = await fetch(`${apiBase}/customers`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        [ORGANIZATION_ID_HEADER]: fixtures.orgA.id,
      },
      body: validBody,
    });
    assert.equal(unauthRes.status, 401);

    // 403 when user lacks customers.create permission (VIEWER)
    const viewerRes = await fetch(`${apiBase}/customers`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${fixtures.actors.viewerA.accessToken}`,
        [ORGANIZATION_ID_HEADER]: fixtures.orgA.id,
      },
      body: validBody,
    });
    assert.equal(viewerRes.status, 403);

    // 403 when Org A user attempts to create under Org B
    const crossOrgRes = await fetch(`${apiBase}/customers`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${fixtures.actors.ownerA.accessToken}`,
        [ORGANIZATION_ID_HEADER]: fixtures.orgB.id,
      },
      body: validBody,
    });
    assert.equal(crossOrgRes.status, 403);
  });

  it("handles concurrent customer creations safely with unique sequential codes", async () => {
    const requests = Array.from({ length: 4 }, (_, idx) =>
      fetch(`${apiBase}/customers`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${fixtures.actors.ownerB.accessToken}`,
          [ORGANIZATION_ID_HEADER]: fixtures.orgB.id,
        },
        body: JSON.stringify({
          customerType: "INDIVIDUAL",
          firstName: `Concurrent${idx}`,
          lastName: "User",
        }),
      }),
    );

    const responses = await Promise.all(requests);
    const codes = new Set<string>();
    for (const res of responses) {
      assert.equal(res.status, 201);
      const body = (await res.json()) as { data: { customerCode: string } };
      codes.add(body.data.customerCode);
    }
    assert.equal(codes.size, 4);
  });

  it("retries bounded times on genuine customerCode collision and throws CustomerCodeConflictError if exhausted", async () => {
    const ctx = {
      userId: fixtures.actors.ownerB.userId,
      organizationId: fixtures.orgB.id,
      membershipId: fixtures.actors.ownerB.membershipId ?? "",
      organizationStatus: "ACTIVE" as const,
      membershipStatus: "ACTIVE" as const,
    };

    // Attempt 0 intentionally collides with CUS-000001; attempt 1 succeeds with CUS-000999
    let attemptsSeen = 0;
    const recovered = await createCustomer(
      ctx,
      {
        customerType: "INDIVIDUAL",
        firstName: "Retry",
        lastName: "Success",
        addresses: [],
        contacts: [],
      },
      {
        allocateCustomerCode: async (_tx, _orgId, attemptOffset) => {
          attemptsSeen += 1;
          return attemptOffset === 0 ? "CUS-000001" : "CUS-000999";
        },
      },
    );
    assert.equal(attemptsSeen, 2);
    assert.equal(recovered.customerCode, "CUS-000999");

    // Always colliding with CUS-000001 exhausts bounded retries -> CustomerCodeConflictError
    await assert.rejects(
      () =>
        createCustomer(
          ctx,
          {
            customerType: "INDIVIDUAL",
            firstName: "Retry",
            lastName: "Exhausted",
            addresses: [],
            contacts: [],
          },
          {
            allocateCustomerCode: async () => "CUS-000001",
          },
        ),
      (err: unknown) => err instanceof CustomerCodeConflictError,
    );
  });

  it("rolls back the entire customer transaction when nested creation fails", async () => {
    const beforeCount = await prisma.customer.count({
      where: { organizationId: fixtures.orgA.id },
    });

    const ctx = {
      userId: fixtures.actors.ownerA.userId,
      organizationId: fixtures.orgA.id,
      membershipId: fixtures.actors.ownerA.membershipId ?? "",
      organizationStatus: "ACTIVE" as const,
      membershipStatus: "ACTIVE" as const,
    };

    // Force a nested failure (country exceeding VarChar(100)) after customer creation
    await assert.rejects(() =>
      createCustomer(ctx, {
        customerType: "INDIVIDUAL",
        firstName: "Rollback",
        lastName: "Target",
        addresses: [
          {
            addressType: "BILLING",
            addressLine1: "1 Rollback Ln",
            city: "Mumbai",
            country: "X".repeat(150),
            isDefault: true,
          },
        ],
        contacts: [],
      }),
    );

    const afterCount = await prisma.customer.count({
      where: { organizationId: fixtures.orgA.id },
    });
    assert.equal(afterCount, beforeCount);
  });
});
