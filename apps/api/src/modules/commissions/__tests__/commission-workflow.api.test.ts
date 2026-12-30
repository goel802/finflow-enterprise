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

describe("Phase 7.4 — Commission Review, Approval, Rejection, Hold & Adjustments API Tests", () => {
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
    await prisma.commissionActivity.deleteMany({
      where: { organizationId: { in: orgIds } },
    });
    await prisma.commissionStatusHistory.deleteMany({
      where: { organizationId: { in: orgIds } },
    });
    await prisma.commissionAdjustment.deleteMany({
      where: { organizationId: { in: orgIds } },
    });
    await prisma.partnerCommission.deleteMany({
      where: { organizationId: { in: orgIds } },
    });
    await prisma.commissionRule.deleteMany({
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

  function authHeaders(token: string, orgId: string): Record<string, string> {
    return {
      "Content-Type": "application/json",
      Authorization: `Bearer ${token}`,
      [ORGANIZATION_ID_HEADER]: orgId,
    };
  }

  async function seedActivePartnerPlanRule(orgId: string) {
    const partner = await prisma.partner.create({
      data: {
        organizationId: orgId,
        partnerCode: `PRT-WF-${randomUUID().slice(0, 6)}`,
        partnerType: "BUSINESS",
        businessName: "Workflow Partner LLP",
        status: "ACTIVE",
        verificationStatus: "VERIFIED",
      },
    });

    await prisma.partnerBankAccount.create({
      data: {
        organizationId: orgId,
        partnerId: partner.id,
        accountHolderName: "Workflow Partner LLP",
        bankName: "HDFC Bank",
        accountNumberEncrypted: "v1:secret-iv:secret-tag:secret-cipher",
        accountNumberLast4: "9999",
        accountType: "CURRENT",
        isPrimary: true,
      },
    });

    const plan = await prisma.commissionPlan.create({
      data: {
        organizationId: orgId,
        planCode: `PLN-WF-${randomUUID().slice(0, 6)}`,
        name: "Workflow Plan",
        status: "ACTIVE",
        effectiveFrom: new Date("2027-01-01T00:00:00.000Z"),
      },
    });

    const rule = await prisma.commissionRule.create({
      data: {
        organizationId: orgId,
        commissionPlanId: plan.id,
        name: "10% Rule",
        calculationType: "PERCENTAGE",
        commissionValue: "10.0000",
        priority: 10,
        isActive: true,
      },
    });

    return { partner, plan, rule };
  }

  async function calculateCommission(
    token: string,
    orgId: string,
    partnerId: string,
    planId: string,
    baseAmount = "10000.00",
  ): Promise<string> {
    const res = await fetch(`${apiBase}/commissions/calculate`, {
      method: "POST",
      headers: authHeaders(token, orgId),
      body: JSON.stringify({
        partnerId,
        commissionPlanId: planId,
        sourceType: "MANUAL",
        sourceReferenceId: `TXN-${randomUUID().slice(0, 8)}`,
        baseAmount,
        currency: "INR",
        earnedAt: "2027-01-15T10:00:00.000Z",
      }),
    });
    assert.equal(res.status, 201);
    const body = (await res.json()) as { data: { id: string } };
    return body.data.id;
  }

  it("supports pending-review listing, safe review details, concurrent approval protection, and history/activity", async () => {
    const { partner, plan } = await seedActivePartnerPlanRule(fixtures.orgA.id);
    const commId = await calculateCommission(
      fixtures.actors.ownerA.accessToken,
      fixtures.orgA.id,
      partner.id,
      plan.id,
    );

    const listRes = await fetch(`${apiBase}/commissions/pending-review`, {
      headers: authHeaders(fixtures.actors.viewerA.accessToken, fixtures.orgA.id),
    });
    assert.equal(listRes.status, 200);
    const listBody = (await listRes.json()) as {
      data: { items: Array<{ id: string }> };
    };
    assert.ok(listBody.data.items.some((i) => i.id === commId));

    const detailsRes = await fetch(`${apiBase}/commissions/${commId}/review`, {
      headers: authHeaders(fixtures.actors.viewerA.accessToken, fixtures.orgA.id),
    });
    assert.equal(detailsRes.status, 200);
    const detailsText = await detailsRes.text();
    assert.equal(detailsText.includes("secret-cipher"), false);
    assert.equal(detailsText.includes("accountNumberEncrypted"), false);

    // Concurrent approval attempts: exactly 1 succeeds (200), 2 fail (409)
    const concurrent = await Promise.all(
      [1, 2, 3].map(() =>
        fetch(`${apiBase}/commissions/${commId}/approve`, {
          method: "POST",
          headers: authHeaders(
            fixtures.actors.ownerA.accessToken,
            fixtures.orgA.id,
          ),
          body: JSON.stringify({ remarks: "Approved concurrently" }),
        }),
      ),
    );
    const statuses = concurrent.map((r) => r.status).sort();
    assert.deepEqual(statuses, [200, 409, 409]);

    // Duplicate approval rejected
    const dupRes = await fetch(`${apiBase}/commissions/${commId}/approve`, {
      method: "POST",
      headers: authHeaders(fixtures.actors.ownerA.accessToken, fixtures.orgA.id),
      body: JSON.stringify({}),
    });
    assert.equal(dupRes.status, 409);

    const historyCount = await prisma.commissionStatusHistory.count({
      where: { partnerCommissionId: commId, newStatus: "APPROVED" },
    });
    assert.equal(historyCount, 1);
  });

  it("supports rejection, hold, release-hold (back to PENDING_REVIEW), and blocks invalid transitions", async () => {
    const { partner, plan } = await seedActivePartnerPlanRule(fixtures.orgA.id);
    const commRejectId = await calculateCommission(
      fixtures.actors.ownerA.accessToken,
      fixtures.orgA.id,
      partner.id,
      plan.id,
    );
    const commHoldId = await calculateCommission(
      fixtures.actors.ownerA.accessToken,
      fixtures.orgA.id,
      partner.id,
      plan.id,
    );

    // Missing rejection reason -> 400
    const badRejectRes = await fetch(
      `${apiBase}/commissions/${commRejectId}/reject`,
      {
        method: "POST",
        headers: authHeaders(
          fixtures.actors.ownerA.accessToken,
          fixtures.orgA.id,
        ),
        body: JSON.stringify({}),
      },
    );
    assert.equal(badRejectRes.status, 400);

    // Valid rejection
    const rejectRes = await fetch(
      `${apiBase}/commissions/${commRejectId}/reject`,
      {
        method: "POST",
        headers: authHeaders(
          fixtures.actors.ownerA.accessToken,
          fixtures.orgA.id,
        ),
        body: JSON.stringify({ reason: "Invalid source transaction" }),
      },
    );
    assert.equal(rejectRes.status, 200);

    // Cannot approve rejected commission
    const approveRejectedRes = await fetch(
      `${apiBase}/commissions/${commRejectId}/approve`,
      {
        method: "POST",
        headers: authHeaders(
          fixtures.actors.ownerA.accessToken,
          fixtures.orgA.id,
        ),
        body: JSON.stringify({}),
      },
    );
    assert.equal(approveRejectedRes.status, 409);

    // Hold -> cannot approve while ON_HOLD -> release-hold -> PENDING_REVIEW (not APPROVED!)
    const holdRes = await fetch(`${apiBase}/commissions/${commHoldId}/hold`, {
      method: "POST",
      headers: authHeaders(fixtures.actors.ownerA.accessToken, fixtures.orgA.id),
      body: JSON.stringify({ reason: "Awaiting supporting docs" }),
    });
    assert.equal(holdRes.status, 200);

    const approveHeldRes = await fetch(
      `${apiBase}/commissions/${commHoldId}/approve`,
      {
        method: "POST",
        headers: authHeaders(
          fixtures.actors.ownerA.accessToken,
          fixtures.orgA.id,
        ),
        body: JSON.stringify({}),
      },
    );
    assert.equal(approveHeldRes.status, 409);

    const releaseRes = await fetch(
      `${apiBase}/commissions/${commHoldId}/release-hold`,
      {
        method: "POST",
        headers: authHeaders(
          fixtures.actors.ownerA.accessToken,
          fixtures.orgA.id,
        ),
        body: JSON.stringify({ remarks: "Docs verified" }),
      },
    );
    assert.equal(releaseRes.status, 200);
    const releasedBody = (await releaseRes.json()) as {
      data: { status: string };
    };
    assert.equal(releasedBody.data.status, "PENDING_REVIEW");
  });

  it("manages adjustments (ADDITION, DEDUCTION, REVERSAL), preserves original amount, and protects paidAmount", async () => {
    const { partner, plan } = await seedActivePartnerPlanRule(fixtures.orgA.id);
    const commId = await calculateCommission(
      fixtures.actors.ownerA.accessToken,
      fixtures.orgA.id,
      partner.id,
      plan.id,
      "10000.00", // 10% = 1000.00
    );

    // Approve commission first
    const approveRes = await fetch(`${apiBase}/commissions/${commId}/approve`, {
      method: "POST",
      headers: authHeaders(fixtures.actors.ownerA.accessToken, fixtures.orgA.id),
      body: JSON.stringify({}),
    });
    assert.equal(approveRes.status, 200);

    // Request ADDITION 250.00
    const addRes = await fetch(`${apiBase}/commissions/${commId}/adjustments`, {
      method: "POST",
      headers: authHeaders(fixtures.actors.ownerA.accessToken, fixtures.orgA.id),
      body: JSON.stringify({
        adjustmentType: "ADDITION",
        amount: "250.00",
        reason: "Bonus adjustment",
      }),
    });
    assert.equal(addRes.status, 201);
    const addBody = (await addRes.json()) as { data: { id: string } };

    // Concurrent adjustment approval: 1 succeeds (200), 2 fail (409)
    const concAdj = await Promise.all(
      [1, 2, 3].map(() =>
        fetch(
          `${apiBase}/commissions/${commId}/adjustments/${addBody.data.id}/approve`,
          {
            method: "POST",
            headers: authHeaders(
              fixtures.actors.ownerA.accessToken,
              fixtures.orgA.id,
            ),
            body: JSON.stringify({}),
          },
        ),
      ),
    );
    assert.deepEqual(
      concAdj.map((r) => r.status).sort(),
      [200, 409, 409],
    );

    // Request DEDUCTION 100.00 & approve -> net should be 1000 + 250 - 100 = 1150.0000; original stays 1000.0000
    const dedRes = await fetch(`${apiBase}/commissions/${commId}/adjustments`, {
      method: "POST",
      headers: authHeaders(fixtures.actors.ownerA.accessToken, fixtures.orgA.id),
      body: JSON.stringify({
        adjustmentType: "DEDUCTION",
        amount: "100.00",
        reason: "Fee deduction",
      }),
    });
    assert.equal(dedRes.status, 201);
    const dedBody = (await dedRes.json()) as { data: { id: string } };

    const appDedRes = await fetch(
      `${apiBase}/commissions/${commId}/adjustments/${dedBody.data.id}/approve`,
      {
        method: "POST",
        headers: authHeaders(
          fixtures.actors.ownerA.accessToken,
          fixtures.orgA.id,
        ),
        body: JSON.stringify({}),
      },
    );
    assert.equal(appDedRes.status, 200);

    const adjListRes = await fetch(
      `${apiBase}/commissions/${commId}/adjustments`,
      {
        headers: authHeaders(
          fixtures.actors.viewerA.accessToken,
          fixtures.orgA.id,
        ),
      },
    );
    assert.equal(adjListRes.status, 200);
    const adjListBody = (await adjListRes.json()) as {
      data: {
        balance: {
          originalAmount: string;
          netCommissionAmount: string;
        };
      };
    };
    assert.equal(adjListBody.data.balance.originalAmount, "1000.0000");
    assert.equal(adjListBody.data.balance.netCommissionAmount, "1150.0000");

    // Simulate partially paid (paidAmount = 1000.0000), then REVERSAL of 500.00 must be blocked (1150 - 500 < 1000)
    await prisma.partnerCommission.update({
      where: { id: commId },
      data: { status: "PARTIALLY_PAID", paidAmount: "1000.0000" },
    });

    const revRes = await fetch(`${apiBase}/commissions/${commId}/adjustments`, {
      method: "POST",
      headers: authHeaders(fixtures.actors.ownerA.accessToken, fixtures.orgA.id),
      body: JSON.stringify({
        adjustmentType: "REVERSAL",
        amount: "500.00",
        reason: "Excessive reversal",
      }),
    });
    assert.equal(revRes.status, 201);
    const revBody = (await revRes.json()) as { data: { id: string } };

    const appRevRes = await fetch(
      `${apiBase}/commissions/${commId}/adjustments/${revBody.data.id}/approve`,
      {
        method: "POST",
        headers: authHeaders(
          fixtures.actors.ownerA.accessToken,
          fixtures.orgA.id,
        ),
        body: JSON.stringify({}),
      },
    );
    assert.equal(appRevRes.status, 409);

    // Rejecting that reversal succeeds
    const rejRevRes = await fetch(
      `${apiBase}/commissions/${commId}/adjustments/${revBody.data.id}/reject`,
      {
        method: "POST",
        headers: authHeaders(
          fixtures.actors.ownerA.accessToken,
          fixtures.orgA.id,
        ),
        body: JSON.stringify({ reason: "Cannot reverse already paid portion" }),
      },
    );
    assert.equal(rejRevRes.status, 200);
  });

  it("enforces authentication, RBAC, and cross-tenant isolation on workflow & adjustment endpoints", async () => {
    const { partner, plan } = await seedActivePartnerPlanRule(fixtures.orgA.id);
    const commId = await calculateCommission(
      fixtures.actors.ownerA.accessToken,
      fixtures.orgA.id,
      partner.id,
      plan.id,
    );

    // Unauthenticated -> 401
    const unauthRes = await fetch(`${apiBase}/commissions/pending-review`);
    assert.equal(unauthRes.status, 401);

    // Viewer lacks commissions.approve -> 403
    const viewerApproveRes = await fetch(
      `${apiBase}/commissions/${commId}/approve`,
      {
        method: "POST",
        headers: authHeaders(
          fixtures.actors.viewerA.accessToken,
          fixtures.orgA.id,
        ),
        body: JSON.stringify({}),
      },
    );
    assert.equal(viewerApproveRes.status, 403);

    // Cross-tenant OrgB cannot review or approve OrgA commission -> 404
    const crossReviewRes = await fetch(
      `${apiBase}/commissions/${commId}/review`,
      {
        headers: authHeaders(
          fixtures.actors.ownerB.accessToken,
          fixtures.orgB.id,
        ),
      },
    );
    assert.equal(crossReviewRes.status, 404);

    const crossApproveRes = await fetch(
      `${apiBase}/commissions/${commId}/approve`,
      {
        method: "POST",
        headers: authHeaders(
          fixtures.actors.ownerB.accessToken,
          fixtures.orgB.id,
        ),
        body: JSON.stringify({}),
      },
    );
    assert.equal(crossApproveRes.status, 404);
  });
});
