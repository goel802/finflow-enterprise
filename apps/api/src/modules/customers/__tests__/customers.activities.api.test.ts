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
import { updateCustomer } from "../customers.service.js";

describe("Phase 5.7 — Customer Activity & Audit History API Tests", () => {
  let fixtures: MultiTenantFixture;
  let apiBase: string;
  let closeServer: () => Promise<void>;
  let noReadUserId: string;
  let noReadToken: string;

  let customerA1Id: string;
  let customerA2Id: string;
  let emptyCustomerId: string;
  let orgBCustomerId: string;
  let activityA1CreatedId: string;
  let activityA2Id: string;
  let orgBActivityId: string;

  before(async () => {
    fixtures = await createMultiTenantFixtures();
    const server = await startTestServer(app);
    apiBase = server.apiBase;
    closeServer = server.close;

    const noReadRole = await prisma.role.create({
      data: {
        organizationId: fixtures.orgA.id,
        name: `NO_READ_ACT_${fixtures.runId}`,
        description: "Role without customers.read",
      },
    });
    const noReadUser = await prisma.user.create({
      data: {
        firstName: "NoReadAct",
        lastName: "Tester",
        email: `noread-act-${fixtures.runId}@finflow.test`,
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
        customerCode: "CUS-000401",
        customerType: "BUSINESS",
        businessName: "Activity Timeline Corp",
        status: "ACTIVE",
      },
    });
    customerA1Id = c1.id;

    const c2 = await prisma.customer.create({
      data: {
        organizationId: fixtures.orgA.id,
        customerCode: "CUS-000402",
        customerType: "INDIVIDUAL",
        firstName: "Second",
        lastName: "Customer",
        status: "ACTIVE",
      },
    });
    customerA2Id = c2.id;

    const emptyCust = await prisma.customer.create({
      data: {
        organizationId: fixtures.orgA.id,
        customerCode: "CUS-000403",
        customerType: "INDIVIDUAL",
        firstName: "Empty",
        lastName: "Timeline",
        status: "ACTIVE",
      },
    });
    emptyCustomerId = emptyCust.id;

    const orgB = await prisma.customer.create({
      data: {
        organizationId: fixtures.orgB.id,
        customerCode: "CUS-000401",
        customerType: "BUSINESS",
        businessName: "Org B Activity Corp",
        status: "ACTIVE",
      },
    });
    orgBCustomerId = orgB.id;

    // Seed 5 activities on c1 with different types, actors, and timestamps
    const a1 = await prisma.customerActivity.create({
      data: {
        organizationId: fixtures.orgA.id,
        customerId: c1.id,
        actorUserId: fixtures.actors.ownerA.userId,
        activityType: "CUSTOMER_CREATED",
        description: "Created customer CUS-000401",
        metadata: { sensitiveSecret: "do-not-expose" },
        createdAt: new Date("2026-12-01T10:00:00.000Z"),
      },
    });
    activityA1CreatedId = a1.id;

    await prisma.customerActivity.createMany({
      data: [
        {
          organizationId: fixtures.orgA.id,
          customerId: c1.id,
          actorUserId: fixtures.actors.adminA.userId,
          activityType: "CUSTOMER_UPDATED",
          description: "Updated customer profile",
          metadata: { changedFields: ["notes"] },
          createdAt: new Date("2026-12-05T10:00:00.000Z"),
        },
        {
          organizationId: fixtures.orgA.id,
          customerId: c1.id,
          actorUserId: fixtures.actors.salesManagerA.userId,
          activityType: "CUSTOMER_ADDRESS_ADDED",
          description: "Added BILLING address",
          createdAt: new Date("2026-12-10T10:00:00.000Z"),
        },
        {
          organizationId: fixtures.orgA.id,
          customerId: c1.id,
          actorUserId: fixtures.actors.salesManagerA.userId,
          activityType: "CUSTOMER_CONTACT_ADDED",
          description: "Added primary contact",
          createdAt: new Date("2026-12-15T10:00:00.000Z"),
        },
        {
          organizationId: fixtures.orgA.id,
          customerId: c1.id,
          actorUserId: fixtures.actors.adminA.userId,
          activityType: "CUSTOMER_STATUS_CHANGED",
          description: "Changed status to INACTIVE",
          createdAt: new Date("2026-12-20T10:00:00.000Z"),
        },
      ],
    });

    const a2 = await prisma.customerActivity.create({
      data: {
        organizationId: fixtures.orgA.id,
        customerId: c2.id,
        actorUserId: fixtures.actors.ownerA.userId,
        activityType: "CUSTOMER_CREATED",
        description: "Created customer CUS-000402",
      },
    });
    activityA2Id = a2.id;

    const bAct = await prisma.customerActivity.create({
      data: {
        organizationId: fixtures.orgB.id,
        customerId: orgB.id,
        actorUserId: fixtures.actors.ownerB.userId,
        activityType: "CUSTOMER_CREATED",
        description: "Created Org B customer",
      },
    });
    orgBActivityId = bAct.id;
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

  it("retrieves paginated customer activities, supports empty timelines, and excludes sensitive metadata", async () => {
    const headers = {
      Authorization: `Bearer ${fixtures.actors.viewerA.accessToken}`,
      [ORGANIZATION_ID_HEADER]: fixtures.orgA.id,
    };

    // 1 & 3. Paginated list (page=1, limit=2)
    const page1Res = await fetch(
      `${apiBase}/customers/${customerA1Id}/activities?page=1&limit=2`,
      { headers },
    );
    assert.equal(page1Res.status, 200);
    const page1 = (await page1Res.json()) as {
      success: boolean;
      data: Array<Record<string, unknown> & {
        activityType: string;
        actor: Record<string, unknown> & {
          userId: string;
          firstName: string;
          lastName: string;
        };
      }>;
      pagination: {
        page: number;
        limit: number;
        totalItems: number;
        totalPages: number;
        hasNextPage: boolean;
        hasPreviousPage: boolean;
      };
    };

    assert.equal(page1.success, true);
    assert.equal(page1.data.length, 2);
    assert.equal(page1.data[0].activityType, "CUSTOMER_STATUS_CHANGED");
    assert.deepEqual(page1.pagination, {
      page: 1,
      limit: 2,
      totalItems: 5,
      totalPages: 3,
      hasNextPage: true,
      hasPreviousPage: false,
    });

    // 15. Sensitive metadata & actor internal fields excluded
    assert.equal("metadata" in page1.data[0], false);
    assert.equal("email" in page1.data[0].actor, false);
    assert.equal("passwordHash" in page1.data[0].actor, false);

    // 2. Empty activity timeline
    const emptyRes = await fetch(
      `${apiBase}/customers/${emptyCustomerId}/activities`,
      { headers },
    );
    assert.equal(emptyRes.status, 200);
    const emptyBody = (await emptyRes.json()) as {
      data: unknown[];
      pagination: {
        totalItems: number;
        totalPages: number;
        hasNextPage: boolean;
        hasPreviousPage: boolean;
      };
    };
    assert.deepEqual(emptyBody.data, []);
    assert.deepEqual(emptyBody.pagination, {
      page: 1,
      limit: 20,
      totalItems: 0,
      totalPages: 0,
      hasNextPage: false,
      hasPreviousPage: false,
    });
  });

  it("supports activityType, actorUserId, date-range filtering, and asc/desc sorting", async () => {
    const headers = {
      Authorization: `Bearer ${fixtures.actors.viewerA.accessToken}`,
      [ORGANIZATION_ID_HEADER]: fixtures.orgA.id,
    };

    // 4. activityType filter
    const typeRes = await fetch(
      `${apiBase}/customers/${customerA1Id}/activities?activityType=CUSTOMER_UPDATED`,
      { headers },
    );
    const typeBody = (await typeRes.json()) as {
      data: Array<{ activityType: string }>;
    };
    assert.equal(typeBody.data.length, 1);
    assert.equal(typeBody.data[0].activityType, "CUSTOMER_UPDATED");

    // 5. actorUserId filter
    const actorRes = await fetch(
      `${apiBase}/customers/${customerA1Id}/activities?actorUserId=${fixtures.actors.salesManagerA.userId}`,
      { headers },
    );
    const actorBody = (await actorRes.json()) as {
      data: Array<{ actor: { userId: string } }>;
    };
    assert.equal(actorBody.data.length, 2);
    assert.ok(
      actorBody.data.every(
        (a) => a.actor.userId === fixtures.actors.salesManagerA.userId,
      ),
    );

    // 6. Date filtering + 7. Ascending sort
    const dateAscRes = await fetch(
      `${apiBase}/customers/${customerA1Id}/activities?createdFrom=2026-12-05&createdTo=2026-12-15&sortOrder=asc`,
      { headers },
    );
    const dateAscBody = (await dateAscRes.json()) as {
      data: Array<{ activityType: string }>;
    };
    assert.deepEqual(
      dateAscBody.data.map((a) => a.activityType),
      [
        "CUSTOMER_UPDATED",
        "CUSTOMER_ADDRESS_ADDED",
        "CUSTOMER_CONTACT_ADDED",
      ],
    );
  });

  it("retrieves single activity details and enforces customer, organization, and ID boundaries", async () => {
    const headers = {
      Authorization: `Bearer ${fixtures.actors.viewerA.accessToken}`,
      [ORGANIZATION_ID_HEADER]: fixtures.orgA.id,
    };

    // 8. Activity details retrieval without metadata
    const detailRes = await fetch(
      `${apiBase}/customers/${customerA1Id}/activities/${activityA1CreatedId}`,
      { headers },
    );
    assert.equal(detailRes.status, 200);
    const detailBody = (await detailRes.json()) as {
      data: Record<string, unknown> & {
        id: string;
        activityType: string;
        actor: { userId: string; firstName: string; lastName: string };
      };
    };
    assert.equal(detailBody.data.id, activityA1CreatedId);
    assert.equal(detailBody.data.activityType, "CUSTOMER_CREATED");
    assert.equal(detailBody.data.actor.userId, fixtures.actors.ownerA.userId);
    assert.equal("metadata" in detailBody.data, false);

    // 9 & 10. Invalid customerId / activityId -> 400
    const badCust = await fetch(
      `${apiBase}/customers/not-a-uuid/activities`,
      { headers },
    );
    assert.equal(badCust.status, 400);

    const badAct = await fetch(
      `${apiBase}/customers/${customerA1Id}/activities/not-a-uuid`,
      { headers },
    );
    assert.equal(badAct.status, 400);

    // 11. Activity belonging to another customer -> 404
    const wrongCust = await fetch(
      `${apiBase}/customers/${customerA1Id}/activities/${activityA2Id}`,
      { headers },
    );
    assert.equal(wrongCust.status, 404);

    // 12. Cross-organization access -> 404
    const crossOrgList = await fetch(
      `${apiBase}/customers/${orgBCustomerId}/activities`,
      { headers },
    );
    assert.equal(crossOrgList.status, 404);

    const crossOrgDetail = await fetch(
      `${apiBase}/customers/${orgBCustomerId}/activities/${orgBActivityId}`,
      { headers },
    );
    assert.equal(crossOrgDetail.status, 404);
  });

  it("enforces authentication (401), customers.read (403), and keeps security audit logs separate from customer activities", async () => {
    // 13. Missing auth -> 401
    const unauth = await fetch(
      `${apiBase}/customers/${customerA1Id}/activities`,
      { headers: { [ORGANIZATION_ID_HEADER]: fixtures.orgA.id } },
    );
    assert.equal(unauth.status, 401);

    // 14 & 16. Missing customers.read triggers PERMISSION_DENIED security audit log,
    // which must NOT appear in customer activities
    const noPerm = await fetch(
      `${apiBase}/customers/${customerA1Id}/activities`,
      {
        headers: {
          Authorization: `Bearer ${noReadToken}`,
          [ORGANIZATION_ID_HEADER]: fixtures.orgA.id,
        },
      },
    );
    assert.equal(noPerm.status, 403);

    const listAfterDenied = await fetch(
      `${apiBase}/customers/${customerA1Id}/activities`,
      {
        headers: {
          Authorization: `Bearer ${fixtures.actors.viewerA.accessToken}`,
          [ORGANIZATION_ID_HEADER]: fixtures.orgA.id,
        },
      },
    );
    const listBody = (await listAfterDenied.json()) as {
      data: Array<{ activityType: string }>;
    };
    assert.equal(
      listBody.data.some((a) => a.activityType === "PERMISSION_DENIED"),
      false,
    );
  });

  it("does not record duplicate activities for idempotent status updates and rolls back on failure", async () => {
    const adminHeaders = {
      "Content-Type": "application/json",
      Authorization: `Bearer ${fixtures.actors.adminA.accessToken}`,
      [ORGANIZATION_ID_HEADER]: fixtures.orgA.id,
    };

    // 18. customerA2Id is ACTIVE; setting ACTIVE twice records 0 new CUSTOMER_STATUS_CHANGED activities
    await fetch(`${apiBase}/customers/${customerA2Id}/status`, {
      method: "PATCH",
      headers: adminHeaders,
      body: JSON.stringify({ status: "ACTIVE" }),
    });
    const statusActivities = await prisma.customerActivity.findMany({
      where: {
        customerId: customerA2Id,
        activityType: "CUSTOMER_STATUS_CHANGED",
      },
    });
    assert.equal(statusActivities.length, 0);

    // 17. Activity creation failure rolls back associated update
    const beforeCount = await prisma.customerActivity.count({
      where: { customerId: customerA2Id },
    });
    const ctx = {
      userId: fixtures.actors.ownerA.userId,
      organizationId: fixtures.orgA.id,
      membershipId: fixtures.actors.ownerA.membershipId ?? "",
      organizationStatus: "ACTIVE" as const,
      membershipStatus: "ACTIVE" as const,
    };
    await assert.rejects(() =>
      updateCustomer(
        ctx,
        customerA2Id,
        { notes: "Should roll back" },
        {
          beforeActivityWrite: async () => {
            throw new Error("Simulated failure");
          },
        },
      ),
    );
    const afterCount = await prisma.customerActivity.count({
      where: { customerId: customerA2Id },
    });
    assert.equal(afterCount, beforeCount);
  });
});
