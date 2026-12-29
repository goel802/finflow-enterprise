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
import { CustomerConflictError } from "../customers.service.js";
import {
  deleteCustomerAddress,
  deleteCustomerContact,
} from "../customer-subresources.service.js";

describe("Phase 5.6 — Customer Addresses & Contacts Management API Tests", () => {
  let fixtures: MultiTenantFixture;
  let apiBase: string;
  let closeServer: () => Promise<void>;
  let noReadUserId: string;
  let noReadToken: string;

  let customerA1Id: string;
  let customerA2Id: string;
  let archivedCustomerId: string;
  let orgBCustomerId: string;

  before(async () => {
    fixtures = await createMultiTenantFixtures();
    const server = await startTestServer(app);
    apiBase = server.apiBase;
    closeServer = server.close;

    const noReadRole = await prisma.role.create({
      data: {
        organizationId: fixtures.orgA.id,
        name: `NO_READ_SUB_${fixtures.runId}`,
        description: "Role without customers.read",
      },
    });
    const noReadUser = await prisma.user.create({
      data: {
        firstName: "NoReadSub",
        lastName: "Tester",
        email: `noread-sub-${fixtures.runId}@finflow.test`,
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

    const c1 = await prisma.customer.create({
      data: {
        organizationId: fixtures.orgA.id,
        customerCode: "CUS-000301",
        customerType: "BUSINESS",
        businessName: "Subresource Corp 1",
        status: "ACTIVE",
      },
    });
    customerA1Id = c1.id;

    const c2 = await prisma.customer.create({
      data: {
        organizationId: fixtures.orgA.id,
        customerCode: "CUS-000302",
        customerType: "BUSINESS",
        businessName: "Subresource Corp 2",
        status: "ACTIVE",
      },
    });
    customerA2Id = c2.id;

    const arch = await prisma.customer.create({
      data: {
        organizationId: fixtures.orgA.id,
        customerCode: "CUS-000303",
        customerType: "BUSINESS",
        businessName: "Archived Subresource Corp",
        status: "ARCHIVED",
        deletedAt: new Date("2026-12-01T10:00:00.000Z"),
      },
    });
    archivedCustomerId = arch.id;

    const orgB = await prisma.customer.create({
      data: {
        organizationId: fixtures.orgB.id,
        customerCode: "CUS-000301",
        customerType: "BUSINESS",
        businessName: "Org B Subresource Corp",
        status: "ACTIVE",
      },
    });
    orgBCustomerId = orgB.id;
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

  it("supports full address lifecycle, default switching, concurrent default updates, and financial-reference protection", async () => {
    const updateHeaders = {
      "Content-Type": "application/json",
      Authorization: `Bearer ${fixtures.actors.salesManagerA.accessToken}`,
      [ORGANIZATION_ID_HEADER]: fixtures.orgA.id,
    };
    const readHeaders = {
      Authorization: `Bearer ${fixtures.actors.viewerA.accessToken}`,
      [ORGANIZATION_ID_HEADER]: fixtures.orgA.id,
    };

    // 1 & 6. Create first BILLING address as default
    const create1 = await fetch(
      `${apiBase}/customers/${customerA1Id}/addresses`,
      {
        method: "POST",
        headers: updateHeaders,
        body: JSON.stringify({
          addressType: "BILLING",
          addressLine1: "100 First Ave",
          city: "Mumbai",
          country: "India",
          isDefault: true,
        }),
      },
    );
    assert.equal(create1.status, 201);
    const addr1 = ((await create1.json()) as { data: { id: string; isDefault: boolean } }).data;
    assert.equal(addr1.isDefault, true);

    // 5 & 7. Create second BILLING address as default -> atomically unsets addr1
    const create2 = await fetch(
      `${apiBase}/customers/${customerA1Id}/addresses`,
      {
        method: "POST",
        headers: updateHeaders,
        body: JSON.stringify({
          addressType: "BILLING",
          addressLine1: "200 Second Ave",
          city: "Pune",
          country: "India",
          isDefault: true,
        }),
      },
    );
    assert.equal(create2.status, 201);
    const addr2 = ((await create2.json()) as { data: { id: string; isDefault: boolean } }).data;
    assert.equal(addr2.isDefault, true);

    // Create a SHIPPING address
    const create3 = await fetch(
      `${apiBase}/customers/${customerA1Id}/addresses`,
      {
        method: "POST",
        headers: updateHeaders,
        body: JSON.stringify({
          addressType: "SHIPPING",
          addressLine1: "Warehouse 9",
          city: "Thane",
          country: "India",
          isDefault: false,
        }),
      },
    );
    assert.equal(create3.status, 201);
    const addr3 = ((await create3.json()) as { data: { id: string } }).data;

    // 2. List addresses
    const listRes = await fetch(
      `${apiBase}/customers/${customerA1Id}/addresses`,
      { headers: readHeaders },
    );
    assert.equal(listRes.status, 200);
    const listBody = (await listRes.json()) as {
      data: Array<{ id: string; isDefault: boolean }>;
    };
    assert.equal(listBody.data.length, 3);
    const defaults = listBody.data.filter((a) => a.isDefault);
    assert.equal(defaults.length, 1);
    assert.equal(defaults[0].id, addr2.id);

    // 3. Update addr1 back to default -> unsets addr2 atomically
    const patchRes = await fetch(
      `${apiBase}/customers/${customerA1Id}/addresses/${addr1.id}`,
      {
        method: "PATCH",
        headers: updateHeaders,
        body: JSON.stringify({ city: "Navi Mumbai", isDefault: true }),
      },
    );
    assert.equal(patchRes.status, 200);

    const afterPatch = await prisma.customerAddress.findMany({
      where: { customerId: customerA1Id, addressType: "BILLING", isDefault: true },
    });
    assert.equal(afterPatch.length, 1);
    assert.equal(afterPatch[0].id, addr1.id);

    // 12. Concurrent default address changes leave exactly 1 default
    await Promise.all([
      fetch(`${apiBase}/customers/${customerA1Id}/addresses/${addr1.id}`, {
        method: "PATCH",
        headers: updateHeaders,
        body: JSON.stringify({ isDefault: true }),
      }),
      fetch(`${apiBase}/customers/${customerA1Id}/addresses/${addr2.id}`, {
        method: "PATCH",
        headers: updateHeaders,
        body: JSON.stringify({ isDefault: true }),
      }),
    ]);
    const concurrentDefaults = await prisma.customerAddress.findMany({
      where: { customerId: customerA1Id, addressType: "BILLING", isDefault: true },
    });
    assert.equal(concurrentDefaults.length, 1);

    // 8. Invalid address payload -> 400
    const badAddr = await fetch(
      `${apiBase}/customers/${customerA1Id}/addresses`,
      {
        method: "POST",
        headers: updateHeaders,
        body: JSON.stringify({ addressType: "INVALID", city: "Mumbai" }),
      },
    );
    assert.equal(badAddr.status, 400);

    // 9 & 10. Cross-customer & cross-organization access -> 404
    const crossCust = await fetch(
      `${apiBase}/customers/${customerA2Id}/addresses/${addr1.id}`,
      {
        method: "PATCH",
        headers: updateHeaders,
        body: JSON.stringify({ city: "Hijack" }),
      },
    );
    assert.equal(crossCust.status, 404);

    const crossOrg = await fetch(
      `${apiBase}/customers/${orgBCustomerId}/addresses`,
      {
        method: "POST",
        headers: updateHeaders,
        body: JSON.stringify({
          addressType: "BILLING",
          addressLine1: "Cross",
          city: "Delhi",
          country: "India",
        }),
      },
    );
    assert.equal(crossOrg.status, 404);

    // 11. Financial-reference protection (simulated P2003 FK error)
    const ctx = {
      userId: fixtures.actors.ownerA.userId,
      organizationId: fixtures.orgA.id,
      membershipId: fixtures.actors.ownerA.membershipId ?? "",
      organizationStatus: "ACTIVE" as const,
      membershipStatus: "ACTIVE" as const,
    };
    await assert.rejects(
      () =>
        deleteCustomerAddress(ctx, customerA1Id, addr3.id, {
          onBeforeDelete: async () => {
            throw { code: "P2003" };
          },
        }),
      (err: unknown) => err instanceof CustomerConflictError,
    );

    // 4. Delete unreferenced address -> 200
    const delRes = await fetch(
      `${apiBase}/customers/${customerA1Id}/addresses/${addr3.id}`,
      { method: "DELETE", headers: updateHeaders },
    );
    assert.equal(delRes.status, 200);
  });

  it("supports full contact lifecycle, primary switching, duplicate email prevention, and concurrent primary updates", async () => {
    const updateHeaders = {
      "Content-Type": "application/json",
      Authorization: `Bearer ${fixtures.actors.salesManagerA.accessToken}`,
      [ORGANIZATION_ID_HEADER]: fixtures.orgA.id,
    };
    const readHeaders = {
      Authorization: `Bearer ${fixtures.actors.viewerA.accessToken}`,
      [ORGANIZATION_ID_HEADER]: fixtures.orgA.id,
    };

    // 13 & 18. Create primary contact
    const create1 = await fetch(
      `${apiBase}/customers/${customerA1Id}/contacts`,
      {
        method: "POST",
        headers: updateHeaders,
        body: JSON.stringify({
          firstName: "Amit",
          lastName: "Verma",
          email: "amit@sub.test",
          phone: "+919833333301",
          designation: "CFO",
          isPrimary: true,
        }),
      },
    );
    assert.equal(create1.status, 201);
    const contact1 = ((await create1.json()) as { data: { id: string; isPrimary: boolean } }).data;
    assert.equal(contact1.isPrimary, true);

    // Duplicate email for same customer -> 409
    const dupRes = await fetch(
      `${apiBase}/customers/${customerA1Id}/contacts`,
      {
        method: "POST",
        headers: updateHeaders,
        body: JSON.stringify({
          firstName: "Amit",
          lastName: "Duplicate",
          email: "AMIT@sub.test",
        }),
      },
    );
    assert.equal(dupRes.status, 409);

    // 17 & 19. Create second contact as primary -> atomically unsets contact1
    const create2 = await fetch(
      `${apiBase}/customers/${customerA1Id}/contacts`,
      {
        method: "POST",
        headers: updateHeaders,
        body: JSON.stringify({
          firstName: "Sneha",
          lastName: "Kapoor",
          email: "sneha@sub.test",
          isPrimary: true,
        }),
      },
    );
    assert.equal(create2.status, 201);
    const contact2 = ((await create2.json()) as { data: { id: string; isPrimary: boolean } }).data;
    assert.equal(contact2.isPrimary, true);

    // 14. List contacts
    const listRes = await fetch(
      `${apiBase}/customers/${customerA1Id}/contacts`,
      { headers: readHeaders },
    );
    assert.equal(listRes.status, 200);
    const listBody = (await listRes.json()) as {
      data: Array<{ id: string; isPrimary: boolean }>;
    };
    assert.equal(listBody.data.length, 2);
    assert.equal(listBody.data.filter((c) => c.isPrimary).length, 1);
    assert.equal(listBody.data[0].id, contact2.id);

    // 15. Update contact1 back to primary
    const patchRes = await fetch(
      `${apiBase}/customers/${customerA1Id}/contacts/${contact1.id}`,
      {
        method: "PATCH",
        headers: updateHeaders,
        body: JSON.stringify({ designation: "Managing Director", isPrimary: true }),
      },
    );
    assert.equal(patchRes.status, 200);

    // 23. Concurrent primary contact changes leave exactly 1 primary
    await Promise.all([
      fetch(`${apiBase}/customers/${customerA1Id}/contacts/${contact1.id}`, {
        method: "PATCH",
        headers: updateHeaders,
        body: JSON.stringify({ isPrimary: true }),
      }),
      fetch(`${apiBase}/customers/${customerA1Id}/contacts/${contact2.id}`, {
        method: "PATCH",
        headers: updateHeaders,
        body: JSON.stringify({ isPrimary: true }),
      }),
    ]);
    const concurrentPrimaries = await prisma.customerContact.findMany({
      where: { customerId: customerA1Id, isPrimary: true },
    });
    assert.equal(concurrentPrimaries.length, 1);

    // 20. Invalid contact payload -> 400
    const badContact = await fetch(
      `${apiBase}/customers/${customerA1Id}/contacts`,
      {
        method: "POST",
        headers: updateHeaders,
        body: JSON.stringify({ firstName: "OnlyFirst", email: "bad-email" }),
      },
    );
    assert.equal(badContact.status, 400);

    // 21 & 22. Cross-customer & cross-org access -> 404
    const crossCust = await fetch(
      `${apiBase}/customers/${customerA2Id}/contacts/${contact1.id}`,
      { method: "DELETE", headers: updateHeaders },
    );
    assert.equal(crossCust.status, 404);

    const crossOrg = await fetch(
      `${apiBase}/customers/${orgBCustomerId}/contacts`,
      { headers: readHeaders },
    );
    assert.equal(crossOrg.status, 404);

    // Financial-reference protection on contact delete
    const ctx = {
      userId: fixtures.actors.ownerA.userId,
      organizationId: fixtures.orgA.id,
      membershipId: fixtures.actors.ownerA.membershipId ?? "",
      organizationStatus: "ACTIVE" as const,
      membershipStatus: "ACTIVE" as const,
    };
    await assert.rejects(
      () =>
        deleteCustomerContact(ctx, customerA1Id, contact2.id, {
          onBeforeDelete: async () => {
            throw { code: "P2003" };
          },
        }),
      (err: unknown) => err instanceof CustomerConflictError,
    );

    // 16. Delete contact2 -> 200
    const delRes = await fetch(
      `${apiBase}/customers/${customerA1Id}/contacts/${contact2.id}`,
      { method: "DELETE", headers: updateHeaders },
    );
    assert.equal(delRes.status, 200);
  });

  it("enforces authentication, permissions (customers.read / customers.update), and archived customer restrictions", async () => {
    // 24. Missing authentication -> 401
    const unauth = await fetch(
      `${apiBase}/customers/${customerA1Id}/addresses`,
      { headers: { [ORGANIZATION_ID_HEADER]: fixtures.orgA.id } },
    );
    assert.equal(unauth.status, 401);

    // 25. Missing customers.read -> 403
    const noRead = await fetch(
      `${apiBase}/customers/${customerA1Id}/contacts`,
      {
        headers: {
          Authorization: `Bearer ${noReadToken}`,
          [ORGANIZATION_ID_HEADER]: fixtures.orgA.id,
        },
      },
    );
    assert.equal(noRead.status, 403);

    // 26. Missing customers.update -> 403 (VIEWER)
    const noUpdate = await fetch(
      `${apiBase}/customers/${customerA1Id}/addresses`,
      {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${fixtures.actors.viewerA.accessToken}`,
          [ORGANIZATION_ID_HEADER]: fixtures.orgA.id,
        },
        body: JSON.stringify({
          addressType: "BILLING",
          addressLine1: "1 Denied St",
          city: "Mumbai",
          country: "India",
        }),
      },
    );
    assert.equal(noUpdate.status, 403);

    // 27. Archived customer mutations -> 409, listing -> 404
    const archivedCreate = await fetch(
      `${apiBase}/customers/${archivedCustomerId}/addresses`,
      {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${fixtures.actors.ownerA.accessToken}`,
          [ORGANIZATION_ID_HEADER]: fixtures.orgA.id,
        },
        body: JSON.stringify({
          addressType: "BILLING",
          addressLine1: "1 Archived St",
          city: "Mumbai",
          country: "India",
        }),
      },
    );
    assert.equal(archivedCreate.status, 409);

    const archivedList = await fetch(
      `${apiBase}/customers/${archivedCustomerId}/contacts`,
      {
        headers: {
          Authorization: `Bearer ${fixtures.actors.ownerA.accessToken}`,
          [ORGANIZATION_ID_HEADER]: fixtures.orgA.id,
        },
      },
    );
    assert.equal(archivedList.status, 404);
  });
});
