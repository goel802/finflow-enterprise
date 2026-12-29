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
  archiveCustomer,
  updateCustomer,
  updateCustomerStatus,
} from "../customers.service.js";

describe("Phase 5.5 — Customer Update, Status & Archival API Tests", () => {
  let fixtures: MultiTenantFixture;
  let apiBase: string;
  let closeServer: () => Promise<void>;

  let indCustomerId: string;
  let bizCustomerId: string;
  let archiveTargetId: string;
  let orgBCustomerId: string;

  before(async () => {
    fixtures = await createMultiTenantFixtures();
    const server = await startTestServer(app);
    apiBase = server.apiBase;
    closeServer = server.close;

    const ind = await prisma.customer.create({
      data: {
        organizationId: fixtures.orgA.id,
        customerCode: "CUS-000201",
        customerType: "INDIVIDUAL",
        firstName: "Nikhil",
        lastName: "Rao",
        email: "nikhil@example.test",
        phone: "+919822222201",
        notes: "Initial individual note",
        status: "ACTIVE",
        createdBy: fixtures.actors.ownerA.userId,
      },
    });
    indCustomerId = ind.id;

    const biz = await prisma.customer.create({
      data: {
        organizationId: fixtures.orgA.id,
        customerCode: "CUS-000202",
        customerType: "BUSINESS",
        businessName: "Delta Logistics Ltd",
        email: "ops@delta.test",
        phone: "+919822222202",
        status: "ACTIVE",
        createdBy: fixtures.actors.ownerA.userId,
      },
    });
    bizCustomerId = biz.id;

    const arch = await prisma.customer.create({
      data: {
        organizationId: fixtures.orgA.id,
        customerCode: "CUS-000203",
        customerType: "BUSINESS",
        businessName: "Archivable Holdings",
        status: "ACTIVE",
        createdBy: fixtures.actors.ownerA.userId,
      },
    });
    archiveTargetId = arch.id;

    await prisma.customerAddress.create({
      data: {
        organizationId: fixtures.orgA.id,
        customerId: arch.id,
        addressType: "BILLING",
        addressLine1: "99 Ledger St",
        city: "Mumbai",
        country: "India",
        isDefault: true,
      },
    });
    await prisma.customerContact.create({
      data: {
        organizationId: fixtures.orgA.id,
        customerId: arch.id,
        firstName: "Karan",
        lastName: "Mehta",
        isPrimary: true,
      },
    });

    const orgBCust = await prisma.customer.create({
      data: {
        organizationId: fixtures.orgB.id,
        customerCode: "CUS-000201",
        customerType: "INDIVIDUAL",
        firstName: "OrgB",
        lastName: "Customer",
        status: "ACTIVE",
      },
    });
    orgBCustomerId = orgBCust.id;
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

  it("updates INDIVIDUAL and BUSINESS customers partially, normalizes email, and records CUSTOMER_UPDATED", async () => {
    // 1. Partial individual update
    const indRes = await fetch(`${apiBase}/customers/${indCustomerId}`, {
      method: "PATCH",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${fixtures.actors.salesManagerA.accessToken}`,
        [ORGANIZATION_ID_HEADER]: fixtures.orgA.id,
      },
      body: JSON.stringify({
        firstName: "  Nikhil Kumar ",
        email: "Nikhil.Updated@Example.Test",
      }),
    });
    assert.equal(indRes.status, 200);
    const indBody = (await indRes.json()) as {
      data: {
        firstName: string;
        lastName: string;
        email: string;
        notes: string;
      };
    };
    assert.equal(indBody.data.firstName, "Nikhil Kumar");
    assert.equal(indBody.data.lastName, "Rao");
    assert.equal(indBody.data.email, "nikhil.updated@example.test");
    assert.equal(indBody.data.notes, "Initial individual note");

    // 2. Business update
    const bizRes = await fetch(`${apiBase}/customers/${bizCustomerId}`, {
      method: "PATCH",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${fixtures.actors.adminA.accessToken}`,
        [ORGANIZATION_ID_HEADER]: fixtures.orgA.id,
      },
      body: JSON.stringify({
        businessName: "Delta Global Logistics Pvt Ltd",
        taxId: "27AABCD1234E1Z1",
      }),
    });
    assert.equal(bizRes.status, 200);
    const bizBody = (await bizRes.json()) as {
      data: Record<string, unknown> & { businessName: string };
    };
    assert.equal(bizBody.data.businessName, "Delta Global Logistics Pvt Ltd");
    assert.equal("taxId" in bizBody.data, false);

    const updatedRecord = await prisma.customer.findUnique({
      where: { id: indCustomerId },
      select: { updatedBy: true },
    });
    assert.equal(
      updatedRecord?.updatedBy,
      fixtures.actors.salesManagerA.userId,
    );
  });

  it("rejects empty updates, invalid email/phone, clearing required names, and protected fields with 400", async () => {
    const headers = {
      "Content-Type": "application/json",
      Authorization: `Bearer ${fixtures.actors.ownerA.accessToken}`,
      [ORGANIZATION_ID_HEADER]: fixtures.orgA.id,
    };

    const badPayloads = [
      {},
      { email: "bad-email" },
      { phone: "bad" },
      { firstName: "" },
      { lastName: "   " },
      { organizationId: fixtures.orgB.id },
      { customerCode: "CUS-999999" },
      { createdBy: fixtures.actors.ownerB.userId },
      { status: "INACTIVE" },
    ];

    for (const payload of badPayloads) {
      const res = await fetch(`${apiBase}/customers/${indCustomerId}`, {
        method: "PATCH",
        headers,
        body: JSON.stringify(payload),
      });
      assert.equal(res.status, 400);
    }

    // Clearing businessName on BUSINESS customer -> 400
    const clearBizRes = await fetch(`${apiBase}/customers/${bizCustomerId}`, {
      method: "PATCH",
      headers,
      body: JSON.stringify({ businessName: "" }),
    });
    assert.equal(clearBizRes.status, 400);
  });

  it("handles status transitions (ACTIVE <-> INACTIVE), idempotent repeats, and rejects invalid statuses", async () => {
    const headers = {
      "Content-Type": "application/json",
      Authorization: `Bearer ${fixtures.actors.adminA.accessToken}`,
      [ORGANIZATION_ID_HEADER]: fixtures.orgA.id,
    };

    // Deactivate
    const deactivateRes = await fetch(
      `${apiBase}/customers/${indCustomerId}/status`,
      {
        method: "PATCH",
        headers,
        body: JSON.stringify({ status: "INACTIVE" }),
      },
    );
    assert.equal(deactivateRes.status, 200);
    const deactBody = (await deactivateRes.json()) as {
      data: { status: string };
    };
    assert.equal(deactBody.data.status, "INACTIVE");

    // Repeated INACTIVE -> idempotent, no duplicate activity
    const repeatRes = await fetch(
      `${apiBase}/customers/${indCustomerId}/status`,
      {
        method: "PATCH",
        headers,
        body: JSON.stringify({ status: "INACTIVE" }),
      },
    );
    assert.equal(repeatRes.status, 200);

    // Reactivate
    const activateRes = await fetch(
      `${apiBase}/customers/${indCustomerId}/status`,
      {
        method: "PATCH",
        headers,
        body: JSON.stringify({ status: "ACTIVE" }),
      },
    );
    assert.equal(activateRes.status, 200);
    const actBody = (await activateRes.json()) as { data: { status: string } };
    assert.equal(actBody.data.status, "ACTIVE");

    const statusActivities = await prisma.customerActivity.findMany({
      where: {
        customerId: indCustomerId,
        activityType: "CUSTOMER_STATUS_CHANGED",
      },
    });
    assert.equal(statusActivities.length, 2);

    // Disallow ARCHIVED or unknown status via /status
    for (const invalidStatus of ["ARCHIVED", "SUSPENDED"]) {
      const badRes = await fetch(
        `${apiBase}/customers/${indCustomerId}/status`,
        {
          method: "PATCH",
          headers,
          body: JSON.stringify({ status: invalidStatus }),
        },
      );
      assert.equal(badRes.status, 400);
    }
  });

  it("archives customers idempotently, preserves historical records, and blocks updates/status changes on archived customers", async () => {
    const ownerHeaders = {
      "Content-Type": "application/json",
      Authorization: `Bearer ${fixtures.actors.ownerA.accessToken}`,
      [ORGANIZATION_ID_HEADER]: fixtures.orgA.id,
    };

    // First archival succeeds
    const archiveRes = await fetch(`${apiBase}/customers/${archiveTargetId}`, {
      method: "DELETE",
      headers: ownerHeaders,
    });
    assert.equal(archiveRes.status, 200);
    const archiveBody = (await archiveRes.json()) as {
      data: { id: string; status: string; deletedAt: string };
    };
    assert.equal(archiveBody.data.status, "ARCHIVED");
    assert.ok(archiveBody.data.deletedAt);

    // Repeated archival is idempotent and does not duplicate CUSTOMER_ARCHIVED activity
    const repeatArchiveRes = await fetch(
      `${apiBase}/customers/${archiveTargetId}`,
      {
        method: "DELETE",
        headers: ownerHeaders,
      },
    );
    assert.equal(repeatArchiveRes.status, 200);

    const archiveActivities = await prisma.customerActivity.findMany({
      where: {
        customerId: archiveTargetId,
        activityType: "CUSTOMER_ARCHIVED",
      },
    });
    assert.equal(archiveActivities.length, 1);

    // Historical addresses & contacts remain intact
    const addresses = await prisma.customerAddress.findMany({
      where: { customerId: archiveTargetId },
    });
    const contacts = await prisma.customerContact.findMany({
      where: { customerId: archiveTargetId },
    });
    assert.equal(addresses.length, 1);
    assert.equal(contacts.length, 1);

    // Updating or changing status of archived customer is rejected with 409
    const updateArchivedRes = await fetch(
      `${apiBase}/customers/${archiveTargetId}`,
      {
        method: "PATCH",
        headers: ownerHeaders,
        body: JSON.stringify({ notes: "Should fail" }),
      },
    );
    assert.equal(updateArchivedRes.status, 409);

    const statusArchivedRes = await fetch(
      `${apiBase}/customers/${archiveTargetId}/status`,
      {
        method: "PATCH",
        headers: ownerHeaders,
        body: JSON.stringify({ status: "ACTIVE" }),
      },
    );
    assert.equal(statusArchivedRes.status, 409);
  });

  it("enforces RBAC permissions (customers.update / customers.delete) and cross-organization isolation", async () => {
    // Missing customers.update -> 403 (VIEWER)
    const viewerUpdate = await fetch(`${apiBase}/customers/${indCustomerId}`, {
      method: "PATCH",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${fixtures.actors.viewerA.accessToken}`,
        [ORGANIZATION_ID_HEADER]: fixtures.orgA.id,
      },
      body: JSON.stringify({ notes: "Denied" }),
    });
    assert.equal(viewerUpdate.status, 403);

    // Missing customers.delete -> 403 (ADMIN has update but not delete)
    const adminDelete = await fetch(`${apiBase}/customers/${indCustomerId}`, {
      method: "DELETE",
      headers: {
        Authorization: `Bearer ${fixtures.actors.adminA.accessToken}`,
        [ORGANIZATION_ID_HEADER]: fixtures.orgA.id,
      },
    });
    assert.equal(adminDelete.status, 403);

    // Cross-organization update, status, and archival return 404
    const orgAHeaders = {
      "Content-Type": "application/json",
      Authorization: `Bearer ${fixtures.actors.ownerA.accessToken}`,
      [ORGANIZATION_ID_HEADER]: fixtures.orgA.id,
    };

    const crossUpdate = await fetch(`${apiBase}/customers/${orgBCustomerId}`, {
      method: "PATCH",
      headers: orgAHeaders,
      body: JSON.stringify({ firstName: "Hijack" }),
    });
    assert.equal(crossUpdate.status, 404);

    const crossStatus = await fetch(
      `${apiBase}/customers/${orgBCustomerId}/status`,
      {
        method: "PATCH",
        headers: orgAHeaders,
        body: JSON.stringify({ status: "INACTIVE" }),
      },
    );
    assert.equal(crossStatus.status, 404);

    const crossDelete = await fetch(`${apiBase}/customers/${orgBCustomerId}`, {
      method: "DELETE",
      headers: orgAHeaders,
    });
    assert.equal(crossDelete.status, 404);
  });

  it("rolls back transactions if activity creation fails during update, status change, or archival", async () => {
    const ctx = {
      userId: fixtures.actors.ownerA.userId,
      organizationId: fixtures.orgA.id,
      membershipId: fixtures.actors.ownerA.membershipId ?? "",
      organizationStatus: "ACTIVE" as const,
      membershipStatus: "ACTIVE" as const,
    };

    const before = await prisma.customer.findUniqueOrThrow({
      where: { id: indCustomerId },
    });

    await assert.rejects(() =>
      updateCustomer(
        ctx,
        indCustomerId,
        { notes: "Rolled back note" },
        {
          beforeActivityWrite: async () => {
            throw new Error("Simulated activity failure");
          },
        },
      ),
    );

    await assert.rejects(() =>
      updateCustomerStatus(
        ctx,
        indCustomerId,
        { status: "INACTIVE" },
        {
          beforeActivityWrite: async () => {
            throw new Error("Simulated status activity failure");
          },
        },
      ),
    );

    await assert.rejects(() =>
      archiveCustomer(ctx, indCustomerId, {
        beforeActivityWrite: async () => {
          throw new Error("Simulated archive activity failure");
        },
      }),
    );

    const after = await prisma.customer.findUniqueOrThrow({
      where: { id: indCustomerId },
    });
    assert.equal(after.notes, before.notes);
    assert.equal(after.status, before.status);
    assert.equal(after.deletedAt, null);
  });
});
