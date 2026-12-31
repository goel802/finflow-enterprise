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

describe("Phase 8.5 — Payout Review, Approval & Rejection API Tests", () => {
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
    await prisma.commissionAdjustment.deleteMany({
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

  async function createDraftBatchForTest(orgId: string, amount = "2500.0000") {
    const partner = await prisma.partner.create({
      data: {
        organizationId: orgId,
        partnerCode: `PRT-APR-${randomUUID().slice(0, 6)}`,
        partnerType: "BUSINESS",
        businessName: `Approval Partner ${randomUUID().slice(0, 4)}`,
        status: "ACTIVE",
        verificationStatus: "VERIFIED",
      },
    });
    const plan = await prisma.commissionPlan.create({
      data: {
        organizationId: orgId,
        planCode: `PLN-APR-${randomUUID().slice(0, 6)}`,
        name: "Approval Plan",
        status: "ACTIVE",
        effectiveFrom: new Date("2027-01-01T00:00:00.000Z"),
      },
    });
    const comm = await prisma.partnerCommission.create({
      data: {
        organizationId: orgId,
        partnerId: partner.id,
        commissionPlanId: plan.id,
        commissionReference: `COM-APR-${randomUUID().slice(0, 8)}`,
        sourceType: "INVOICE",
        sourceReferenceId: `INV-APR-${randomUUID().slice(0, 8)}`,
        baseAmount: "25000.0000",
        commissionType: "PERCENTAGE",
        commissionRate: "10.0000",
        commissionAmount: amount,
        currency: "INR",
        calculationSnapshot: { version: "1.0" },
        status: "APPROVED",
        earnedAt: new Date("2027-01-15T00:00:00.000Z"),
      },
    });

    const batchRes = await fetch(`${apiBase}/payouts/batches`, {
      method: "POST",
      headers: headers(fixtures.actors.financeExecutiveA.accessToken, orgId),
      body: JSON.stringify({
        batchName: `Approval Batch ${randomUUID().slice(0, 4)}`,
        currency: "INR",
        commissionIds: [comm.id],
      }),
    });
    assert.equal(batchRes.status, 201);
    const batchId = ((await batchRes.json()) as { data: { id: string } }).data
      .id;
    return { batchId, commId: comm.id, partnerId: partner.id };
  }

  it("submits DRAFT batch, lists in review queue, approves cleanly without marking commissions PAID, and enforces RBAC", async () => {
    const { batchId, commId } = await createDraftBatchForTest(fixtures.orgA.id);

    // Cannot approve DRAFT batch directly -> 409
    assert.equal(
      (
        await fetch(`${apiBase}/payouts/batches/${batchId}/approve`, {
          method: "POST",
          headers: headers(
            fixtures.actors.financeManagerA.accessToken,
            fixtures.orgA.id,
          ),
          body: JSON.stringify({}),
        })
      ).status,
      409,
    );

    // Finance Executive submits DRAFT -> PENDING_REVIEW
    const submitRes = await fetch(
      `${apiBase}/payouts/batches/${batchId}/submit`,
      {
        method: "POST",
        headers: headers(
          fixtures.actors.financeExecutiveA.accessToken,
          fixtures.orgA.id,
        ),
        body: JSON.stringify({ comments: "Ready for review" }),
      },
    );
    assert.equal(submitRes.status, 200);
    const submitBody = (await submitRes.json()) as {
      data: { status: string; batchReference: string };
    };
    assert.equal(submitBody.data.status, "PENDING_REVIEW");

    // Re-submitting PENDING_REVIEW -> 409
    assert.equal(
      (
        await fetch(`${apiBase}/payouts/batches/${batchId}/submit`, {
          method: "POST",
          headers: headers(
            fixtures.actors.financeExecutiveA.accessToken,
            fixtures.orgA.id,
          ),
          body: JSON.stringify({}),
        })
      ).status,
      409,
    );

    // Appears in review queue
    const queueRes = await fetch(
      `${apiBase}/payouts/review?search=${submitBody.data.batchReference}`,
      {
        headers: headers(
          fixtures.actors.financeManagerA.accessToken,
          fixtures.orgA.id,
        ),
      },
    );
    assert.equal(queueRes.status, 200);
    const queueBody = (await queueRes.json()) as {
      data: { items: Array<{ id: string }> };
    };
    assert.equal(queueBody.data.items.length, 1);
    assert.equal(queueBody.data.items[0]!.id, batchId);

    // Finance Executive lacks payouts.approve -> 403
    assert.equal(
      (
        await fetch(`${apiBase}/payouts/batches/${batchId}/approve`, {
          method: "POST",
          headers: headers(
            fixtures.actors.financeExecutiveA.accessToken,
            fixtures.orgA.id,
          ),
          body: JSON.stringify({}),
        })
      ).status,
      403,
    );

    // Finance Manager approves -> APPROVED (commissions stay APPROVED, not PAID)
    const approveRes = await fetch(
      `${apiBase}/payouts/batches/${batchId}/approve`,
      {
        method: "POST",
        headers: headers(
          fixtures.actors.financeManagerA.accessToken,
          fixtures.orgA.id,
        ),
        body: JSON.stringify({ comments: "Approved for disbursement" }),
      },
    );
    assert.equal(approveRes.status, 200);
    const approveBody = (await approveRes.json()) as {
      data: { status: string; payouts: Array<{ status: string }> };
    };
    assert.equal(approveBody.data.status, "APPROVED");
    assert.equal(approveBody.data.payouts[0]!.status, "APPROVED");

    const comm = await prisma.partnerCommission.findUniqueOrThrow({
      where: { id: commId },
    });
    assert.equal(comm.status, "APPROVED");

    // Duplicate approval -> 409
    assert.equal(
      (
        await fetch(`${apiBase}/payouts/batches/${batchId}/approve`, {
          method: "POST",
          headers: headers(
            fixtures.actors.financeManagerA.accessToken,
            fixtures.orgA.id,
          ),
          body: JSON.stringify({}),
        })
      ).status,
      409,
    );
  });

  it("validates batch integrity on submit/approve, handles rejection preserving items, and protects against concurrent approve/reject", async () => {
    const { batchId: rejectBatchId } = await createDraftBatchForTest(
      fixtures.orgA.id,
    );
    await fetch(`${apiBase}/payouts/batches/${rejectBatchId}/submit`, {
      method: "POST",
      headers: headers(
        fixtures.actors.financeExecutiveA.accessToken,
        fixtures.orgA.id,
      ),
      body: JSON.stringify({}),
    });

    // Missing rejection reason -> 400
    assert.equal(
      (
        await fetch(`${apiBase}/payouts/batches/${rejectBatchId}/reject`, {
          method: "POST",
          headers: headers(
            fixtures.actors.financeManagerA.accessToken,
            fixtures.orgA.id,
          ),
          body: JSON.stringify({}),
        })
      ).status,
      400,
    );

    // Valid rejection -> REJECTED, items preserved
    const rejectRes = await fetch(
      `${apiBase}/payouts/batches/${rejectBatchId}/reject`,
      {
        method: "POST",
        headers: headers(
          fixtures.actors.financeManagerA.accessToken,
          fixtures.orgA.id,
        ),
        body: JSON.stringify({ reason: "Hold for month-end reconciliation" }),
      },
    );
    assert.equal(rejectRes.status, 200);
    const rejectBody = (await rejectRes.json()) as {
      data: {
        status: string;
        rejectionReason: string;
        payouts: Array<{ items: Array<{ isActive: boolean }> }>;
      };
    };
    assert.equal(rejectBody.data.status, "REJECTED");
    assert.equal(
      rejectBody.data.rejectionReason,
      "Hold for month-end reconciliation",
    );
    assert.equal(rejectBody.data.payouts[0]!.items[0]!.isActive, true);

    // Duplicate rejection & approval after rejection -> 409
    assert.equal(
      (
        await fetch(`${apiBase}/payouts/batches/${rejectBatchId}/reject`, {
          method: "POST",
          headers: headers(
            fixtures.actors.financeManagerA.accessToken,
            fixtures.orgA.id,
          ),
          body: JSON.stringify({ reason: "Duplicate" }),
        })
      ).status,
      409,
    );
    assert.equal(
      (
        await fetch(`${apiBase}/payouts/batches/${rejectBatchId}/approve`, {
          method: "POST",
          headers: headers(
            fixtures.actors.financeManagerA.accessToken,
            fixtures.orgA.id,
          ),
          body: JSON.stringify({}),
        })
      ).status,
      409,
    );

    // Simultaneous approve + reject on a PENDING_REVIEW batch -> exactly one 200 and one 409
    const { batchId: concBatchId } = await createDraftBatchForTest(
      fixtures.orgA.id,
    );
    await fetch(`${apiBase}/payouts/batches/${concBatchId}/submit`, {
      method: "POST",
      headers: headers(
        fixtures.actors.financeExecutiveA.accessToken,
        fixtures.orgA.id,
      ),
      body: JSON.stringify({}),
    });

    const [r1, r2, r3] = await Promise.all([
      fetch(`${apiBase}/payouts/batches/${concBatchId}/approve`, {
        method: "POST",
        headers: headers(
          fixtures.actors.financeManagerA.accessToken,
          fixtures.orgA.id,
        ),
        body: JSON.stringify({}),
      }),
      fetch(`${apiBase}/payouts/batches/${concBatchId}/approve`, {
        method: "POST",
        headers: headers(
          fixtures.actors.ownerA.accessToken,
          fixtures.orgA.id,
        ),
        body: JSON.stringify({}),
      }),
      fetch(`${apiBase}/payouts/batches/${concBatchId}/reject`, {
        method: "POST",
        headers: headers(
          fixtures.actors.financeManagerA.accessToken,
          fixtures.orgA.id,
        ),
        body: JSON.stringify({ reason: "Concurrent reject" }),
      }),
    ]);
    assert.deepEqual([r1.status, r2.status, r3.status].sort(), [200, 409, 409]);

    const approvalsCount = await prisma.payoutApproval.count({
      where: {
        payoutBatchId: concBatchId,
        action: { in: ["APPROVED", "REJECTED"] },
      },
    });
    assert.equal(approvalsCount, 1);

    // Tampered batch total blocks submission -> 422
    const { batchId: badTotalBatchId } = await createDraftBatchForTest(
      fixtures.orgA.id,
    );
    await prisma.payoutBatch.update({
      where: { id: badTotalBatchId },
      data: { totalAmount: "999999.0000" },
    });
    assert.equal(
      (
        await fetch(`${apiBase}/payouts/batches/${badTotalBatchId}/submit`, {
          method: "POST",
          headers: headers(
            fixtures.actors.financeExecutiveA.accessToken,
            fixtures.orgA.id,
          ),
          body: JSON.stringify({}),
        })
      ).status,
      422,
    );

    // Cross-tenant OrgB cannot submit, approve, or reject OrgA batch -> 404
    assert.equal(
      (
        await fetch(`${apiBase}/payouts/batches/${badTotalBatchId}/approve`, {
          method: "POST",
          headers: headers(
            fixtures.actors.ownerB.accessToken,
            fixtures.orgB.id,
          ),
          body: JSON.stringify({}),
        })
      ).status,
      404,
    );
  });
});
