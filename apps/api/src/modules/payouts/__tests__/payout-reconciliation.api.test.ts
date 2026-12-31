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

describe("Phase 8.7 — Payout Reconciliation API Tests", () => {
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

  async function createCompletedAndFailedPayouts(
    orgId: string,
    currency = "INR",
    amount = "10000.00",
  ) {
    const plan = await prisma.commissionPlan.create({
      data: {
        organizationId: orgId,
        planCode: `PLN-RC-${randomUUID().slice(0, 6)}`,
        name: "Reconciliation Plan",
        status: "ACTIVE",
        effectiveFrom: new Date("2027-01-01T00:00:00.000Z"),
      },
    });

    const partner = await prisma.partner.create({
      data: {
        organizationId: orgId,
        partnerCode: `PRT-RC-${randomUUID().slice(0, 6)}`,
        partnerType: "BUSINESS",
        businessName: "Recon Partner Pvt Ltd",
        status: "ACTIVE",
        verificationStatus: "VERIFIED",
      },
    });

    const commission = await prisma.partnerCommission.create({
      data: {
        organizationId: orgId,
        partnerId: partner.id,
        commissionPlanId: plan.id,
        commissionReference: `COM-RC-${randomUUID().slice(0, 6)}`,
        sourceType: "MANUAL",
        sourceReferenceId: `SRC-${randomUUID().slice(0, 6)}`,
        baseAmount: "100000.00",
        commissionType: "PERCENTAGE",
        commissionRate: "10.0000",
        commissionAmount: amount,
        calculationSnapshot: { version: "1.0" },
        currency,
        status: "PAID",
        earnedAt: new Date(),
      },
    });

    const batch = await prisma.payoutBatch.create({
      data: {
        organizationId: orgId,
        batchReference: `PB-RC-${randomUUID().slice(0, 6)}`,
        batchName: "Reconciliation Batch",
        currency,
        totalAmount: amount,
        totalPayouts: 1,
        totalCommissionItems: 1,
        status: "COMPLETED",
        completedAt: new Date(),
        createdById: fixtures.actors.ownerA.userId,
      },
    });

    const completedPayout = await prisma.payout.create({
      data: {
        organizationId: orgId,
        payoutBatchId: batch.id,
        partnerId: partner.id,
        payoutReference: `PAY-RC-${randomUUID().slice(0, 6)}`,
        currency,
        grossAmount: amount,
        adjustmentAmount: "0.00",
        netAmount: amount,
        status: "COMPLETED",
        externalReference: `SBX-${randomUUID().slice(0, 8).toUpperCase()}`,
        completedAt: new Date(),
        createdById: fixtures.actors.ownerA.userId,
      },
    });

    await prisma.payoutItem.create({
      data: {
        organizationId: orgId,
        payoutId: completedPayout.id,
        partnerCommissionId: commission.id,
        commissionAmount: amount,
        adjustmentAmount: "0.00",
        payableAmount: amount,
        currency,
      },
    });

    const attempt = await prisma.payoutProcessingAttempt.create({
      data: {
        organizationId: orgId,
        payoutId: completedPayout.id,
        attemptNumber: 1,
        providerName: "SANDBOX",
        providerReference: completedPayout.externalReference,
        requestReference: `REQ-${randomUUID().slice(0, 8).toUpperCase()}`,
        status: "SUCCEEDED",
        responseCode: "SANDBOX_SUCCESS",
        responseMessage: "Simulated disbursement succeeded",
        isSimulated: true,
        completedAt: new Date(),
      },
    });

    return { partner, commission, batch, completedPayout, attempt };
  }

  it("handles exact match, lower/higher discrepancies, currency mismatch, invalid amounts, and duplicate protection", async () => {
    const p1 = await createCompletedAndFailedPayouts(
      fixtures.orgA.id,
      "INR",
      "10000.00",
    );
    const p2 = await createCompletedAndFailedPayouts(
      fixtures.orgA.id,
      "INR",
      "10000.00",
    );
    const p3 = await createCompletedAndFailedPayouts(
      fixtures.orgA.id,
      "INR",
      "10000.00",
    );

    // Failed payout should NOT appear in pending reconciliation and cannot be reconciled
    const failedPartner = await prisma.partner.create({
      data: {
        organizationId: fixtures.orgA.id,
        partnerCode: `PRT-FAIL-${randomUUID().slice(0, 6)}`,
        partnerType: "INDIVIDUAL",
        firstName: "Fail",
        lastName: "Partner",
        status: "ACTIVE",
        verificationStatus: "VERIFIED",
      },
    });
    const failedPayout = await prisma.payout.create({
      data: {
        organizationId: fixtures.orgA.id,
        payoutBatchId: p1.batch.id,
        partnerId: failedPartner.id,
        payoutReference: `PAY-FAIL-${randomUUID().slice(0, 6)}`,
        currency: "INR",
        grossAmount: "5000.00",
        netAmount: "5000.00",
        status: "FAILED",
        failedAt: new Date(),
      },
    });

    // 1. Pending list includes completed payouts and excludes failed payout
    const pendingRes = await fetch(
      `${apiBase}/payouts/reconciliation/pending?limit=50`,
      { headers: headers(fixtures.actors.ownerA.accessToken, fixtures.orgA.id) },
    );
    assert.equal(pendingRes.status, 200);
    const pendingBody = (await pendingRes.json()) as {
      data: { items: Array<{ payoutId: string }> };
    };
    const pendingIds = pendingBody.data.items.map((i) => i.payoutId);
    assert.ok(pendingIds.includes(p1.completedPayout.id));
    assert.ok(!pendingIds.includes(failedPayout.id));

    // 2. Failed payout cannot be reconciled -> 409
    const failReconRes = await fetch(
      `${apiBase}/payouts/${failedPayout.id}/reconciliation`,
      {
        method: "POST",
        headers: headers(fixtures.actors.ownerA.accessToken, fixtures.orgA.id),
        body: JSON.stringify({
          actualAmount: "5000.00",
          currency: "INR",
        }),
      },
    );
    assert.equal(failReconRes.status, 409);

    // 3. Currency mismatch -> 400
    const mismatchRes = await fetch(
      `${apiBase}/payouts/${p1.completedPayout.id}/reconciliation`,
      {
        method: "POST",
        headers: headers(fixtures.actors.ownerA.accessToken, fixtures.orgA.id),
        body: JSON.stringify({
          actualAmount: "10000.00",
          currency: "USD",
        }),
      },
    );
    assert.equal(mismatchRes.status, 400);

    // 4. Invalid negative amount and strict expectedAmount override rejection -> 400
    const invalidAmtRes = await fetch(
      `${apiBase}/payouts/${p1.completedPayout.id}/reconciliation`,
      {
        method: "POST",
        headers: headers(fixtures.actors.ownerA.accessToken, fixtures.orgA.id),
        body: JSON.stringify({
          actualAmount: "-100.00",
          currency: "INR",
        }),
      },
    );
    assert.equal(invalidAmtRes.status, 400);

    const overrideExpectedRes = await fetch(
      `${apiBase}/payouts/${p1.completedPayout.id}/reconciliation`,
      {
        method: "POST",
        headers: headers(fixtures.actors.ownerA.accessToken, fixtures.orgA.id),
        body: JSON.stringify({
          expectedAmount: "999.00",
          actualAmount: "10000.00",
          currency: "INR",
        }),
      },
    );
    assert.equal(overrideExpectedRes.status, 400);

    // 5. Exact match -> 201 MATCHED
    const matchRes = await fetch(
      `${apiBase}/payouts/${p1.completedPayout.id}/reconciliation`,
      {
        method: "POST",
        headers: headers(fixtures.actors.ownerA.accessToken, fixtures.orgA.id),
        body: JSON.stringify({
          actualAmount: "10000.00",
          currency: "INR",
          reconciliationSource: "SANDBOX_PROVIDER",
        }),
      },
    );
    assert.equal(matchRes.status, 201);
    const matchBody = (await matchRes.json()) as {
      data: { id: string; status: string; discrepancyAmount: string };
    };
    assert.equal(matchBody.data.status, "MATCHED");
    assert.equal(matchBody.data.discrepancyAmount, "0.0000");

    // 6. Duplicate reconciliation -> 409
    const dupRes = await fetch(
      `${apiBase}/payouts/${p1.completedPayout.id}/reconciliation`,
      {
        method: "POST",
        headers: headers(fixtures.actors.ownerA.accessToken, fixtures.orgA.id),
        body: JSON.stringify({
          actualAmount: "10000.00",
          currency: "INR",
        }),
      },
    );
    assert.equal(dupRes.status, 409);

    // 7. Lower actual amount (9900 vs 10000) -> DISCREPANCY (-100.0000)
    const lowerRes = await fetch(
      `${apiBase}/payouts/${p2.completedPayout.id}/reconciliation`,
      {
        method: "POST",
        headers: headers(fixtures.actors.ownerA.accessToken, fixtures.orgA.id),
        body: JSON.stringify({
          actualAmount: "9900.00",
          currency: "INR",
          externalReference: "STMT-LOW-01",
        }),
      },
    );
    assert.equal(lowerRes.status, 201);
    const lowerBody = (await lowerRes.json()) as {
      data: { id: string; status: string; discrepancyAmount: string };
    };
    assert.equal(lowerBody.data.status, "DISCREPANCY");
    assert.equal(lowerBody.data.discrepancyAmount, "-100.0000");

    // 8. Higher actual amount (10100 vs 10000) -> DISCREPANCY (100.0000)
    const higherRes = await fetch(
      `${apiBase}/payouts/${p3.completedPayout.id}/reconciliation`,
      {
        method: "POST",
        headers: headers(fixtures.actors.ownerA.accessToken, fixtures.orgA.id),
        body: JSON.stringify({
          actualAmount: "10100.00",
          currency: "INR",
          externalReference: "STMT-HIGH-01",
        }),
      },
    );
    assert.equal(higherRes.status, 201);
    const higherBody = (await higherRes.json()) as {
      data: { id: string; status: string; discrepancyAmount: string };
    };
    assert.equal(higherBody.data.status, "DISCREPANCY");
    assert.equal(higherBody.data.discrepancyAmount, "100.0000");
  });

  it("supports discrepancy review and resolution lifecycle, RBAC enforcement, and immutable financial totals", async () => {
    const p = await createCompletedAndFailedPayouts(
      fixtures.orgA.id,
      "INR",
      "10000.00",
    );

    const createRes = await fetch(
      `${apiBase}/payouts/${p.completedPayout.id}/reconciliation`,
      {
        method: "POST",
        headers: headers(fixtures.actors.ownerA.accessToken, fixtures.orgA.id),
        body: JSON.stringify({
          actualAmount: "9950.00",
          currency: "INR",
          externalReference: "STMT-BANK-FEE-01",
        }),
      },
    );
    assert.equal(createRes.status, 201);
    const created = (await createRes.json()) as { data: { id: string } };
    const reconId = created.data.id;

    // FINANCE_EXECUTIVE cannot review or resolve -> 403
    const execReviewRes = await fetch(
      `${apiBase}/payouts/reconciliation/${reconId}/review`,
      {
        method: "POST",
        headers: headers(
          fixtures.actors.financeExecutiveA.accessToken,
          fixtures.orgA.id,
        ),
        body: JSON.stringify({
          action: "START_REVIEW",
          comments: "Attempting unauthorized review",
        }),
      },
    );
    assert.equal(execReviewRes.status, 403);

    // Valid review: DISCREPANCY -> UNDER_REVIEW
    const reviewRes = await fetch(
      `${apiBase}/payouts/reconciliation/${reconId}/review`,
      {
        method: "POST",
        headers: headers(
          fixtures.actors.financeManagerA.accessToken,
          fixtures.orgA.id,
        ),
        body: JSON.stringify({
          action: "START_REVIEW",
          comments: "Checking bank fee deduction",
        }),
      },
    );
    assert.equal(reviewRes.status, 200);
    const reviewed = (await reviewRes.json()) as { data: { status: string } };
    assert.equal(reviewed.data.status, "UNDER_REVIEW");

    // Missing resolutionReason -> 400
    const badResolveRes = await fetch(
      `${apiBase}/payouts/reconciliation/${reconId}/resolve`,
      {
        method: "POST",
        headers: headers(
          fixtures.actors.financeManagerA.accessToken,
          fixtures.orgA.id,
        ),
        body: JSON.stringify({
          resolutionType: "CONFIRMED_EXTERNAL_CHARGE",
          resolutionReason: "",
        }),
      },
    );
    assert.equal(badResolveRes.status, 400);

    // Valid resolve: UNDER_REVIEW -> RESOLVED
    const resolveRes = await fetch(
      `${apiBase}/payouts/reconciliation/${reconId}/resolve`,
      {
        method: "POST",
        headers: headers(
          fixtures.actors.financeManagerA.accessToken,
          fixtures.orgA.id,
        ),
        body: JSON.stringify({
          resolutionType: "CONFIRMED_EXTERNAL_CHARGE",
          resolutionReason: "Bank wire fee of INR 50 confirmed on statement",
          supportingReference: "BANK-ADVICE-9981",
        }),
      },
    );
    assert.equal(resolveRes.status, 200);
    const resolved = (await resolveRes.json()) as {
      data: {
        status: string;
        expectedAmount: string;
        actualAmount: string;
        difference: string;
      };
    };
    assert.equal(resolved.data.status, "RESOLVED");
    assert.equal(resolved.data.expectedAmount, "10000.0000");
    assert.equal(resolved.data.actualAmount, "9950.0000");
    assert.equal(resolved.data.difference, "-50.0000");

    // Resolved record cannot be re-reviewed or overwritten -> 409
    const reReviewRes = await fetch(
      `${apiBase}/payouts/reconciliation/${reconId}/review`,
      {
        method: "POST",
        headers: headers(fixtures.actors.ownerA.accessToken, fixtures.orgA.id),
        body: JSON.stringify({
          action: "REJECT",
          comments: "Trying to overwrite resolved",
          reason: "Should fail",
        }),
      },
    );
    assert.equal(reReviewRes.status, 409);

    // Payout and commission amounts remain completely unchanged
    const dbPayout = await prisma.payout.findUniqueOrThrow({
      where: { id: p.completedPayout.id },
    });
    const dbCommission = await prisma.partnerCommission.findUniqueOrThrow({
      where: { id: p.commission.id },
    });
    assert.equal(dbPayout.netAmount.toFixed(4), "10000.0000");
    assert.equal(dbCommission.commissionAmount.toFixed(4), "10000.0000");
  });

  it("enforces tenant isolation, prevents concurrent duplicate reconciliations, and aggregates summary by currency", async () => {
    const pInr = await createCompletedAndFailedPayouts(
      fixtures.orgA.id,
      "INR",
      "2000.00",
    );
    const pUsd = await createCompletedAndFailedPayouts(
      fixtures.orgA.id,
      "USD",
      "500.00",
    );

    // Concurrent reconciliation attempts on pInr -> exactly 1 succeeds (201) and 1 fails (409)
    const [r1, r2] = await Promise.all([
      fetch(`${apiBase}/payouts/${pInr.completedPayout.id}/reconciliation`, {
        method: "POST",
        headers: headers(fixtures.actors.ownerA.accessToken, fixtures.orgA.id),
        body: JSON.stringify({ actualAmount: "2000.00", currency: "INR" }),
      }),
      fetch(`${apiBase}/payouts/${pInr.completedPayout.id}/reconciliation`, {
        method: "POST",
        headers: headers(fixtures.actors.ownerA.accessToken, fixtures.orgA.id),
        body: JSON.stringify({ actualAmount: "2000.00", currency: "INR" }),
      }),
    ]);
    const statuses = [r1.status, r2.status].sort((a, b) => a - b);
    assert.deepEqual(statuses, [201, 409]);

    const rUsd = await fetch(
      `${apiBase}/payouts/${pUsd.completedPayout.id}/reconciliation`,
      {
        method: "POST",
        headers: headers(fixtures.actors.ownerA.accessToken, fixtures.orgA.id),
        body: JSON.stringify({ actualAmount: "500.00", currency: "USD" }),
      },
    );
    assert.equal(rUsd.status, 201);
    const usdBody = (await rUsd.json()) as { data: { id: string } };

    // Cross-tenant access: Org B cannot read or modify Org A's reconciliation -> 404
    const crossDetail = await fetch(
      `${apiBase}/payouts/reconciliation/${usdBody.data.id}`,
      { headers: headers(fixtures.actors.ownerB.accessToken, fixtures.orgB.id) },
    );
    assert.equal(crossDetail.status, 404);

    // Details & Summary for Org A
    const detailRes = await fetch(
      `${apiBase}/payouts/reconciliation/${usdBody.data.id}`,
      { headers: headers(fixtures.actors.ownerA.accessToken, fixtures.orgA.id) },
    );
    assert.equal(detailRes.status, 200);
    const detailText = await detailRes.text();
    assert.ok(!detailText.includes("accountNumberEncrypted"));

    const summaryRes = await fetch(
      `${apiBase}/payouts/reconciliation/summary`,
      { headers: headers(fixtures.actors.ownerA.accessToken, fixtures.orgA.id) },
    );
    assert.equal(summaryRes.status, 200);
    const summaryBody = (await summaryRes.json()) as {
      data: {
        counts: { totalReconciledPayouts: number };
        totalsByCurrency: Array<{ currency: string; totalExpectedAmount: string }>;
      };
    };
    assert.ok(summaryBody.data.counts.totalReconciledPayouts >= 2);
    const currencies = summaryBody.data.totalsByCurrency.map((t) => t.currency);
    assert.ok(currencies.includes("INR"));
    assert.ok(currencies.includes("USD"));
  });
});
