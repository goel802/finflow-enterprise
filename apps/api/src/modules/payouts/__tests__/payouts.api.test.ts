import "../../../test/test-env.js";
import { after, before, describe, it } from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { app } from "../../../app.js";
import { prisma } from "../../../infrastructure/database/prisma.js";
import { ORGANIZATION_ID_HEADER } from "../../../middleware/organization-context.js";
import {
  createMultiTenantFixtures,
  startTestServer,
  type MultiTenantFixture,
} from "../../../test/fixtures/multi-tenant.fixture.js";

describe("Phase 8.4 — Individual Payout Management API Tests", () => {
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
    await prisma.payoutIdempotencyKey.deleteMany({
      where: { organizationId: { in: orgIds } },
    });
    await prisma.payoutActivity.deleteMany({
      where: { organizationId: { in: orgIds } },
    });
    await prisma.payoutStatusHistory.deleteMany({
      where: { organizationId: { in: orgIds } },
    });
    await prisma.payoutItem.deleteMany({
      where: { organizationId: { in: orgIds } },
    });
    await prisma.payout.deleteMany({
      where: { organizationId: { in: orgIds } },
    });
    await prisma.payoutBatch.deleteMany({
      where: { organizationId: { in: orgIds } },
    });
    await prisma.commissionAdjustment.deleteMany({
      where: { organizationId: { in: orgIds } },
    });
    await prisma.partnerCommission.deleteMany({
      where: { organizationId: { in: orgIds } },
    });
    await prisma.commissionPlan.deleteMany({
      where: { organizationId: { in: orgIds } },
    });
    await prisma.partnerBankAccount.deleteMany({
      where: { organizationId: { in: orgIds } },
    });
    await prisma.partner.deleteMany({
      where: { organizationId: { in: orgIds } },
    });
    await fixtures.cleanup();
  });

  function headers(token: string, orgId: string): Record<string, string> {
    return {
      "Content-Type": "application/json",
      Authorization: `Bearer ${token}`,
      [ORGANIZATION_ID_HEADER]: orgId,
    };
  }

  it("lists, searches, retrieves details (masked bank), paginates items, updates scheduledDate, and cancels one payout in a multi-partner batch", async () => {
    const partner1 = await prisma.partner.create({
      data: {
        organizationId: fixtures.orgA.id,
        partnerCode: "PRT-IND-P1",
        partnerType: "BUSINESS",
        businessName: "Alpha Channel Partners",
        status: "ACTIVE",
        verificationStatus: "VERIFIED",
      },
    });
    await prisma.partnerBankAccount.create({
      data: {
        organizationId: fixtures.orgA.id,
        partnerId: partner1.id,
        accountHolderName: "Alpha Channel Partners",
        bankName: "ICICI Bank",
        accountNumberEncrypted: "v1:iv:tag:DO_NOT_EXPOSE_CIPHER",
        accountNumberLast4: "8899",
        accountType: "CURRENT",
        isPrimary: true,
        verificationStatus: "VERIFIED",
      },
    });

    const partner2 = await prisma.partner.create({
      data: {
        organizationId: fixtures.orgA.id,
        partnerCode: "PRT-IND-P2",
        partnerType: "BUSINESS",
        businessName: "Beta Channel Partners",
        status: "ACTIVE",
        verificationStatus: "VERIFIED",
      },
    });

    const plan = await prisma.commissionPlan.create({
      data: {
        organizationId: fixtures.orgA.id,
        planCode: `PLN-IND-${randomUUID().slice(0, 6)}`,
        name: "Individual Payout Plan",
        status: "ACTIVE",
        effectiveFrom: new Date("2027-01-01T00:00:00.000Z"),
      },
    });

    const c1 = await prisma.partnerCommission.create({
      data: {
        organizationId: fixtures.orgA.id,
        partnerId: partner1.id,
        commissionPlanId: plan.id,
        commissionReference: "COM-IND-001",
        sourceType: "INVOICE",
        sourceReferenceId: "INV-IND-1",
        baseAmount: "10000.0000",
        commissionType: "FIXED_AMOUNT",
        commissionAmount: "1500.0000",
        currency: "INR",
        calculationSnapshot: { version: "1.0" },
        status: "APPROVED",
        approvedAt: new Date("2027-01-16T00:00:00.000Z"),
        earnedAt: new Date("2027-01-15T00:00:00.000Z"),
      },
    });
    const c2 = await prisma.partnerCommission.create({
      data: {
        organizationId: fixtures.orgA.id,
        partnerId: partner1.id,
        commissionPlanId: plan.id,
        commissionReference: "COM-IND-002",
        sourceType: "INVOICE",
        sourceReferenceId: "INV-IND-2",
        baseAmount: "10000.0000",
        commissionType: "FIXED_AMOUNT",
        commissionAmount: "500.0000",
        currency: "INR",
        calculationSnapshot: { version: "1.0" },
        status: "APPROVED",
        approvedAt: new Date("2027-01-16T00:00:00.000Z"),
        earnedAt: new Date("2027-01-15T00:00:00.000Z"),
      },
    });
    const c3 = await prisma.partnerCommission.create({
      data: {
        organizationId: fixtures.orgA.id,
        partnerId: partner2.id,
        commissionPlanId: plan.id,
        commissionReference: "COM-IND-003",
        sourceType: "INVOICE",
        sourceReferenceId: "INV-IND-3",
        baseAmount: "20000.0000",
        commissionType: "FIXED_AMOUNT",
        commissionAmount: "3000.0000",
        currency: "INR",
        calculationSnapshot: { version: "1.0" },
        status: "APPROVED",
        approvedAt: new Date("2027-01-16T00:00:00.000Z"),
        earnedAt: new Date("2027-01-15T00:00:00.000Z"),
      },
    });

    // Create 2-partner batch (total 5000.0000)
    const batchRes = await fetch(`${apiBase}/payouts/batches`, {
      method: "POST",
      headers: headers(fixtures.actors.ownerA.accessToken, fixtures.orgA.id),
      body: JSON.stringify({
        batchName: "Multi-Partner Individual Test",
        currency: "INR",
        commissionIds: [c1.id, c2.id, c3.id],
      }),
    });
    assert.equal(batchRes.status, 201);
    const batchBody = (await batchRes.json()) as {
      data: {
        id: string;
        payouts: Array<{ id: string; partner: { id: string } }>;
      };
    };
    const payout1Id = batchBody.data.payouts.find(
      (p) => p.partner.id === partner1.id,
    )!.id;
    const payout2Id = batchBody.data.payouts.find(
      (p) => p.partner.id === partner2.id,
    )!.id;

    // 1. Listing & search by partner name
    const listRes = await fetch(`${apiBase}/payouts?search=Alpha&minAmount=1000.00`, {
      headers: headers(fixtures.actors.viewerA.accessToken, fixtures.orgA.id),
    });
    assert.equal(listRes.status, 200);
    const listBody = (await listRes.json()) as {
      data: { items: Array<{ id: string; netAmount: string }> };
    };
    assert.equal(listBody.data.items.length, 1);
    assert.equal(listBody.data.items[0]!.id, payout1Id);
    assert.equal(listBody.data.items[0]!.netAmount, "2000.0000");

    // 2. Details with masked bank account & no encrypted ciphertext
    const detailsRes = await fetch(`${apiBase}/payouts/${payout1Id}`, {
      headers: headers(fixtures.actors.viewerA.accessToken, fixtures.orgA.id),
    });
    assert.equal(detailsRes.status, 200);
    const detailsText = await detailsRes.text();
    assert.equal(detailsText.includes("DO_NOT_EXPOSE_CIPHER"), false);
    assert.equal(detailsText.includes("accountNumberEncrypted"), false);
    const detailsBody = JSON.parse(detailsText) as {
      data: {
        partner: { maskedBankAccount: { accountNumberLast4: string } };
        financial: { commissionItemCount: number; payableAmount: string };
      };
    };
    assert.equal(detailsBody.data.partner.maskedBankAccount.accountNumberLast4, "8899");
    assert.equal(detailsBody.data.financial.commissionItemCount, 2);
    assert.equal(detailsBody.data.financial.payableAmount, "2000.0000");

    // 3. Payout items pagination
    const itemsRes = await fetch(`${apiBase}/payouts/${payout1Id}/items?page=1&limit=1`, {
      headers: headers(fixtures.actors.viewerA.accessToken, fixtures.orgA.id),
    });
    assert.equal(itemsRes.status, 200);
    const itemsBody = (await itemsRes.json()) as {
      data: { items: unknown[]; pagination: { total: number; hasNextPage: boolean } };
    };
    assert.equal(itemsBody.data.items.length, 1);
    assert.equal(itemsBody.data.pagination.total, 2);
    assert.equal(itemsBody.data.pagination.hasNextPage, true);

    // 4. Permitted update (scheduledDate) + protected field rejection
    const patchRes = await fetch(`${apiBase}/payouts/${payout1Id}`, {
      method: "PATCH",
      headers: headers(fixtures.actors.ownerA.accessToken, fixtures.orgA.id),
      body: JSON.stringify({ scheduledDate: "2027-02-15T00:00:00.000Z" }),
    });
    assert.equal(patchRes.status, 200);

    const tamperRes = await fetch(`${apiBase}/payouts/${payout1Id}`, {
      method: "PATCH",
      headers: headers(fixtures.actors.ownerA.accessToken, fixtures.orgA.id),
      body: JSON.stringify({ netAmount: "99999.00" }),
    });
    assert.equal(tamperRes.status, 400);

    // 5. Cancel payout1 -> releases c1/c2 (isActive: false), updates batch totals to 3000.0000, leaves batch DRAFT & payout2 PENDING_REVIEW
    const cancelRes = await fetch(`${apiBase}/payouts/${payout1Id}/cancel`, {
      method: "POST",
      headers: headers(fixtures.actors.ownerA.accessToken, fixtures.orgA.id),
      body: JSON.stringify({ reason: "Partner requested hold" }),
    });
    assert.equal(cancelRes.status, 200);
    const cancelBody = (await cancelRes.json()) as {
      data: { status: string; batch: { status: string } };
    };
    assert.equal(cancelBody.data.status, "CANCELLED");
    assert.equal(cancelBody.data.batch.status, "DRAFT");

    const updatedBatch = await prisma.payoutBatch.findUniqueOrThrow({
      where: { id: batchBody.data.id },
    });
    assert.equal(updatedBatch.totalAmount.toFixed(4), "3000.0000");
    assert.equal(updatedBatch.totalPayouts, 1);

    const payout2 = await prisma.payout.findUniqueOrThrow({
      where: { id: payout2Id },
    });
    assert.equal(payout2.status, "PENDING_REVIEW");

    // 6. Lifecycle cancellation guards (PROCESSING, COMPLETED) & RBAC / cross-tenant checks
    await prisma.payout.update({
      where: { id: payout2Id },
      data: { status: "PROCESSING" },
    });
    assert.equal(
      (
        await fetch(`${apiBase}/payouts/${payout2Id}/cancel`, {
          method: "POST",
          headers: headers(fixtures.actors.ownerA.accessToken, fixtures.orgA.id),
          body: JSON.stringify({ reason: "Too late" }),
        })
      ).status,
      409,
    );

    await prisma.payout.update({
      where: { id: payout2Id },
      data: { status: "COMPLETED" },
    });
    assert.equal(
      (
        await fetch(`${apiBase}/payouts/${payout2Id}/cancel`, {
          method: "POST",
          headers: headers(fixtures.actors.ownerA.accessToken, fixtures.orgA.id),
          body: JSON.stringify({ reason: "Already paid" }),
        })
      ).status,
      409,
    );

    // Viewer cannot cancel -> 403
    assert.equal(
      (
        await fetch(`${apiBase}/payouts/${payout2Id}/cancel`, {
          method: "POST",
          headers: headers(fixtures.actors.viewerA.accessToken, fixtures.orgA.id),
          body: JSON.stringify({ reason: "Viewer denied" }),
        })
      ).status,
      403,
    );

    // Cross-tenant OrgB cannot read payout or items -> 404
    assert.equal(
      (
        await fetch(`${apiBase}/payouts/${payout1Id}`, {
          headers: headers(fixtures.actors.ownerB.accessToken, fixtures.orgB.id),
        })
      ).status,
      404,
    );
    assert.equal(
      (
        await fetch(`${apiBase}/payouts/${payout1Id}/items`, {
          headers: headers(fixtures.actors.ownerB.accessToken, fixtures.orgB.id),
        })
      ).status,
      404,
    );

    // Unauthenticated -> 401
    assert.equal((await fetch(`${apiBase}/payouts`)).status, 401);
  });
});
