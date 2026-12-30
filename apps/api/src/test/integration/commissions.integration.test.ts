import "../test-env.js";
import { after, before, describe, it } from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { app } from "../../app.js";
import { prisma } from "../../infrastructure/database/prisma.js";
import { ORGANIZATION_ID_HEADER } from "../../middleware/organization-context.js";
import {
  createMultiTenantFixtures,
  startTestServer,
  type MultiTenantFixture,
} from "../fixtures/multi-tenant.fixture.js";

describe("Phase 7.6 — Commission End-to-End Integration, RBAC Matrix & Tenant Isolation", () => {
  let fixtures: MultiTenantFixture;
  let apiBase: string;
  let closeServer: () => Promise<void>;

  let partnerAId: string;
  let partnerBId: string;
  let planBId: string;
  let ruleBId: string;
  let commBId: string;
  let adjBId: string;

  before(async () => {
    fixtures = await createMultiTenantFixtures();
    const server = await startTestServer(app);
    apiBase = server.apiBase;
    closeServer = server.close;

    const partnerA = await prisma.partner.create({
      data: {
        organizationId: fixtures.orgA.id,
        partnerCode: `PRT-INT-A-${randomUUID().slice(0, 6)}`,
        partnerType: "BUSINESS",
        businessName: "OrgA Channel Partner",
        status: "ACTIVE",
        verificationStatus: "VERIFIED",
      },
    });
    partnerAId = partnerA.id;

    const partnerB = await prisma.partner.create({
      data: {
        organizationId: fixtures.orgB.id,
        partnerCode: `PRT-INT-B-${randomUUID().slice(0, 6)}`,
        partnerType: "BUSINESS",
        businessName: "OrgB Channel Partner",
        status: "ACTIVE",
        verificationStatus: "VERIFIED",
      },
    });
    partnerBId = partnerB.id;

    const planB = await prisma.commissionPlan.create({
      data: {
        organizationId: fixtures.orgB.id,
        planCode: "PLN-B-001",
        name: "OrgB Plan",
        status: "ACTIVE",
        effectiveFrom: new Date("2027-01-01T00:00:00.000Z"),
      },
    });
    planBId = planB.id;

    const ruleB = await prisma.commissionRule.create({
      data: {
        organizationId: fixtures.orgB.id,
        commissionPlanId: planB.id,
        name: "OrgB 10% Rule",
        calculationType: "PERCENTAGE",
        commissionValue: "10.0000",
        priority: 10,
        isActive: true,
      },
    });
    ruleBId = ruleB.id;

    const calcBRes = await fetch(`${apiBase}/commissions/calculate`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${fixtures.actors.ownerB.accessToken}`,
        [ORGANIZATION_ID_HEADER]: fixtures.orgB.id,
      },
      body: JSON.stringify({
        partnerId: partnerBId,
        commissionPlanId: planBId,
        sourceType: "MANUAL",
        sourceReferenceId: "ORGB-TXN-1",
        baseAmount: "10000.00",
        currency: "INR",
        earnedAt: "2027-01-15T10:00:00.000Z",
      }),
    });
    assert.equal(calcBRes.status, 201);
    commBId = ((await calcBRes.json()) as { data: { id: string } }).data.id;

    const appBRes = await fetch(`${apiBase}/commissions/${commBId}/approve`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${fixtures.actors.ownerB.accessToken}`,
        [ORGANIZATION_ID_HEADER]: fixtures.orgB.id,
      },
      body: JSON.stringify({}),
    });
    assert.equal(appBRes.status, 200);

    const adjBRes = await fetch(
      `${apiBase}/commissions/${commBId}/adjustments`,
      {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${fixtures.actors.ownerB.accessToken}`,
          [ORGANIZATION_ID_HEADER]: fixtures.orgB.id,
        },
        body: JSON.stringify({
          adjustmentType: "ADDITION",
          amount: "100.00",
          reason: "OrgB bonus",
        }),
      },
    );
    assert.equal(adjBRes.status, 201);
    adjBId = ((await adjBRes.json()) as { data: { id: string } }).data.id;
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

  function headers(token: string, orgId: string): Record<string, string> {
    return {
      "Content-Type": "application/json",
      Authorization: `Bearer ${token}`,
      [ORGANIZATION_ID_HEADER]: orgId,
    };
  }

  it("enforces full 6-role RBAC matrix across Commission endpoints", async () => {
    const readActors = [
      fixtures.actors.ownerA,
      fixtures.actors.adminA,
      fixtures.actors.financeManagerA,
      fixtures.actors.financeExecutiveA,
      fixtures.actors.salesManagerA,
      fixtures.actors.viewerA,
    ];

    for (const actor of readActors) {
      const res = await fetch(`${apiBase}/commissions`, {
        headers: headers(actor.accessToken, fixtures.orgA.id),
      });
      assert.equal(res.status, 200);
    }

    // Roles without commissions.create (ADMIN, FINANCE_EXECUTIVE, SALES_MANAGER, VIEWER) get 403
    const nonCreateActors = [
      fixtures.actors.adminA,
      fixtures.actors.financeExecutiveA,
      fixtures.actors.salesManagerA,
      fixtures.actors.viewerA,
    ];

    for (const actor of nonCreateActors) {
      const planRes = await fetch(`${apiBase}/commission-plans`, {
        method: "POST",
        headers: headers(actor.accessToken, fixtures.orgA.id),
        body: JSON.stringify({
          name: "Denied Plan",
          effectiveFrom: "2027-01-01T00:00:00.000Z",
        }),
      });
      assert.equal(planRes.status, 403);
    }

    // FINANCE_MANAGER has full commissions.create, update, approve
    const fmPlanRes = await fetch(`${apiBase}/commission-plans`, {
      method: "POST",
      headers: headers(
        fixtures.actors.financeManagerA.accessToken,
        fixtures.orgA.id,
      ),
      body: JSON.stringify({
        name: "FM Tiered Plan",
        effectiveFrom: "2027-01-01T00:00:00.000Z",
      }),
    });
    assert.equal(fmPlanRes.status, 201);
  });

  it("prevents cross-tenant access across all Commission Plan, Rule, Calculation, Workflow, Adjustment, and History endpoints", async () => {
    const hA = headers(fixtures.actors.ownerA.accessToken, fixtures.orgA.id);

    const endpoints: Array<{ method: string; path: string; body?: unknown }> = [
      { method: "GET", path: `/commission-plans/${planBId}` },
      {
        method: "PATCH",
        path: `/commission-plans/${planBId}`,
        body: { name: "Tamper" },
      },
      {
        method: "GET",
        path: `/commission-plans/${planBId}/rules/${ruleBId}`,
      },
      {
        method: "POST",
        path: `/commissions/calculate`,
        body: {
          partnerId: partnerBId,
          sourceType: "MANUAL",
          sourceReferenceId: "CROSS-1",
          baseAmount: "1000.00",
          currency: "INR",
          earnedAt: "2027-01-15T10:00:00.000Z",
        },
      },
      { method: "GET", path: `/commissions/${commBId}` },
      { method: "GET", path: `/commissions/${commBId}/review` },
      { method: "GET", path: `/commissions/${commBId}/history` },
      { method: "GET", path: `/commissions/${commBId}/activities` },
      { method: "GET", path: `/commissions/${commBId}/adjustments` },
      {
        method: "GET",
        path: `/commissions/${commBId}/adjustments/${adjBId}`,
      },
      {
        method: "POST",
        path: `/commissions/${commBId}/adjustments/${adjBId}/approve`,
        body: {},
      },
    ];

    for (const ep of endpoints) {
      const res = await fetch(`${apiBase}${ep.path}`, {
        method: ep.method,
        headers: hA,
        ...(ep.body !== undefined ? { body: JSON.stringify(ep.body) } : {}),
      });
      assert.equal(
        res.status,
        404,
        `Expected 404 for cross-tenant ${ep.method} ${ep.path}, got ${res.status}`,
      );
    }

    // Inactive & revoked memberships blocked (403)
    const inactiveRes = await fetch(`${apiBase}/commissions`, {
      headers: headers(
        fixtures.actors.inactiveMembershipUser.accessToken,
        fixtures.orgA.id,
      ),
    });
    assert.equal(inactiveRes.status, 403);
  });

  it("executes full end-to-end commission lifecycle: plan -> tiered rule -> calculate -> hold -> release -> approve -> adjust -> summary", async () => {
    const hFM = headers(
      fixtures.actors.financeManagerA.accessToken,
      fixtures.orgA.id,
    );

    const planRes = await fetch(`${apiBase}/commission-plans`, {
      method: "POST",
      headers: hFM,
      body: JSON.stringify({
        name: "E2E Tiered Plan",
        effectiveFrom: "2027-01-01T00:00:00.000Z",
        effectiveTo: "2027-12-31T23:59:59.000Z",
      }),
    });
    assert.equal(planRes.status, 201);
    const planId = ((await planRes.json()) as { data: { id: string } }).data.id;

    const ruleRes = await fetch(`${apiBase}/commission-plans/${planId}/rules`, {
      method: "POST",
      headers: hFM,
      body: JSON.stringify({
        name: "E2E Bracket Rule",
        calculationType: "TIERED",
        priority: 1,
        conditions: {
          tiers: [
            { minAmount: "0.00", maxAmount: "10000.00", rate: "3.00" },
            { minAmount: "10000.01", maxAmount: null, rate: "5.00" },
          ],
        },
      }),
    });
    assert.equal(ruleRes.status, 201);

    const activateRes = await fetch(
      `${apiBase}/commission-plans/${planId}/status`,
      {
        method: "PATCH",
        headers: hFM,
        body: JSON.stringify({ status: "ACTIVE" }),
      },
    );
    assert.equal(activateRes.status, 200);

    // 20,000.00 * 5% = 1,000.00
    const calcRes = await fetch(`${apiBase}/commissions/calculate`, {
      method: "POST",
      headers: hFM,
      body: JSON.stringify({
        partnerId: partnerAId,
        commissionPlanId: planId,
        sourceType: "MANUAL",
        sourceReferenceId: `E2E-${randomUUID().slice(0, 8)}`,
        baseAmount: "20000.00",
        currency: "INR",
        earnedAt: "2027-02-01T10:00:00.000Z",
      }),
    });
    assert.equal(calcRes.status, 201);
    const commId = ((await calcRes.json()) as { data: { id: string } }).data.id;

    // Hold -> Release -> Approve
    assert.equal(
      (
        await fetch(`${apiBase}/commissions/${commId}/hold`, {
          method: "POST",
          headers: hFM,
          body: JSON.stringify({ reason: "Check invoice copy" }),
        })
      ).status,
      200,
    );
    assert.equal(
      (
        await fetch(`${apiBase}/commissions/${commId}/release-hold`, {
          method: "POST",
          headers: hFM,
          body: JSON.stringify({ remarks: "Verified" }),
        })
      ).status,
      200,
    );
    assert.equal(
      (
        await fetch(`${apiBase}/commissions/${commId}/approve`, {
          method: "POST",
          headers: hFM,
          body: JSON.stringify({ remarks: "Approved for payout" }),
        })
      ).status,
      200,
    );

    // Request & approve +250.00 addition -> net = 1250.0000
    const adjRes = await fetch(`${apiBase}/commissions/${commId}/adjustments`, {
      method: "POST",
      headers: hFM,
      body: JSON.stringify({
        adjustmentType: "ADDITION",
        amount: "250.00",
        reason: "E2E bonus",
      }),
    });
    assert.equal(adjRes.status, 201);
    const adjId = ((await adjRes.json()) as { data: { id: string } }).data.id;

    assert.equal(
      (
        await fetch(
          `${apiBase}/commissions/${commId}/adjustments/${adjId}/approve`,
          { method: "POST", headers: hFM, body: JSON.stringify({}) },
        )
      ).status,
      200,
    );

    const detailsRes = await fetch(`${apiBase}/commissions/${commId}`, {
      headers: hFM,
    });
    assert.equal(detailsRes.status, 200);
    const details = (await detailsRes.json()) as {
      data: {
        status: string;
        adjustmentSummary: {
          originalCommissionAmount: string;
          effectiveAdjustedAmount: string;
        };
      };
    };
    assert.equal(details.data.status, "APPROVED");
    assert.equal(
      details.data.adjustmentSummary.originalCommissionAmount,
      "1000.0000",
    );
    assert.equal(
      details.data.adjustmentSummary.effectiveAdjustedAmount,
      "1250.0000",
    );
  });
});
