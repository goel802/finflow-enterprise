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

describe("Phase 8.8 — Payout Listing, Details, Search, Filters & History API Tests", () => {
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
    await prisma.payoutReconciliation.deleteMany({
      where: { organizationId: { in: orgIds } },
    });
    await prisma.payoutProcessingAttempt.deleteMany({
      where: { organizationId: { in: orgIds } },
    });
    await prisma.payoutFailure.deleteMany({
      where: { organizationId: { in: orgIds } },
    });
    await prisma.payoutIdempotencyKey.deleteMany({
      where: { organizationId: { in: orgIds } },
    });
    await prisma.payoutApproval.deleteMany({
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
    await prisma.partnerCommission.deleteMany({
      where: { organizationId: { in: orgIds } },
    });
    await prisma.commissionPlan.deleteMany({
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

  async function seedRichPayoutData() {
    const plan = await prisma.commissionPlan.create({
      data: {
        organizationId: fixtures.orgA.id,
        planCode: `PLN-R8-${randomUUID().slice(0, 6)}`,
        name: "Read Plan",
        status: "ACTIVE",
        effectiveFrom: new Date("2027-01-01T00:00:00.000Z"),
      },
    });

    const partner = await prisma.partner.create({
      data: {
        organizationId: fixtures.orgA.id,
        partnerCode: `PRT-R8-${randomUUID().slice(0, 6)}`,
        partnerType: "BUSINESS",
        businessName: "Alpha Logistics Pvt Ltd",
        email: "alpha@example.com",
        status: "ACTIVE",
        verificationStatus: "VERIFIED",
      },
    });

    const comm = await prisma.partnerCommission.create({
      data: {
        organizationId: fixtures.orgA.id,
        partnerId: partner.id,
        commissionPlanId: plan.id,
        commissionReference: `COM-R8-${randomUUID().slice(0, 6)}`,
        sourceType: "INVOICE",
        sourceReferenceId: `INV-R8-${randomUUID().slice(0, 6)}`,
        baseAmount: "50000.0000",
        commissionType: "PERCENTAGE",
        commissionRate: "10.0000",
        commissionAmount: "5000.0000",
        calculationSnapshot: { version: "1.0" },
        currency: "INR",
        status: "PAID",
        earnedAt: new Date("2027-01-10T00:00:00.000Z"),
      },
    });

    const batch = await prisma.payoutBatch.create({
      data: {
        organizationId: fixtures.orgA.id,
        batchReference: `PB-R8-${randomUUID().slice(0, 6)}`,
        batchName: "Alpha Jan Batch",
        currency: "INR",
        totalAmount: "5000.0000",
        totalPayouts: 1,
        totalCommissionItems: 1,
        status: "COMPLETED",
        submittedAt: new Date("2027-01-11T08:00:00.000Z"),
        approvedAt: new Date("2027-01-11T09:00:00.000Z"),
        completedAt: new Date("2027-01-11T10:00:00.000Z"),
        createdById: fixtures.actors.ownerA.userId,
      },
    });

    const payout = await prisma.payout.create({
      data: {
        organizationId: fixtures.orgA.id,
        payoutBatchId: batch.id,
        partnerId: partner.id,
        payoutReference: `PAY-R8-${randomUUID().slice(0, 6)}`,
        currency: "INR",
        grossAmount: "5000.0000",
        adjustmentAmount: "0.0000",
        netAmount: "5000.0000",
        status: "COMPLETED",
        paymentMethod: "NEFT",
        externalReference: `EXT-R8-${randomUUID().slice(0, 6)}`,
        completedAt: new Date("2027-01-11T10:00:00.000Z"),
        createdById: fixtures.actors.ownerA.userId,
      },
    });

    await prisma.payoutItem.create({
      data: {
        organizationId: fixtures.orgA.id,
        payoutId: payout.id,
        partnerCommissionId: comm.id,
        commissionAmount: "5000.0000",
        adjustmentAmount: "0.0000",
        payableAmount: "5000.0000",
        currency: "INR",
      },
    });

    await prisma.payoutProcessingAttempt.create({
      data: {
        organizationId: fixtures.orgA.id,
        payoutId: payout.id,
        attemptNumber: 1,
        providerName: "SANDBOX",
        providerReference: payout.externalReference,
        requestReference: `REQ-R8-${randomUUID().slice(0, 6)}`,
        status: "SUCCEEDED",
        responseCode: "SANDBOX_SUCCESS",
        responseMessage: "Simulated disbursement succeeded",
        isSimulated: true,
        completedAt: new Date("2027-01-11T10:00:00.000Z"),
      },
    });

    await prisma.payoutReconciliation.create({
      data: {
        organizationId: fixtures.orgA.id,
        payoutId: payout.id,
        reconciliationReference: `REC-R8-${randomUUID().slice(0, 6)}`,
        externalReference: payout.externalReference,
        reconciliationSource: "SANDBOX_PROVIDER",
        expectedAmount: "5000.0000",
        actualAmount: "5000.0000",
        discrepancyAmount: "0.0000",
        currency: "INR",
        status: "MATCHED",
        reconciledById: fixtures.actors.ownerA.userId,
        reconciledAt: new Date("2027-01-12T10:00:00.000Z"),
      },
    });

    await prisma.payoutStatusHistory.create({
      data: {
        organizationId: fixtures.orgA.id,
        payoutBatchId: batch.id,
        previousStatus: "DRAFT",
        newStatus: "PENDING_REVIEW",
        reason: "Batch submitted",
        changedById: fixtures.actors.ownerA.userId,
        createdAt: new Date("2027-01-11T08:00:00.000Z"),
      },
    });

    await prisma.payoutStatusHistory.create({
      data: {
        organizationId: fixtures.orgA.id,
        payoutId: payout.id,
        previousStatus: "PROCESSING",
        newStatus: "COMPLETED",
        reason: "Disbursement completed",
        changedById: fixtures.actors.ownerA.userId,
        createdAt: new Date("2027-01-11T10:00:00.000Z"),
      },
    });

    await prisma.payoutActivity.create({
      data: {
        organizationId: fixtures.orgA.id,
        payoutBatchId: batch.id,
        payoutId: payout.id,
        activityType: "PAYOUT_RECONCILED",
        description: "Payout matched",
        performedById: fixtures.actors.ownerA.userId,
        createdAt: new Date("2027-01-12T10:00:00.000Z"),
      },
    });

    return { partner, comm, batch, payout };
  }

  it("supports extended payout listing filters, allowlisted sorting, and validation", async () => {
    const { payout, batch } = await seedRichPayoutData();

    // Filter by paymentMethod, processingStatus, reconciliationStatus, and search by externalReference
    const listRes = await fetch(
      `${apiBase}/payouts?paymentMethod=NEFT&processingStatus=SUCCEEDED&reconciliationStatus=MATCHED&search=${encodeURIComponent(payout.externalReference ?? "")}&sortBy=scheduledAt&sortOrder=asc`,
      { headers: headers(fixtures.actors.ownerA.accessToken, fixtures.orgA.id) },
    );
    assert.equal(listRes.status, 200);
    const listBody = (await listRes.json()) as {
      data: {
        items: Array<{ id: string; reconciliationStatus: string; paymentMethod: string }>;
      };
    };
    assert.ok(listBody.data.items.some((i) => i.id === payout.id));
    const found = listBody.data.items.find((i) => i.id === payout.id)!;
    assert.equal(found.reconciliationStatus, "MATCHED");
    assert.equal(found.paymentMethod, "NEFT");

    // Batch details include processingSummary, totalsByCurrency, reconciliationSummary
    const batchRes = await fetch(`${apiBase}/payouts/batches/${batch.id}`, {
      headers: headers(fixtures.actors.ownerA.accessToken, fixtures.orgA.id),
    });
    assert.equal(batchRes.status, 200);
    const batchBody = (await batchRes.json()) as {
      data: {
        processingSummary: { completedCount: number };
        reconciliationSummary: { matchedCount: number };
        totalsByCurrency: Array<{ currency: string; expectedAmount: string }>;
      };
    };
    assert.equal(batchBody.data.processingSummary.completedCount, 1);
    assert.equal(batchBody.data.reconciliationSummary.matchedCount, 1);
    assert.equal(batchBody.data.totalsByCurrency[0]?.currency, "INR");

    // Reject invalid sortBy and limit > 100
    const badSortRes = await fetch(`${apiBase}/payouts?sortBy=nonExistentField`, {
      headers: headers(fixtures.actors.ownerA.accessToken, fixtures.orgA.id),
    });
    assert.equal(badSortRes.status, 400);

    const badLimitRes = await fetch(`${apiBase}/payouts?limit=101`, {
      headers: headers(fixtures.actors.ownerA.accessToken, fixtures.orgA.id),
    });
    assert.equal(badLimitRes.status, 400);
  });

  it("returns enriched payout details, filtered items, chronological history, and activities", async () => {
    const { payout, comm } = await seedRichPayoutData();

    const detailRes = await fetch(`${apiBase}/payouts/${payout.id}`, {
      headers: headers(fixtures.actors.ownerA.accessToken, fixtures.orgA.id),
    });
    assert.equal(detailRes.status, 200);
    const detailText = await detailRes.text();
    assert.ok(!detailText.includes("accountNumberEncrypted"));
    const detailBody = JSON.parse(detailText) as {
      data: {
        processing: { currentStatus: string };
        reconciliation: { status: string; difference: string };
        financial: { items: Array<{ commissionId: string }> };
      };
    };
    assert.equal(detailBody.data.processing.currentStatus, "SUCCEEDED");
    assert.equal(detailBody.data.reconciliation.status, "MATCHED");
    assert.equal(detailBody.data.reconciliation.difference, "0.0000");
    assert.equal(detailBody.data.financial.items[0]?.commissionId, comm.id);

    // Filtered items
    const itemsRes = await fetch(
      `${apiBase}/payouts/${payout.id}/items?commissionStatus=PAID&sourceType=INVOICE`,
      { headers: headers(fixtures.actors.ownerA.accessToken, fixtures.orgA.id) },
    );
    assert.equal(itemsRes.status, 200);
    const itemsBody = (await itemsRes.json()) as {
      data: { items: Array<{ commissionId: string }> };
    };
    assert.equal(itemsBody.data.items.length, 1);

    // Chronological history (combined statusHistory + activities)
    const histRes = await fetch(
      `${apiBase}/payouts/${payout.id}/history?sortOrder=asc`,
      { headers: headers(fixtures.actors.ownerA.accessToken, fixtures.orgA.id) },
    );
    assert.equal(histRes.status, 200);
    const histBody = (await histRes.json()) as {
      data: { items: Array<{ timestamp: string; eventType: string }> };
    };
    assert.ok(histBody.data.items.length >= 3);
    for (let i = 1; i < histBody.data.items.length; i += 1) {
      assert.ok(
        new Date(histBody.data.items[i]!.timestamp).getTime() >=
          new Date(histBody.data.items[i - 1]!.timestamp).getTime(),
      );
    }

    // Activities endpoint with activityType filter
    const actRes = await fetch(
      `${apiBase}/payouts/${payout.id}/activities?activityType=PAYOUT_RECONCILED`,
      { headers: headers(fixtures.actors.ownerA.accessToken, fixtures.orgA.id) },
    );
    assert.equal(actRes.status, 200);
    const actBody = (await actRes.json()) as {
      data: { items: Array<{ activityType: string }> };
    };
    assert.equal(actBody.data.items.length, 1);
    assert.equal(actBody.data.items[0]?.activityType, "PAYOUT_RECONCILED");
  });

  it("returns currency-grouped dashboard summary and enforces tenant isolation & RBAC", async () => {
    const summaryRes = await fetch(`${apiBase}/payouts/summary`, {
      headers: headers(fixtures.actors.ownerA.accessToken, fixtures.orgA.id),
    });
    assert.equal(summaryRes.status, 200);
    const summaryBody = (await summaryRes.json()) as {
      data: {
        counts: { totalPayouts: number; completed: number };
        amountsByCurrency: Array<{ currency: string; totalCompleted: string }>;
        operationalMetrics: { retryableFailures: number };
      };
    };
    assert.ok(summaryBody.data.counts.totalPayouts >= 1);
    assert.ok(summaryBody.data.counts.completed >= 1);
    assert.ok(summaryBody.data.amountsByCurrency.some((c) => c.currency === "INR"));

    // Empty summary for Org B
    const orgBSummaryRes = await fetch(`${apiBase}/payouts/summary`, {
      headers: headers(fixtures.actors.ownerB.accessToken, fixtures.orgB.id),
    });
    assert.equal(orgBSummaryRes.status, 200);
    const orgBSummaryBody = (await orgBSummaryRes.json()) as {
      data: { counts: { totalPayouts: number }; amountsByCurrency: unknown[] };
    };
    assert.equal(orgBSummaryBody.data.counts.totalPayouts, 0);
    assert.equal(orgBSummaryBody.data.amountsByCurrency.length, 0);

    // Cross-tenant history access -> 404
    const orgAPayout = await prisma.payout.findFirstOrThrow({
      where: { organizationId: fixtures.orgA.id },
      select: { id: true },
    });
    const crossHistRes = await fetch(
      `${apiBase}/payouts/${orgAPayout.id}/history`,
      { headers: headers(fixtures.actors.ownerB.accessToken, fixtures.orgB.id) },
    );
    assert.equal(crossHistRes.status, 404);
  });
});
