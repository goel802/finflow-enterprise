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

describe("Phase 8.9 — Payout End-to-End Lifecycle, RBAC, Tenant Isolation & Concurrency", () => {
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

  async function seedApprovedCommissions(
    orgId: string,
    currency: string,
    amounts: string[],
  ) {
    const plan = await prisma.commissionPlan.create({
      data: {
        organizationId: orgId,
        planCode: `PLN-E2E-${randomUUID().slice(0, 6)}`,
        name: "E2E Plan",
        status: "ACTIVE",
        effectiveFrom: new Date("2027-01-01T00:00:00.000Z"),
      },
    });

    const partner = await prisma.partner.create({
      data: {
        organizationId: orgId,
        partnerCode: `PRT-E2E-${randomUUID().slice(0, 6)}`,
        partnerType: "BUSINESS",
        businessName: `E2E Partner ${randomUUID().slice(0, 4)}`,
        status: "ACTIVE",
        verificationStatus: "VERIFIED",
      },
    });

    const commissionIds: string[] = [];
    for (const amt of amounts) {
      const comm = await prisma.partnerCommission.create({
        data: {
          organizationId: orgId,
          partnerId: partner.id,
          commissionPlanId: plan.id,
          commissionReference: `COM-E2E-${randomUUID().slice(0, 6)}`,
          sourceType: "INVOICE",
          sourceReferenceId: `INV-E2E-${randomUUID().slice(0, 6)}`,
          baseAmount: "100000.0000",
          commissionType: "FIXED_AMOUNT",
          commissionAmount: amt,
          calculationSnapshot: { version: "1.0" },
          currency,
          status: "APPROVED",
          earnedAt: new Date("2027-01-10T00:00:00.000Z"),
          approvedAt: new Date("2027-01-11T00:00:00.000Z"),
        },
      });
      commissionIds.push(comm.id);
    }

    return { plan, partner, commissionIds };
  }

  it("executes full E2E payout lifecycle (eligibility -> batch -> submit -> approve -> sandbox process -> reconcile -> history)", async () => {
    const a1 = await seedApprovedCommissions(fixtures.orgA.id, "INR", [
      "1250.2500",
      "749.7500",
    ]);
    const a2 = await seedApprovedCommissions(fixtures.orgA.id, "INR", [
      "3000.0000",
    ]);
    const allCommIds = [...a1.commissionIds, ...a2.commissionIds];

    // Stage 1: Eligibility preview
    const previewRes = await fetch(`${apiBase}/payouts/eligibility/preview`, {
      method: "POST",
      headers: headers(fixtures.actors.financeExecutiveA.accessToken, fixtures.orgA.id),
      body: JSON.stringify({ commissionIds: allCommIds }),
    });
    assert.equal(previewRes.status, 200);

    // Stage 2: Create batch (Finance Executive)
    const createRes = await fetch(`${apiBase}/payouts/batches`, {
      method: "POST",
      headers: headers(fixtures.actors.financeExecutiveA.accessToken, fixtures.orgA.id),
      body: JSON.stringify({
        batchName: "E2E Lifecycle Batch",
        currency: "INR",
        commissionIds: allCommIds,
      }),
    });
    assert.equal(createRes.status, 201);
    const createdBatch = (await createRes.json()) as {
      data: {
        id: string;
        totalAmount: string;
        payouts: Array<{ id: string; netAmount: string }>;
      };
    };
    assert.equal(createdBatch.data.totalAmount, "5000.0000");
    assert.equal(createdBatch.data.payouts.length, 2);

    const batchId = createdBatch.data.id;
    const payoutId = createdBatch.data.payouts[0]!.id;

    // Stage 4: Submit -> Approve (Finance Manager)
    const subRes = await fetch(`${apiBase}/payouts/batches/${batchId}/submit`, {
      method: "POST",
      headers: headers(fixtures.actors.financeExecutiveA.accessToken, fixtures.orgA.id),
      body: JSON.stringify({}),
    });
    assert.equal(subRes.status, 200);

    const appRes = await fetch(`${apiBase}/payouts/batches/${batchId}/approve`, {
      method: "POST",
      headers: headers(fixtures.actors.financeManagerA.accessToken, fixtures.orgA.id),
      body: JSON.stringify({ comments: "E2E approved" }),
    });
    assert.equal(appRes.status, 200);

    // Stage 5: Process batch in sandbox mode
    const procRes = await fetch(`${apiBase}/payouts/batches/${batchId}/process`, {
      method: "POST",
      headers: headers(fixtures.actors.financeManagerA.accessToken, fixtures.orgA.id),
      body: JSON.stringify({ simulateOutcome: "SUCCESS" }),
    });
    assert.equal(procRes.status, 200);

    // Stage 6: Reconcile first payout
    const targetPayout = await prisma.payout.findUniqueOrThrow({
      where: { id: payoutId },
    });
    assert.equal(targetPayout.status, "COMPLETED");

    const reconRes = await fetch(
      `${apiBase}/payouts/${payoutId}/reconciliation`,
      {
        method: "POST",
        headers: headers(fixtures.actors.financeManagerA.accessToken, fixtures.orgA.id),
        body: JSON.stringify({
          actualAmount: targetPayout.netAmount.toFixed(4),
          currency: "INR",
          reconciliationSource: "SANDBOX_PROVIDER",
        }),
      },
    );
    assert.equal(reconRes.status, 201);

    // Stage 7: Details & History
    const histRes = await fetch(`${apiBase}/payouts/${payoutId}/history`, {
      headers: headers(fixtures.actors.viewerA.accessToken, fixtures.orgA.id),
    });
    assert.equal(histRes.status, 200);
    const histBody = (await histRes.json()) as {
      data: { items: Array<{ eventType: string }> };
    };
    assert.ok(histBody.data.items.length >= 4);
  });

  it("enforces strict tenant isolation across all payout, batch, processing, reconciliation, and summary endpoints", async () => {
    const orgAData = await seedApprovedCommissions(fixtures.orgA.id, "INR", [
      "1000.0000",
    ]);
    const orgBData = await seedApprovedCommissions(fixtures.orgB.id, "INR", [
      "2000.0000",
    ]);

    // Cross-tenant commission selection must be rejected
    const crossBatchRes = await fetch(`${apiBase}/payouts/batches`, {
      method: "POST",
      headers: headers(fixtures.actors.ownerA.accessToken, fixtures.orgA.id),
      body: JSON.stringify({
        batchName: "Cross Tenant Attempt",
        currency: "INR",
        commissionIds: orgBData.commissionIds,
      }),
    });
    assert.ok(crossBatchRes.status >= 400 && crossBatchRes.status < 500);

    // Create valid Org A batch -> submit -> approve -> process -> reconcile
    const bRes = await fetch(`${apiBase}/payouts/batches`, {
      method: "POST",
      headers: headers(fixtures.actors.ownerA.accessToken, fixtures.orgA.id),
      body: JSON.stringify({
        batchName: "Org A Isolated Batch",
        currency: "INR",
        commissionIds: orgAData.commissionIds,
      }),
    });
    const batch = ((await bRes.json()) as {
      data: { id: string; payouts: Array<{ id: string }> };
    }).data;
    const payoutId = batch.payouts[0]!.id;

    await fetch(`${apiBase}/payouts/batches/${batch.id}/submit`, {
      method: "POST",
      headers: headers(fixtures.actors.ownerA.accessToken, fixtures.orgA.id),
      body: JSON.stringify({}),
    });
    await fetch(`${apiBase}/payouts/batches/${batch.id}/approve`, {
      method: "POST",
      headers: headers(fixtures.actors.ownerA.accessToken, fixtures.orgA.id),
      body: JSON.stringify({}),
    });
    await fetch(`${apiBase}/payouts/${payoutId}/process`, {
      method: "POST",
      headers: headers(fixtures.actors.ownerA.accessToken, fixtures.orgA.id),
      body: JSON.stringify({ simulateOutcome: "SUCCESS" }),
    });
    const recRes = await fetch(`${apiBase}/payouts/${payoutId}/reconciliation`, {
      method: "POST",
      headers: headers(fixtures.actors.ownerA.accessToken, fixtures.orgA.id),
      body: JSON.stringify({ actualAmount: "1000.0000", currency: "INR" }),
    });
    const reconId = ((await recRes.json()) as { data: { id: string } }).data.id;

    // Org B Owner cannot read or mutate ANY of Org A's resources (all return 404)
    const crossChecks: Array<Promise<Response>> = [
      fetch(`${apiBase}/payouts/${payoutId}`, {
        headers: headers(fixtures.actors.ownerB.accessToken, fixtures.orgB.id),
      }),
      fetch(`${apiBase}/payouts/${payoutId}/items`, {
        headers: headers(fixtures.actors.ownerB.accessToken, fixtures.orgB.id),
      }),
      fetch(`${apiBase}/payouts/${payoutId}/processing-attempts`, {
        headers: headers(fixtures.actors.ownerB.accessToken, fixtures.orgB.id),
      }),
      fetch(`${apiBase}/payouts/${payoutId}/history`, {
        headers: headers(fixtures.actors.ownerB.accessToken, fixtures.orgB.id),
      }),
      fetch(`${apiBase}/payouts/${payoutId}/activities`, {
        headers: headers(fixtures.actors.ownerB.accessToken, fixtures.orgB.id),
      }),
      fetch(`${apiBase}/payouts/batches/${batch.id}`, {
        headers: headers(fixtures.actors.ownerB.accessToken, fixtures.orgB.id),
      }),
      fetch(`${apiBase}/payouts/batches/${batch.id}/approve`, {
        method: "POST",
        headers: headers(fixtures.actors.ownerB.accessToken, fixtures.orgB.id),
        body: JSON.stringify({}),
      }),
      fetch(`${apiBase}/payouts/${payoutId}/process`, {
        method: "POST",
        headers: headers(fixtures.actors.ownerB.accessToken, fixtures.orgB.id),
        body: JSON.stringify({}),
      }),
      fetch(`${apiBase}/payouts/reconciliation/${reconId}`, {
        headers: headers(fixtures.actors.ownerB.accessToken, fixtures.orgB.id),
      }),
    ];

    const responses = await Promise.all(crossChecks);
    for (const r of responses) {
      assert.equal(r.status, 404, `Expected 404 for cross-tenant ${r.url}`);
    }
  });

  it("enforces RBAC, membership checks, and prevents concurrent duplicate commission allocation", async () => {
    const data = await seedApprovedCommissions(fixtures.orgA.id, "INR", [
      "1500.0000",
    ]);

    // Unauthenticated -> 401
    const unauthRes = await fetch(`${apiBase}/payouts`);
    assert.equal(unauthRes.status, 401);

    // Revoked / inactive membership -> 403
    const revokedRes = await fetch(`${apiBase}/payouts`, {
      headers: headers(
        fixtures.actors.revokedMembershipUser.accessToken,
        fixtures.orgA.id,
      ),
    });
    assert.equal(revokedRes.status, 403);

    // VIEWER can read summary, cannot create batch -> 403
    const viewerSummary = await fetch(`${apiBase}/payouts/summary`, {
      headers: headers(fixtures.actors.viewerA.accessToken, fixtures.orgA.id),
    });
    assert.equal(viewerSummary.status, 200);

    const viewerCreate = await fetch(`${apiBase}/payouts/batches`, {
      method: "POST",
      headers: headers(fixtures.actors.viewerA.accessToken, fixtures.orgA.id),
      body: JSON.stringify({
        batchName: "Viewer Denied",
        currency: "INR",
        commissionIds: data.commissionIds,
      }),
    });
    assert.equal(viewerCreate.status, 403);

    // Concurrent batch creation with same commissionIds -> exactly 1 succeeds (201) and 1 fails (409)
    const [c1, c2] = await Promise.all([
      fetch(`${apiBase}/payouts/batches`, {
        method: "POST",
        headers: headers(fixtures.actors.ownerA.accessToken, fixtures.orgA.id),
        body: JSON.stringify({
          batchName: "Concurrent Batch 1",
          currency: "INR",
          commissionIds: data.commissionIds,
        }),
      }),
      fetch(`${apiBase}/payouts/batches`, {
        method: "POST",
        headers: headers(fixtures.actors.ownerA.accessToken, fixtures.orgA.id),
        body: JSON.stringify({
          batchName: "Concurrent Batch 2",
          currency: "INR",
          commissionIds: data.commissionIds,
        }),
      }),
    ]);

    const codes = [c1.status, c2.status].sort((a, b) => a - b);
    assert.deepEqual(codes, [201, 409]);
  });
});
