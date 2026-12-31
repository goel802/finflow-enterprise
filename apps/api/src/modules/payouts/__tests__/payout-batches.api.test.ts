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

describe("Phase 8.3 — Payout Batch Creation & Management API Tests", () => {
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

  async function seedPartnerAndPlan(
    orgId: string,
    status: "ACTIVE" | "INACTIVE" = "ACTIVE",
  ) {
    const partner = await prisma.partner.create({
      data: {
        organizationId: orgId,
        partnerCode: `PRT-PB-${randomUUID().slice(0, 6)}`,
        partnerType: "BUSINESS",
        businessName: `Batch Partner ${randomUUID().slice(0, 4)}`,
        status,
        verificationStatus: "VERIFIED",
      },
    });
    const plan = await prisma.commissionPlan.create({
      data: {
        organizationId: orgId,
        planCode: `PLN-PB-${randomUUID().slice(0, 6)}`,
        name: "Batch Plan",
        status: "ACTIVE",
        effectiveFrom: new Date("2027-01-01T00:00:00.000Z"),
      },
    });
    return { partner, plan };
  }

  async function createCommission(params: {
    orgId: string;
    partnerId: string;
    planId: string;
    amount: string;
    currency?: string;
    status?: "APPROVED" | "PENDING_REVIEW";
  }) {
    return prisma.partnerCommission.create({
      data: {
        organizationId: params.orgId,
        partnerId: params.partnerId,
        commissionPlanId: params.planId,
        commissionReference: `COM-PB-${randomUUID().slice(0, 8)}`,
        sourceType: "MANUAL",
        sourceReferenceId: `TXN-${randomUUID().slice(0, 8)}`,
        baseAmount: "10000.0000",
        commissionType: "PERCENTAGE",
        commissionRate: "10.0000",
        commissionAmount: params.amount,
        currency: params.currency ?? "INR",
        calculationSnapshot: { version: "1.0" },
        status: params.status ?? "APPROVED",
        earnedAt: new Date("2027-01-15T00:00:00.000Z"),
      },
    });
  }

  it("groups commissions by partner, incorporates approved adjustments with Decimal precision, and validates batch totals", async () => {
    const { partner: partner1, plan } = await seedPartnerAndPlan(
      fixtures.orgA.id,
    );
    const { partner: partner2 } = await seedPartnerAndPlan(fixtures.orgA.id);

    const c1 = await createCommission({
      orgId: fixtures.orgA.id,
      partnerId: partner1.id,
      planId: plan.id,
      amount: "5000.2500",
    });
    await prisma.commissionAdjustment.create({
      data: {
        organizationId: fixtures.orgA.id,
        partnerCommissionId: c1.id,
        adjustmentReference: `ADJ-${randomUUID().slice(0, 6)}`,
        adjustmentType: "ADDITION",
        amount: "250.5000",
        reason: "Bonus",
        status: "APPROVED",
      },
    });
    const c2 = await createCommission({
      orgId: fixtures.orgA.id,
      partnerId: partner1.id,
      planId: plan.id,
      amount: "3000.0000",
    });
    const c3 = await createCommission({
      orgId: fixtures.orgA.id,
      partnerId: partner2.id,
      planId: plan.id,
      amount: "7000.0000",
    });

    const res = await fetch(`${apiBase}/payouts/batches`, {
      method: "POST",
      headers: headers(
        fixtures.actors.financeExecutiveA.accessToken,
        fixtures.orgA.id,
      ),
      body: JSON.stringify({
        batchName: "Dec 2026 Multi-Partner Batch",
        currency: "INR",
        scheduledDate: "2027-01-31T00:00:00.000Z",
        commissionIds: [c1.id, c2.id, c3.id],
      }),
    });
    assert.equal(res.status, 201);
    const body = (await res.json()) as {
      data: {
        id: string;
        status: string;
        totalAmount: string;
        totalPayouts: number;
        totalCommissionItems: number;
        payouts: Array<{
          partner: { id: string };
          grossAmount: string;
          adjustmentAmount: string;
          netAmount: string;
          items: unknown[];
        }>;
      };
    };

    assert.equal(body.data.status, "DRAFT");
    assert.equal(body.data.totalPayouts, 2);
    assert.equal(body.data.totalCommissionItems, 3);
    assert.equal(body.data.totalAmount, "15250.7500");

    const p1 = body.data.payouts.find((p) => p.partner.id === partner1.id)!;
    const p2 = body.data.payouts.find((p) => p.partner.id === partner2.id)!;
    assert.equal(p1.grossAmount, "8000.2500");
    assert.equal(p1.adjustmentAmount, "250.5000");
    assert.equal(p1.netAmount, "8250.7500");
    assert.equal(p1.items.length, 2);
    assert.equal(p2.netAmount, "7000.0000");
    assert.equal(p2.items.length, 1);

    const listRes = await fetch(
      `${apiBase}/payouts/batches?search=Multi-Partner&status=DRAFT`,
      {
        headers: headers(fixtures.actors.viewerA.accessToken, fixtures.orgA.id),
      },
    );
    assert.equal(listRes.status, 200);
    const listBody = (await listRes.json()) as {
      data: { items: Array<{ id: string }> };
    };
    assert.ok(listBody.data.items.some((b) => b.id === body.data.id));
  });

  it("supports idempotent batch creation, detects payload mismatch, and prevents concurrent duplicate allocations", async () => {
    const { partner, plan } = await seedPartnerAndPlan(fixtures.orgA.id);
    const c1 = await createCommission({
      orgId: fixtures.orgA.id,
      partnerId: partner.id,
      planId: plan.id,
      amount: "1000.0000",
    });
    const c2 = await createCommission({
      orgId: fixtures.orgA.id,
      partnerId: partner.id,
      planId: plan.id,
      amount: "2000.0000",
    });

    const idemKey = `idem-${randomUUID()}`;
    const payload = {
      batchName: "Idempotent Batch",
      currency: "INR",
      commissionIds: [c1.id],
    };

    const firstRes = await fetch(`${apiBase}/payouts/batches`, {
      method: "POST",
      headers: headers(
        fixtures.actors.ownerA.accessToken,
        fixtures.orgA.id,
        { "Idempotency-Key": idemKey },
      ),
      body: JSON.stringify(payload),
    });
    assert.equal(firstRes.status, 201);
    const firstBody = (await firstRes.json()) as { data: { id: string } };

    const replayRes = await fetch(`${apiBase}/payouts/batches`, {
      method: "POST",
      headers: headers(
        fixtures.actors.ownerA.accessToken,
        fixtures.orgA.id,
        { "Idempotency-Key": idemKey },
      ),
      body: JSON.stringify(payload),
    });
    assert.equal(replayRes.status, 200);
    const replayBody = (await replayRes.json()) as { data: { id: string } };
    assert.equal(replayBody.data.id, firstBody.data.id);

    const mismatchRes = await fetch(`${apiBase}/payouts/batches`, {
      method: "POST",
      headers: headers(
        fixtures.actors.ownerA.accessToken,
        fixtures.orgA.id,
        { "Idempotency-Key": idemKey },
      ),
      body: JSON.stringify({
        batchName: "Different Name",
        currency: "INR",
        commissionIds: [c1.id],
      }),
    });
    assert.equal(mismatchRes.status, 409);

    const concurrent = await Promise.all(
      [1, 2, 3].map((i) =>
        fetch(`${apiBase}/payouts/batches`, {
          method: "POST",
          headers: headers(
            fixtures.actors.ownerA.accessToken,
            fixtures.orgA.id,
          ),
          body: JSON.stringify({
            batchName: `Concurrent Batch ${i}`,
            currency: "INR",
            commissionIds: [c2.id],
          }),
        }),
      ),
    );
    assert.deepEqual(
      concurrent.map((r) => r.status).sort(),
      [201, 409, 409],
    );
  });

  it("updates draft batches, cancels draft batches preserving history, and releases commissions for re-batching", async () => {
    const { partner, plan } = await seedPartnerAndPlan(fixtures.orgA.id);
    const c1 = await createCommission({
      orgId: fixtures.orgA.id,
      partnerId: partner.id,
      planId: plan.id,
      amount: "4000.0000",
    });

    const createRes = await fetch(`${apiBase}/payouts/batches`, {
      method: "POST",
      headers: headers(fixtures.actors.ownerA.accessToken, fixtures.orgA.id),
      body: JSON.stringify({
        batchName: "Draft Before Edit",
        currency: "INR",
        commissionIds: [c1.id],
      }),
    });
    assert.equal(createRes.status, 201);
    const batchId = ((await createRes.json()) as { data: { id: string } }).data
      .id;

    const patchRes = await fetch(`${apiBase}/payouts/batches/${batchId}`, {
      method: "PATCH",
      headers: headers(fixtures.actors.ownerA.accessToken, fixtures.orgA.id),
      body: JSON.stringify({ batchName: "Draft After Edit" }),
    });
    assert.equal(patchRes.status, 200);

    const badPatchRes = await fetch(`${apiBase}/payouts/batches/${batchId}`, {
      method: "PATCH",
      headers: headers(fixtures.actors.ownerA.accessToken, fixtures.orgA.id),
      body: JSON.stringify({ totalAmount: "999999.00" }),
    });
    assert.equal(badPatchRes.status, 400);

    const cancelRes = await fetch(
      `${apiBase}/payouts/batches/${batchId}/cancel`,
      {
        method: "POST",
        headers: headers(fixtures.actors.ownerA.accessToken, fixtures.orgA.id),
        body: JSON.stringify({ reason: "Incorrect batch selection" }),
      },
    );
    assert.equal(cancelRes.status, 200);
    const cancelBody = (await cancelRes.json()) as {
      data: {
        status: string;
        payouts: Array<{ items: Array<{ isActive: boolean }> }>;
      };
    };
    assert.equal(cancelBody.data.status, "CANCELLED");
    assert.equal(cancelBody.data.payouts[0]!.items[0]!.isActive, false);

    const updateCancelledRes = await fetch(
      `${apiBase}/payouts/batches/${batchId}`,
      {
        method: "PATCH",
        headers: headers(fixtures.actors.ownerA.accessToken, fixtures.orgA.id),
        body: JSON.stringify({ batchName: "Should Fail" }),
      },
    );
    assert.equal(updateCancelledRes.status, 409);

    const rebatchRes = await fetch(`${apiBase}/payouts/batches`, {
      method: "POST",
      headers: headers(fixtures.actors.ownerA.accessToken, fixtures.orgA.id),
      body: JSON.stringify({
        batchName: "Re-batched Commission",
        currency: "INR",
        commissionIds: [c1.id],
      }),
    });
    assert.equal(rebatchRes.status, 201);
  });

  it("rejects invalid inputs, ineligible commissions, mixed currencies, inactive partners, unauthorized roles, and cross-tenant access", async () => {
    const { partner: activePartner, plan } = await seedPartnerAndPlan(
      fixtures.orgA.id,
      "ACTIVE",
    );
    const { partner: inactivePartner } = await seedPartnerAndPlan(
      fixtures.orgA.id,
      "INACTIVE",
    );
    const { partner: partnerB, plan: planB } = await seedPartnerAndPlan(
      fixtures.orgB.id,
      "ACTIVE",
    );

    const pendingComm = await createCommission({
      orgId: fixtures.orgA.id,
      partnerId: activePartner.id,
      planId: plan.id,
      amount: "1000.0000",
      status: "PENDING_REVIEW",
    });
    const usdComm = await createCommission({
      orgId: fixtures.orgA.id,
      partnerId: activePartner.id,
      planId: plan.id,
      amount: "500.0000",
      currency: "USD",
    });
    const inactivePartnerComm = await createCommission({
      orgId: fixtures.orgA.id,
      partnerId: inactivePartner.id,
      planId: plan.id,
      amount: "500.0000",
    });
    const commB = await createCommission({
      orgId: fixtures.orgB.id,
      partnerId: partnerB.id,
      planId: planB.id,
      amount: "1000.0000",
    });

    const hA = headers(fixtures.actors.ownerA.accessToken, fixtures.orgA.id);

    assert.equal(
      (
        await fetch(`${apiBase}/payouts/batches`, {
          method: "POST",
          headers: hA,
          body: JSON.stringify({
            batchName: "Empty",
            currency: "INR",
            commissionIds: [],
          }),
        })
      ).status,
      400,
    );

    assert.equal(
      (
        await fetch(`${apiBase}/payouts/batches`, {
          method: "POST",
          headers: hA,
          body: JSON.stringify({
            batchName: "Dupes",
            currency: "INR",
            commissionIds: [pendingComm.id, pendingComm.id],
          }),
        })
      ).status,
      400,
    );

    assert.equal(
      (
        await fetch(`${apiBase}/payouts/batches`, {
          method: "POST",
          headers: hA,
          body: JSON.stringify({
            batchName: "Pending",
            currency: "INR",
            commissionIds: [pendingComm.id],
          }),
        })
      ).status,
      409,
    );

    assert.equal(
      (
        await fetch(`${apiBase}/payouts/batches`, {
          method: "POST",
          headers: hA,
          body: JSON.stringify({
            batchName: "Mixed Currency",
            currency: "INR",
            commissionIds: [usdComm.id],
          }),
        })
      ).status,
      422,
    );

    assert.equal(
      (
        await fetch(`${apiBase}/payouts/batches`, {
          method: "POST",
          headers: hA,
          body: JSON.stringify({
            batchName: "Inactive Partner",
            currency: "INR",
            commissionIds: [inactivePartnerComm.id],
          }),
        })
      ).status,
      422,
    );

    assert.equal(
      (
        await fetch(`${apiBase}/payouts/batches`, {
          method: "POST",
          headers: hA,
          body: JSON.stringify({
            batchName: "Cross Tenant",
            currency: "INR",
            commissionIds: [commB.id],
          }),
        })
      ).status,
      404,
    );

    assert.equal(
      (
        await fetch(`${apiBase}/payouts/batches`, {
          method: "POST",
          headers: headers(
            fixtures.actors.viewerA.accessToken,
            fixtures.orgA.id,
          ),
          body: JSON.stringify({
            batchName: "Viewer Denied",
            currency: "INR",
            commissionIds: [usdComm.id],
          }),
        })
      ).status,
      403,
    );

    assert.equal(
      (
        await fetch(`${apiBase}/payouts/batches`, {
          method: "GET",
        })
      ).status,
      401,
    );
  });
});
