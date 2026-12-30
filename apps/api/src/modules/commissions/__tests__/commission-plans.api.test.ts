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
import { formatPlanCode, parsePlanCodeSequence } from "../commission-plans.service.js";

describe("Phase 7.2 — Commission Plan & Rule Management API Tests", () => {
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

  it("formats and parses organization-scoped plan codes", () => {
    assert.equal(formatPlanCode(1), "PLN-000001");
    assert.equal(formatPlanCode(42), "PLN-000042");
    assert.equal(parsePlanCodeSequence("PLN-000042"), 42);
    assert.equal(parsePlanCodeSequence("INVALID"), 0);
  });

  it("creates plans in DRAFT, handles concurrent code generation, and validates dates & mass-assignment", async () => {
    const res = await fetch(`${apiBase}/commission-plans`, {
      method: "POST",
      headers: authHeaders(fixtures.actors.ownerA.accessToken, fixtures.orgA.id),
      body: JSON.stringify({
        name: "Standard Partner Commission",
        description: "Standard commission plan",
        effectiveFrom: "2027-01-01T00:00:00.000Z",
        effectiveTo: "2027-12-31T23:59:59.000Z",
      }),
    });
    assert.equal(res.status, 201);
    const body = (await res.json()) as {
      success: boolean;
      data: { id: string; planCode: string; status: string };
    };
    assert.equal(body.success, true);
    assert.equal(body.data.planCode, "PLN-000001");
    assert.equal(body.data.status, "DRAFT");

    // Concurrent creation yields unique planCodes
    const concurrent = await Promise.all(
      [1, 2, 3].map((i) =>
        fetch(`${apiBase}/commission-plans`, {
          method: "POST",
          headers: authHeaders(fixtures.actors.ownerA.accessToken, fixtures.orgA.id),
          body: JSON.stringify({
            name: `Concurrent Plan ${i}`,
            effectiveFrom: "2027-01-01T00:00:00.000Z",
          }),
        }),
      ),
    );
    const codes = new Set<string>();
    for (const r of concurrent) {
      assert.equal(r.status, 201);
      const b = (await r.json()) as { data: { planCode: string } };
      codes.add(b.data.planCode);
    }
    assert.equal(codes.size, 3);

    // Invalid date range rejected
    const badDateRes = await fetch(`${apiBase}/commission-plans`, {
      method: "POST",
      headers: authHeaders(fixtures.actors.ownerA.accessToken, fixtures.orgA.id),
      body: JSON.stringify({
        name: "Bad Dates",
        effectiveFrom: "2027-12-31T00:00:00.000Z",
        effectiveTo: "2027-01-01T00:00:00.000Z",
      }),
    });
    assert.equal(badDateRes.status, 400);

    // Mass-assignment attempt rejected (.strict())
    const massAssignRes = await fetch(`${apiBase}/commission-plans`, {
      method: "POST",
      headers: authHeaders(fixtures.actors.ownerA.accessToken, fixtures.orgA.id),
      body: JSON.stringify({
        name: "Mass Assign",
        effectiveFrom: "2027-01-01T00:00:00.000Z",
        organizationId: fixtures.orgB.id,
        status: "ACTIVE",
      }),
    });
    assert.equal(massAssignRes.status, 400);
  });

  it("lists, searches, filters, paginates, and retrieves plan details", async () => {
    const listRes = await fetch(
      `${apiBase}/commission-plans?page=1&limit=2&search=Concurrent&status=DRAFT&sortBy=planCode&sortOrder=asc`,
      {
        headers: authHeaders(fixtures.actors.viewerA.accessToken, fixtures.orgA.id),
      },
    );
    assert.equal(listRes.status, 200);
    const listBody = (await listRes.json()) as {
      data: {
        items: Array<{ id: string; planCode: string; name: string }>;
        pagination: { page: number; limit: number; total: number; hasNextPage: boolean };
      };
    };
    assert.equal(listBody.data.items.length, 2);
    assert.equal(listBody.data.pagination.total, 3);
    assert.equal(listBody.data.pagination.hasNextPage, true);

    const planId = listBody.data.items[0]!.id;
    const detailsRes = await fetch(`${apiBase}/commission-plans/${planId}`, {
      headers: authHeaders(fixtures.actors.viewerA.accessToken, fixtures.orgA.id),
    });
    assert.equal(detailsRes.status, 200);
    const detailsBody = (await detailsRes.json()) as {
      data: { id: string; ruleCount: number; rules: unknown[]; createdBy: { id: string } };
    };
    assert.equal(detailsBody.data.id, planId);
    assert.equal(detailsBody.data.ruleCount, 0);
    assert.equal(detailsBody.data.createdBy.id, fixtures.actors.ownerA.userId);
  });

  it("creates FIXED_AMOUNT, PERCENTAGE, and TIERED rules and validates invalid inputs and tier overlaps", async () => {
    const planRes = await fetch(`${apiBase}/commission-plans`, {
      method: "POST",
      headers: authHeaders(fixtures.actors.ownerA.accessToken, fixtures.orgA.id),
      body: JSON.stringify({
        name: "Rule Test Plan",
        effectiveFrom: "2027-01-01T00:00:00.000Z",
      }),
    });
    const { data: plan } = (await planRes.json()) as { data: { id: string } };

    // FIXED_AMOUNT
    const fixedRes = await fetch(`${apiBase}/commission-plans/${plan.id}/rules`, {
      method: "POST",
      headers: authHeaders(fixtures.actors.ownerA.accessToken, fixtures.orgA.id),
      body: JSON.stringify({
        name: "Fixed commission",
        calculationType: "FIXED_AMOUNT",
        commissionValue: "500.00",
        priority: 1,
      }),
    });
    assert.equal(fixedRes.status, 201);

    // PERCENTAGE
    const pctRes = await fetch(`${apiBase}/commission-plans/${plan.id}/rules`, {
      method: "POST",
      headers: authHeaders(fixtures.actors.ownerA.accessToken, fixtures.orgA.id),
      body: JSON.stringify({
        name: "Percentage commission",
        calculationType: "PERCENTAGE",
        commissionValue: "5.00",
        priority: 2,
      }),
    });
    assert.equal(pctRes.status, 201);

    // TIERED
    const tieredRes = await fetch(`${apiBase}/commission-plans/${plan.id}/rules`, {
      method: "POST",
      headers: authHeaders(fixtures.actors.ownerA.accessToken, fixtures.orgA.id),
      body: JSON.stringify({
        name: "Tiered commission",
        calculationType: "TIERED",
        priority: 3,
        conditions: {
          tiers: [
            { minAmount: "0.00", maxAmount: "10000.00", rate: "3.00" },
            { minAmount: "10000.01", maxAmount: "50000.00", rate: "5.00" },
            { minAmount: "50000.01", maxAmount: null, rate: "7.00" },
          ],
        },
      }),
    });
    assert.equal(tieredRes.status, 201);

    // Negative value rejected
    const negRes = await fetch(`${apiBase}/commission-plans/${plan.id}/rules`, {
      method: "POST",
      headers: authHeaders(fixtures.actors.ownerA.accessToken, fixtures.orgA.id),
      body: JSON.stringify({
        name: "Negative",
        calculationType: "FIXED_AMOUNT",
        commissionValue: "-10.00",
      }),
    });
    assert.equal(negRes.status, 400);

    // Percentage > 100 rejected
    const overPctRes = await fetch(`${apiBase}/commission-plans/${plan.id}/rules`, {
      method: "POST",
      headers: authHeaders(fixtures.actors.ownerA.accessToken, fixtures.orgA.id),
      body: JSON.stringify({
        name: "Over 100%",
        calculationType: "PERCENTAGE",
        commissionValue: "105.00",
      }),
    });
    assert.equal(overPctRes.status, 400);

    // Overlapping tiers rejected
    const overlapRes = await fetch(`${apiBase}/commission-plans/${plan.id}/rules`, {
      method: "POST",
      headers: authHeaders(fixtures.actors.ownerA.accessToken, fixtures.orgA.id),
      body: JSON.stringify({
        name: "Overlapping Tiers",
        calculationType: "TIERED",
        conditions: {
          tiers: [
            { minAmount: "0.00", maxAmount: "10000.00", rate: "3.00" },
            { minAmount: "9000.00", maxAmount: "20000.00", rate: "5.00" },
          ],
        },
      }),
    });
    assert.equal(overlapRes.status, 400);
  });

  it("enforces plan status transitions, activation rule requirements, last-rule guard, and historical rule protection", async () => {
    // Plan without rules cannot be activated
    const emptyPlanRes = await fetch(`${apiBase}/commission-plans`, {
      method: "POST",
      headers: authHeaders(fixtures.actors.ownerA.accessToken, fixtures.orgA.id),
      body: JSON.stringify({
        name: "Empty Plan",
        effectiveFrom: "2027-01-01T00:00:00.000Z",
      }),
    });
    const { data: emptyPlan } = (await emptyPlanRes.json()) as { data: { id: string } };

    const activateEmptyRes = await fetch(
      `${apiBase}/commission-plans/${emptyPlan.id}/status`,
      {
        method: "PATCH",
        headers: authHeaders(fixtures.actors.ownerA.accessToken, fixtures.orgA.id),
        body: JSON.stringify({ status: "ACTIVE" }),
      },
    );
    assert.equal(activateEmptyRes.status, 409);

    // Add a rule, activate, test last-rule deactivation guard, and deactivate -> archive
    const ruleRes = await fetch(`${apiBase}/commission-plans/${emptyPlan.id}/rules`, {
      method: "POST",
      headers: authHeaders(fixtures.actors.ownerA.accessToken, fixtures.orgA.id),
      body: JSON.stringify({
        name: "Single Rule",
        calculationType: "PERCENTAGE",
        commissionValue: "8.00",
      }),
    });
    const { data: rule } = (await ruleRes.json()) as { data: { id: string } };

    const activateRes = await fetch(
      `${apiBase}/commission-plans/${emptyPlan.id}/status`,
      {
        method: "PATCH",
        headers: authHeaders(fixtures.actors.ownerA.accessToken, fixtures.orgA.id),
        body: JSON.stringify({ status: "ACTIVE" }),
      },
    );
    assert.equal(activateRes.status, 200);

    // Cannot deactivate last active rule of an ACTIVE plan
    const deactivateLastRuleRes = await fetch(
      `${apiBase}/commission-plans/${emptyPlan.id}/rules/${rule.id}/status`,
      {
        method: "PATCH",
        headers: authHeaders(fixtures.actors.ownerA.accessToken, fixtures.orgA.id),
        body: JSON.stringify({ isActive: false }),
      },
    );
    assert.equal(deactivateLastRuleRes.status, 409);

    // Cannot archive ACTIVE plan directly
    const archiveActiveRes = await fetch(
      `${apiBase}/commission-plans/${emptyPlan.id}`,
      {
        method: "DELETE",
        headers: authHeaders(fixtures.actors.ownerA.accessToken, fixtures.orgA.id),
      },
    );
    assert.equal(archiveActiveRes.status, 409);

    // Deactivate plan -> archive plan
    const deactivatePlanRes = await fetch(
      `${apiBase}/commission-plans/${emptyPlan.id}/status`,
      {
        method: "PATCH",
        headers: authHeaders(fixtures.actors.ownerA.accessToken, fixtures.orgA.id),
        body: JSON.stringify({ status: "INACTIVE" }),
      },
    );
    assert.equal(deactivatePlanRes.status, 200);

    // Historical rule protection: create a PartnerCommission referencing the rule
    const partner = await prisma.partner.create({
      data: {
        organizationId: fixtures.orgA.id,
        partnerCode: `PRT-HIST-${randomUUID().slice(0, 6)}`,
        partnerType: "INDIVIDUAL",
        firstName: "Hist",
        lastName: "Partner",
        status: "ACTIVE",
        verificationStatus: "VERIFIED",
      },
    });
    await prisma.partnerCommission.create({
      data: {
        organizationId: fixtures.orgA.id,
        partnerId: partner.id,
        commissionPlanId: emptyPlan.id,
        commissionRuleId: rule.id,
        commissionReference: `COM-HIST-${randomUUID().slice(0, 6)}`,
        sourceType: "INVOICE",
        sourceReferenceId: `INV-${randomUUID().slice(0, 6)}`,
        baseAmount: "1000.0000",
        commissionType: "PERCENTAGE",
        commissionRate: "8.0000",
        commissionAmount: "80.0000",
        calculationSnapshot: { ruleId: rule.id },
        earnedAt: new Date("2027-02-01T00:00:00.000Z"),
      },
    });

    // Editing calculationValue on a referenced rule must be rejected (409)
    const editCalcRes = await fetch(
      `${apiBase}/commission-plans/${emptyPlan.id}/rules/${rule.id}`,
      {
        method: "PATCH",
        headers: authHeaders(fixtures.actors.ownerA.accessToken, fixtures.orgA.id),
        body: JSON.stringify({ commissionValue: "12.00" }),
      },
    );
    assert.equal(editCalcRes.status, 409);

    // Safe metadata edit (name) still succeeds
    const editNameRes = await fetch(
      `${apiBase}/commission-plans/${emptyPlan.id}/rules/${rule.id}`,
      {
        method: "PATCH",
        headers: authHeaders(fixtures.actors.ownerA.accessToken, fixtures.orgA.id),
        body: JSON.stringify({ name: "Single Rule Renamed" }),
      },
    );
    assert.equal(editNameRes.status, 200);

    // Archive inactive plan succeeds
    const archiveRes = await fetch(
      `${apiBase}/commission-plans/${emptyPlan.id}`,
      {
        method: "DELETE",
        headers: authHeaders(fixtures.actors.ownerA.accessToken, fixtures.orgA.id),
      },
    );
    assert.equal(archiveRes.status, 200);
  });

  it("enforces authentication, RBAC, UUID validation, and cross-tenant isolation", async () => {
    const planRes = await fetch(`${apiBase}/commission-plans`, {
      method: "POST",
      headers: authHeaders(fixtures.actors.ownerA.accessToken, fixtures.orgA.id),
      body: JSON.stringify({
        name: "Tenant Isolated Plan",
        effectiveFrom: "2027-01-01T00:00:00.000Z",
      }),
    });
    const { data: planA } = (await planRes.json()) as { data: { id: string } };

    // Unauthenticated -> 401
    const unauthRes = await fetch(`${apiBase}/commission-plans/${planA.id}`);
    assert.equal(unauthRes.status, 401);

    // Viewer cannot create plan -> 403
    const viewerCreateRes = await fetch(`${apiBase}/commission-plans`, {
      method: "POST",
      headers: authHeaders(fixtures.actors.viewerA.accessToken, fixtures.orgA.id),
      body: JSON.stringify({
        name: "Forbidden",
        effectiveFrom: "2027-01-01T00:00:00.000Z",
      }),
    });
    assert.equal(viewerCreateRes.status, 403);

    // Invalid UUID -> 400
    const badUuidRes = await fetch(`${apiBase}/commission-plans/not-a-uuid`, {
      headers: authHeaders(fixtures.actors.ownerA.accessToken, fixtures.orgA.id),
    });
    assert.equal(badUuidRes.status, 400);

    // Cross-tenant OrgB cannot read, update, or add rule to OrgA plan -> 404
    const crossReadRes = await fetch(`${apiBase}/commission-plans/${planA.id}`, {
      headers: authHeaders(fixtures.actors.ownerB.accessToken, fixtures.orgB.id),
    });
    assert.equal(crossReadRes.status, 404);

    const crossRuleRes = await fetch(
      `${apiBase}/commission-plans/${planA.id}/rules`,
      {
        method: "POST",
        headers: authHeaders(fixtures.actors.ownerB.accessToken, fixtures.orgB.id),
        body: JSON.stringify({
          name: "Cross Tenant Rule",
          calculationType: "FIXED_AMOUNT",
          commissionValue: "100.00",
        }),
      },
    );
    assert.equal(crossRuleRes.status, 404);

    // Revoked membership -> 403
    const revokedRes = await fetch(`${apiBase}/commission-plans`, {
      headers: authHeaders(
        fixtures.actors.revokedMembershipUser.accessToken,
        fixtures.orgA.id,
      ),
    });
    assert.equal(revokedRes.status, 403);
  });
});
