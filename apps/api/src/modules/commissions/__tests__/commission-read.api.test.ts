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

describe("Phase 7.5 — Commission Listing, Details, History, Activities & Summary API Tests", () => {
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

  it("lists, searches, filters, sorts, and paginates commissions within the active organization", async () => {
    const partner = await prisma.partner.create({
      data: {
        organizationId: fixtures.orgA.id,
        partnerCode: "PRT-READ-001",
        partnerType: "BUSINESS",
        businessName: "Apex Channel Corp",
        taxId: "SECRET_TAX_ID_DO_NOT_EXPOSE",
        status: "ACTIVE",
        verificationStatus: "VERIFIED",
      },
    });

    const plan = await prisma.commissionPlan.create({
      data: {
        organizationId: fixtures.orgA.id,
        planCode: `PLN-RD-${randomUUID().slice(0, 6)}`,
        name: "Read Test Plan",
        status: "ACTIVE",
        effectiveFrom: new Date("2027-01-01T00:00:00.000Z"),
      },
    });

    const rulePct = await prisma.commissionRule.create({
      data: {
        organizationId: fixtures.orgA.id,
        commissionPlanId: plan.id,
        name: "10% Read Rule",
        calculationType: "PERCENTAGE",
        commissionValue: "10.0000",
        priority: 10,
        isActive: true,
      },
    });

    const ruleFixed = await prisma.commissionRule.create({
      data: {
        organizationId: fixtures.orgA.id,
        commissionPlanId: plan.id,
        name: "Fixed USD Rule",
        calculationType: "FIXED_AMOUNT",
        commissionValue: "200.0000",
        priority: 20,
        conditions: { currency: "USD" },
        isActive: true,
      },
    });

    const comm1 = await prisma.partnerCommission.create({
      data: {
        organizationId: fixtures.orgA.id,
        partnerId: partner.id,
        commissionPlanId: plan.id,
        commissionRuleId: rulePct.id,
        commissionReference: "COM-RD-001",
        sourceType: "INVOICE",
        sourceReferenceId: "INV-RD-100",
        sourceReferenceCode: "INV-2027-100",
        baseAmount: "10000.0000",
        commissionType: "PERCENTAGE",
        commissionRate: "10.0000",
        commissionAmount: "1000.0000",
        currency: "INR",
        calculationSnapshot: {
          calculationVersion: "1.0",
          calculationType: "PERCENTAGE",
          commissionAmount: "1000.00",
        },
        status: "APPROVED",
        earnedAt: new Date("2027-01-10T00:00:00.000Z"),
      },
    });

    // Approved addition (+150.0000) and pending deduction (must NOT affect effective sum)
    await prisma.commissionAdjustment.createMany({
      data: [
        {
          organizationId: fixtures.orgA.id,
          partnerCommissionId: comm1.id,
          adjustmentReference: "ADJ-RD-001",
          adjustmentType: "ADDITION",
          amount: "150.0000",
          reason: "Approved bonus",
          status: "APPROVED",
        },
        {
          organizationId: fixtures.orgA.id,
          partnerCommissionId: comm1.id,
          adjustmentReference: "ADJ-RD-002",
          adjustmentType: "DEDUCTION",
          amount: "50.0000",
          reason: "Pending deduction",
          status: "PENDING",
        },
      ],
    });

    await prisma.commissionStatusHistory.createMany({
      data: [
        {
          organizationId: fixtures.orgA.id,
          partnerCommissionId: comm1.id,
          previousStatus: null,
          newStatus: "PENDING_REVIEW",
          changedBy: fixtures.actors.ownerA.userId,
          reason: "Generated",
        },
        {
          organizationId: fixtures.orgA.id,
          partnerCommissionId: comm1.id,
          previousStatus: "PENDING_REVIEW",
          newStatus: "APPROVED",
          changedBy: fixtures.actors.ownerA.userId,
          reason: "Approved",
        },
      ],
    });

    await prisma.commissionActivity.create({
      data: {
        organizationId: fixtures.orgA.id,
        partnerCommissionId: comm1.id,
        actorUserId: fixtures.actors.ownerA.userId,
        activityType: "COMMISSION_APPROVED",
        description: "Approved COM-RD-001",
      },
    });

    // Second commission in USD + one CANCELLED commission in INR (excluded from totals)
    await prisma.partnerCommission.createMany({
      data: [
        {
          organizationId: fixtures.orgA.id,
          partnerId: partner.id,
          commissionPlanId: plan.id,
          commissionRuleId: ruleFixed.id,
          commissionReference: "COM-RD-002",
          sourceType: "MANUAL",
          sourceReferenceId: "MAN-USD-200",
          baseAmount: "5000.0000",
          commissionType: "FIXED_AMOUNT",
          commissionAmount: "200.0000",
          currency: "USD",
          calculationSnapshot: {
            calculationVersion: "1.0",
            calculationType: "FIXED_AMOUNT",
            commissionAmount: "200.00",
          },
          status: "PENDING_REVIEW",
          earnedAt: new Date("2027-01-12T00:00:00.000Z"),
        },
        {
          organizationId: fixtures.orgA.id,
          partnerId: partner.id,
          commissionPlanId: plan.id,
          commissionRuleId: rulePct.id,
          commissionReference: "COM-RD-003",
          sourceType: "MANUAL",
          sourceReferenceId: "MAN-CANC-300",
          baseAmount: "9999.0000",
          commissionType: "PERCENTAGE",
          commissionRate: "10.0000",
          commissionAmount: "999.9000",
          currency: "INR",
          calculationSnapshot: {
            calculationVersion: "1.0",
            calculationType: "PERCENTAGE",
            commissionAmount: "999.90",
          },
          status: "CANCELLED",
          earnedAt: new Date("2027-01-14T00:00:00.000Z"),
        },
      ],
    });

    // 1. Search by partner name & filter by status
    const listRes = await fetch(
      `${apiBase}/commissions?search=Apex&status=APPROVED&sortBy=commissionAmount&sortOrder=desc`,
      {
        headers: authHeaders(fixtures.actors.viewerA.accessToken, fixtures.orgA.id),
      },
    );
    assert.equal(listRes.status, 200);
    const listBody = (await listRes.json()) as {
      data: {
        items: Array<{ id: string; commissionReference: string }>;
        pagination: { total: number };
      };
    };
    assert.equal(listBody.data.pagination.total, 1);
    assert.equal(listBody.data.items[0]!.commissionReference, "COM-RD-001");

    // 2. Details endpoint + adjustment summary + no taxId leak + payout placeholder
    const detailsRes = await fetch(`${apiBase}/commissions/${comm1.id}`, {
      headers: authHeaders(fixtures.actors.viewerA.accessToken, fixtures.orgA.id),
    });
    assert.equal(detailsRes.status, 200);
    const detailsText = await detailsRes.text();
    assert.equal(detailsText.includes("SECRET_TAX_ID_DO_NOT_EXPOSE"), false);
    const detailsBody = JSON.parse(detailsText) as {
      data: {
        adjustmentSummary: {
          originalCommissionAmount: string;
          approvedAdditions: string;
          effectiveAdjustedAmount: string;
        };
        payouts: unknown[];
        payoutIntegrationStatus: string;
      };
    };
    assert.equal(
      detailsBody.data.adjustmentSummary.originalCommissionAmount,
      "1000.0000",
    );
    assert.equal(
      detailsBody.data.adjustmentSummary.approvedAdditions,
      "150.0000",
    );
    assert.equal(
      detailsBody.data.adjustmentSummary.effectiveAdjustedAmount,
      "1150.0000",
    );
    assert.deepEqual(detailsBody.data.payouts, []);
    assert.equal(detailsBody.data.payoutIntegrationStatus, "NOT_IMPLEMENTED");

    // 3. History & Activities pagination
    const histRes = await fetch(
      `${apiBase}/commissions/${comm1.id}/history?page=1&limit=10&sortOrder=asc`,
      {
        headers: authHeaders(fixtures.actors.viewerA.accessToken, fixtures.orgA.id),
      },
    );
    assert.equal(histRes.status, 200);
    const histBody = (await histRes.json()) as {
      data: {
        items: Array<{ newStatus: string }>;
        pagination: { total: number };
      };
    };
    assert.equal(histBody.data.pagination.total, 2);
    assert.equal(histBody.data.items[0]!.newStatus, "PENDING_REVIEW");
    assert.equal(histBody.data.items[1]!.newStatus, "APPROVED");

    const actRes = await fetch(
      `${apiBase}/commissions/${comm1.id}/activities?activityType=COMMISSION_APPROVED`,
      {
        headers: authHeaders(fixtures.actors.viewerA.accessToken, fixtures.orgA.id),
      },
    );
    assert.equal(actRes.status, 200);
    const actBody = (await actRes.json()) as {
      data: { pagination: { total: number } };
    };
    assert.equal(actBody.data.pagination.total, 1);

    // 4. Summary endpoint: multi-currency separated, CANCELLED excluded
    const sumRes = await fetch(`${apiBase}/commissions/summary`, {
      headers: authHeaders(fixtures.actors.viewerA.accessToken, fixtures.orgA.id),
    });
    assert.equal(sumRes.status, 200);
    const sumBody = (await sumRes.json()) as {
      data: {
        counts: {
          totalCommissions: number;
          approvedCount: number;
          pendingReviewCount: number;
          cancelledCount: number;
        };
        totalsByCurrency: Array<{
          currency: string;
          totalCalculatedAmount: string;
          totalEffectiveApprovedAmount: string;
        }>;
      };
    };
    assert.equal(sumBody.data.counts.totalCommissions, 3);
    assert.equal(sumBody.data.counts.approvedCount, 1);
    assert.equal(sumBody.data.counts.pendingReviewCount, 1);
    assert.equal(sumBody.data.counts.cancelledCount, 1);
    assert.equal(sumBody.data.totalsByCurrency.length, 2);
    const inr = sumBody.data.totalsByCurrency.find((c) => c.currency === "INR")!;
    const usd = sumBody.data.totalsByCurrency.find((c) => c.currency === "USD")!;
    assert.equal(inr.totalCalculatedAmount, "1000.0000");
    assert.equal(inr.totalEffectiveApprovedAmount, "1150.0000");
    assert.equal(usd.totalCalculatedAmount, "200.0000");

    // 5. Security & validation checks
    const badLimitRes = await fetch(`${apiBase}/commissions?limit=200`, {
      headers: authHeaders(fixtures.actors.viewerA.accessToken, fixtures.orgA.id),
    });
    assert.equal(badLimitRes.status, 400);

    const orgParamTamperRes = await fetch(
      `${apiBase}/commissions?organizationId=${fixtures.orgB.id}`,
      {
        headers: authHeaders(fixtures.actors.viewerA.accessToken, fixtures.orgA.id),
      },
    );
    assert.equal(orgParamTamperRes.status, 400);

    const crossDetailsRes = await fetch(`${apiBase}/commissions/${comm1.id}`, {
      headers: authHeaders(fixtures.actors.ownerB.accessToken, fixtures.orgB.id),
    });
    assert.equal(crossDetailsRes.status, 404);

    const crossHistRes = await fetch(
      `${apiBase}/commissions/${comm1.id}/history`,
      {
        headers: authHeaders(fixtures.actors.ownerB.accessToken, fixtures.orgB.id),
      },
    );
    assert.equal(crossHistRes.status, 404);

    const unauthRes = await fetch(`${apiBase}/commissions`);
    assert.equal(unauthRes.status, 401);
  });
});
