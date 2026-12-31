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

describe("Phase 8.6 — Payout Processing & Failure Handling API Tests", () => {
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

  function headers(
    token: string,
    orgId: string,
    extra?: Record<string, string>,
  ): Record<string, string> {
    return {
      "Content-Type": "application/json",
      Authorization: `Bearer ${token}`,
      [ORGANIZATION_ID_HEADER]: orgId,
      ...(extra ?? {}),
    };
  }

  async function createApprovedBatchWithPartners(
    orgId: string,
    partnerCount: number,
  ) {
    const plan = await prisma.commissionPlan.create({
      data: {
        organizationId: orgId,
        planCode: `PLN-PR-${randomUUID().slice(0, 6)}`,
        name: "Processing Plan",
        status: "ACTIVE",
        effectiveFrom: new Date("2027-01-01T00:00:00.000Z"),
      },
    });

    const commIds: string[] = [];
    for (let i = 0; i < partnerCount; i += 1) {
      const partner = await prisma.partner.create({
        data: {
          organizationId: orgId,
          partnerCode: `PRT-PR-${randomUUID().slice(0, 6)}`,
          partnerType: "BUSINESS",
          businessName: `Proc Partner ${i + 1}`,
          status: "ACTIVE",
          verificationStatus: "VERIFIED",
        },
      });
      const comm = await prisma.partnerCommission.create({
        data: {
          organizationId: orgId,
          partnerId: partner.id,
          commissionPlanId: plan.id,
          commissionReference: `COM-PR-${randomUUID().slice(0, 8)}`,
          sourceType: "INVOICE",
          sourceReferenceId: `INV-PR-${randomUUID().slice(0, 8)}`,
          baseAmount: "10000.0000",
          commissionType: "FIXED_AMOUNT",
          commissionAmount: "1000.0000",
          currency: "INR",
          calculationSnapshot: { version: "1.0" },
          status: "APPROVED",
          earnedAt: new Date("2027-01-15T00:00:00.000Z"),
        },
      });
      commIds.push(comm.id);
    }

    const batchRes = await fetch(`${apiBase}/payouts/batches`, {
      method: "POST",
      headers: headers(fixtures.actors.ownerA.accessToken, orgId),
      body: JSON.stringify({
        batchName: `Proc Batch ${randomUUID().slice(0, 4)}`,
        currency: "INR",
        commissionIds: commIds,
      }),
    });
    assert.equal(batchRes.status, 201);
    const batchId = ((await batchRes.json()) as { data: { id: string } }).data
      .id;

    assert.equal(
      (
        await fetch(`${apiBase}/payouts/batches/${batchId}/submit`, {
          method: "POST",
          headers: headers(fixtures.actors.ownerA.accessToken, orgId),
          body: JSON.stringify({}),
        })
      ).status,
      200,
    );
    const approveRes = await fetch(
      `${apiBase}/payouts/batches/${batchId}/approve`,
      {
        method: "POST",
        headers: headers(fixtures.actors.ownerA.accessToken, orgId),
        body: JSON.stringify({}),
      },
    );
    assert.equal(approveRes.status, 200);
    const approved = (await approveRes.json()) as {
      data: { id: string; payouts: Array<{ id: string }> };
    };
    return {
      batchId: approved.data.id,
      payoutIds: approved.data.payouts.map((p) => p.id),
      commIds,
    };
  }

  it("processes an approved payout in sandbox mode, enforces idempotency & concurrency, and preserves commission status", async () => {
    const { batchId, payoutIds, commIds } =
      await createApprovedBatchWithPartners(fixtures.orgA.id, 1);
    const payoutId = payoutIds[0]!;
    const idemKey = `proc-${randomUUID()}`;

    const res = await fetch(`${apiBase}/payouts/${payoutId}/process`, {
      method: "POST",
      headers: headers(fixtures.actors.financeManagerA.accessToken, fixtures.orgA.id, {
        "Idempotency-Key": idemKey,
      }),
      body: JSON.stringify({}),
    });
    assert.equal(res.status, 200);
    const body = (await res.json()) as {
      data: {
        idempotentReplay: boolean;
        payoutStatus: string;
        batchStatus: string;
        attempt: { attemptNumber: number; isSimulated: boolean; status: string };
      };
    };
    assert.equal(body.data.idempotentReplay, false);
    assert.equal(body.data.payoutStatus, "COMPLETED");
    assert.equal(body.data.batchStatus, "COMPLETED");
    assert.equal(body.data.attempt.attemptNumber, 1);
    assert.equal(body.data.attempt.isSimulated, true);
    assert.equal(body.data.attempt.status, "SUCCEEDED");

    // Commission remains APPROVED (not PAID) in sandbox mode
    const comm = await prisma.partnerCommission.findUniqueOrThrow({
      where: { id: commIds[0]! },
    });
    assert.equal(comm.status, "APPROVED");

    // Idempotent replay returns same attempt without re-executing
    const replayRes = await fetch(`${apiBase}/payouts/${payoutId}/process`, {
      method: "POST",
      headers: headers(fixtures.actors.financeManagerA.accessToken, fixtures.orgA.id, {
        "Idempotency-Key": idemKey,
      }),
      body: JSON.stringify({}),
    });
    assert.equal(replayRes.status, 200);
    const replayBody = (await replayRes.json()) as {
      data: { idempotentReplay: boolean };
    };
    assert.equal(replayBody.data.idempotentReplay, true);

    // Re-processing completed payout without idempotency key -> 409
    assert.equal(
      (
        await fetch(`${apiBase}/payouts/${payoutId}/process`, {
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

    // Attempt history lists 1 attempt
    const histRes = await fetch(
      `${apiBase}/payouts/${payoutId}/processing-attempts`,
      {
        headers: headers(fixtures.actors.viewerA.accessToken, fixtures.orgA.id),
      },
    );
    assert.equal(histRes.status, 200);
    const histBody = (await histRes.json()) as {
      data: { items: Array<{ attemptNumber: number }> };
    };
    assert.equal(histBody.data.items.length, 1);

    // Concurrent processing on a fresh approved payout -> only 1 succeeds (200), others fail (409)
    const { payoutIds: concPayouts } = await createApprovedBatchWithPartners(
      fixtures.orgA.id,
      1,
    );
    const concId = concPayouts[0]!;
    const concResults = await Promise.all(
      [1, 2, 3].map(() =>
        fetch(`${apiBase}/payouts/${concId}/process`, {
          method: "POST",
          headers: headers(
            fixtures.actors.financeManagerA.accessToken,
            fixtures.orgA.id,
          ),
          body: JSON.stringify({}),
        }),
      ),
    );
    assert.deepEqual(
      concResults.map((r) => r.status).sort(),
      [200, 409, 409],
    );

    void batchId;
  });

  it("handles retryable and non-retryable failures, enforces retry limits, and lists failed payouts", async () => {
    // 1. Retryable failure -> failed listing -> retry succeeds
    const { payoutIds } = await createApprovedBatchWithPartners(
      fixtures.orgA.id,
      1,
    );
    const pRetryId = payoutIds[0]!;

    const failRes = await fetch(`${apiBase}/payouts/${pRetryId}/process`, {
      method: "POST",
      headers: headers(
        fixtures.actors.financeManagerA.accessToken,
        fixtures.orgA.id,
      ),
      body: JSON.stringify({
        simulateOutcome: "RETRYABLE_FAILURE",
        simulateFailureCategory: "TIMEOUT",
      }),
    });
    assert.equal(failRes.status, 200);
    const failBody = (await failRes.json()) as {
      data: { payoutStatus: string; batchStatus: string };
    };
    assert.equal(failBody.data.payoutStatus, "FAILED");
    assert.equal(failBody.data.batchStatus, "FAILED");

    const failedListRes = await fetch(
      `${apiBase}/payouts/failed?failureCategory=TIMEOUT&retryable=true`,
      {
        headers: headers(fixtures.actors.viewerA.accessToken, fixtures.orgA.id),
      },
    );
    assert.equal(failedListRes.status, 200);
    const failedListBody = (await failedListRes.json()) as {
      data: { items: Array<{ id: string }> };
    };
    assert.ok(failedListBody.data.items.some((i) => i.id === pRetryId));

    // Retry succeeds -> attempt #2 COMPLETED
    const retryRes = await fetch(`${apiBase}/payouts/${pRetryId}/retry`, {
      method: "POST",
      headers: headers(
        fixtures.actors.financeManagerA.accessToken,
        fixtures.orgA.id,
      ),
      body: JSON.stringify({ simulateOutcome: "SUCCESS" }),
    });
    assert.equal(retryRes.status, 200);
    const retryBody = (await retryRes.json()) as {
      data: { payoutStatus: string; attempt: { attemptNumber: number } };
    };
    assert.equal(retryBody.data.payoutStatus, "COMPLETED");
    assert.equal(retryBody.data.attempt.attemptNumber, 2);

    // 2. Non-retryable failure cannot be retried -> 422
    const { payoutIds: nonRetryPayouts } =
      await createApprovedBatchWithPartners(fixtures.orgA.id, 1);
    const pNonRetryId = nonRetryPayouts[0]!;
    await fetch(`${apiBase}/payouts/${pNonRetryId}/process`, {
      method: "POST",
      headers: headers(
        fixtures.actors.financeManagerA.accessToken,
        fixtures.orgA.id,
      ),
      body: JSON.stringify({ simulateOutcome: "NON_RETRYABLE_FAILURE" }),
    });
    assert.equal(
      (
        await fetch(`${apiBase}/payouts/${pNonRetryId}/retry`, {
          method: "POST",
          headers: headers(
            fixtures.actors.financeManagerA.accessToken,
            fixtures.orgA.id,
          ),
          body: JSON.stringify({ simulateOutcome: "SUCCESS" }),
        })
      ).status,
      422,
    );

    // 3. Retry limit enforced (MAX_PAYOUT_RETRIES = 3 -> 4th retry blocked 422)
    const { payoutIds: limitPayouts } = await createApprovedBatchWithPartners(
      fixtures.orgA.id,
      1,
    );
    const pLimitId = limitPayouts[0]!;
    await fetch(`${apiBase}/payouts/${pLimitId}/process`, {
      method: "POST",
      headers: headers(
        fixtures.actors.financeManagerA.accessToken,
        fixtures.orgA.id,
      ),
      body: JSON.stringify({ simulateOutcome: "RETRYABLE_FAILURE" }),
    });
    for (let r = 0; r < 3; r += 1) {
      assert.equal(
        (
          await fetch(`${apiBase}/payouts/${pLimitId}/retry`, {
            method: "POST",
            headers: headers(
              fixtures.actors.financeManagerA.accessToken,
              fixtures.orgA.id,
            ),
            body: JSON.stringify({ simulateOutcome: "RETRYABLE_FAILURE" }),
          })
        ).status,
        200,
      );
    }
    assert.equal(
      (
        await fetch(`${apiBase}/payouts/${pLimitId}/retry`, {
          method: "POST",
          headers: headers(
            fixtures.actors.financeManagerA.accessToken,
            fixtures.orgA.id,
          ),
          body: JSON.stringify({ simulateOutcome: "SUCCESS" }),
        })
      ).status,
      422,
    );
  });

  it("processes an approved multi-partner batch with partial outcomes, enforces RBAC and tenant isolation", async () => {
    const { batchId, payoutIds } = await createApprovedBatchWithPartners(
      fixtures.orgA.id,
      2,
    );

    // Fail payout 1 first, leaving payout 2 APPROVED
    await fetch(`${apiBase}/payouts/${payoutIds[0]!}/process`, {
      method: "POST",
      headers: headers(
        fixtures.actors.financeManagerA.accessToken,
        fixtures.orgA.id,
      ),
      body: JSON.stringify({ simulateOutcome: "RETRYABLE_FAILURE" }),
    });

    // Process batch -> skips payout 1 (FAILED), processes payout 2 (COMPLETED) -> batch PARTIALLY_COMPLETED
    const batchProcRes = await fetch(
      `${apiBase}/payouts/batches/${batchId}/process`,
      {
        method: "POST",
        headers: headers(
          fixtures.actors.financeManagerA.accessToken,
          fixtures.orgA.id,
        ),
        body: JSON.stringify({ simulateOutcome: "SUCCESS" }),
      },
    );
    assert.equal(batchProcRes.status, 200);
    const batchProcBody = (await batchProcRes.json()) as {
      data: {
        batchStatus: string;
        processedCount: number;
        succeededCount: number;
        skippedCount: number;
        isSimulated: boolean;
      };
    };
    assert.equal(batchProcBody.data.batchStatus, "PARTIALLY_COMPLETED");
    assert.equal(batchProcBody.data.processedCount, 1);
    assert.equal(batchProcBody.data.succeededCount, 1);
    assert.equal(batchProcBody.data.skippedCount, 1);
    assert.equal(batchProcBody.data.isSimulated, true);

    // Finance Executive lacks payouts.process -> 403
    assert.equal(
      (
        await fetch(`${apiBase}/payouts/${payoutIds[1]!}/process`, {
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

    // Cross-tenant OrgB cannot process or view attempts of OrgA payout -> 404
    assert.equal(
      (
        await fetch(`${apiBase}/payouts/${payoutIds[1]!}/process`, {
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
    assert.equal(
      (
        await fetch(`${apiBase}/payouts/${payoutIds[1]!}/processing-attempts`, {
          headers: headers(
            fixtures.actors.ownerB.accessToken,
            fixtures.orgB.id,
          ),
        })
      ).status,
      404,
    );
  });
});
