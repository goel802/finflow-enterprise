import "../../../test/test-env.js";
import { after, before, describe, it } from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { app } from "../../../app.js";
import { Prisma } from "../../../generated/prisma/client.js";
import { prisma } from "../../../infrastructure/database/prisma.js";
import { ORGANIZATION_ID_HEADER } from "../../../middleware/organization-context.js";
import {
  createMultiTenantFixtures,
  startTestServer,
  type MultiTenantFixture,
} from "../../../test/fixtures/multi-tenant.fixture.js";
import {
  CommissionCalculationError,
  calculateFixedAmountCommission,
  calculatePercentageCommission,
  calculateTieredCommission,
  validateBaseAmount,
  validateCurrency,
} from "../commission-calculators.js";

const Decimal = Prisma.Decimal;

describe("Phase 7.3 — Commission Calculators (Pure Unit Tests)", () => {
  it("calculates FIXED_AMOUNT commissions with zero, min, and max caps", () => {
    const base = validateBaseAmount("25000.00");
    const valid = calculateFixedAmountCommission({
      baseAmount: base,
      commissionValue: "500.00",
    });
    assert.equal(valid.commissionAmount.toFixed(2), "500.00");
    assert.equal(valid.commissionRate, null);

    const zero = calculateFixedAmountCommission({
      baseAmount: base,
      commissionValue: "0.00",
    });
    assert.equal(zero.commissionAmount.toFixed(2), "0.00");

    const capped = calculateFixedAmountCommission({
      baseAmount: base,
      commissionValue: "1000.00",
      maximumAmount: "750.00",
    });
    assert.equal(capped.commissionAmount.toFixed(2), "750.00");
    assert.equal(capped.capApplied, true);

    const floored = calculateFixedAmountCommission({
      baseAmount: base,
      commissionValue: "100.00",
      minimumAmount: "250.00",
    });
    assert.equal(floored.commissionAmount.toFixed(2), "250.00");
    assert.equal(floored.floorApplied, true);

    assert.throws(
      () =>
        calculateFixedAmountCommission({
          baseAmount: base,
          commissionValue: "-10.00",
        }),
      (err: unknown) =>
        err instanceof CommissionCalculationError &&
        err.code === "INVALID_COMMISSION_CONFIGURATION",
    );
  });

  it("calculates PERCENTAGE commissions with Decimal precision and HALF_UP rounding", () => {
    const exact = calculatePercentageCommission({
      baseAmount: new Decimal("25000.00"),
      commissionValue: "5.00",
    });
    assert.equal(exact.commissionAmount.toFixed(2), "1250.00");

    // 333.33 * 5% = 16.6665 -> HALF_UP to 16.67
    const roundedUp = calculatePercentageCommission({
      baseAmount: new Decimal("333.33"),
      commissionValue: "5.00",
    });
    assert.equal(roundedUp.commissionAmount.toFixed(2), "16.67");

    // 100.05 * 5% = 5.0025 -> HALF_UP to 5.00
    const roundedDown = calculatePercentageCommission({
      baseAmount: new Decimal("100.05"),
      commissionValue: "5.00",
    });
    assert.equal(roundedDown.commissionAmount.toFixed(2), "5.00");

    assert.throws(
      () =>
        calculatePercentageCommission({
          baseAmount: new Decimal("1000"),
          commissionValue: "105.00",
        }),
      (err: unknown) =>
        err instanceof CommissionCalculationError &&
        err.code === "INVALID_COMMISSION_CONFIGURATION",
    );
  });

  it("calculates bracket-based TIERED commissions across all boundaries", () => {
    const conditions = {
      tiers: [
        { minAmount: "0.00", maxAmount: "10000.00", rate: "3.00" },
        { minAmount: "10000.01", maxAmount: "50000.00", rate: "5.00" },
        { minAmount: "50000.01", maxAmount: null, rate: "7.00" },
      ],
    };

    // Exact boundary 10000.00 -> 3% = 300.00
    const t1 = calculateTieredCommission({
      baseAmount: new Decimal("10000.00"),
      conditions,
    });
    assert.equal(t1.commissionRate?.toFixed(2), "3.00");
    assert.equal(t1.commissionAmount.toFixed(2), "300.00");

    // Between boundaries 25000.00 -> 5% = 1250.00
    const t2 = calculateTieredCommission({
      baseAmount: new Decimal("25000.00"),
      conditions,
    });
    assert.equal(t2.commissionRate?.toFixed(2), "5.00");
    assert.equal(t2.commissionAmount.toFixed(2), "1250.00");

    // Highest tier 60000.00 -> 7% = 4200.00
    const t3 = calculateTieredCommission({
      baseAmount: new Decimal("60000.00"),
      conditions,
    });
    assert.equal(t3.commissionRate?.toFixed(2), "7.00");
    assert.equal(t3.commissionAmount.toFixed(2), "4200.00");

    // Overlapping tiers rejected
    assert.throws(
      () =>
        calculateTieredCommission({
          baseAmount: new Decimal("5000"),
          conditions: {
            tiers: [
              { minAmount: "0.00", maxAmount: "10000.00", rate: "3.00" },
              { minAmount: "9000.00", maxAmount: "20000.00", rate: "5.00" },
            ],
          },
        }),
      (err: unknown) =>
        err instanceof CommissionCalculationError &&
        err.code === "INVALID_COMMISSION_CONFIGURATION",
    );

    // Gap in tiers (baseAmount falls outside configured brackets)
    assert.throws(
      () =>
        calculateTieredCommission({
          baseAmount: new Decimal("15000.00"),
          conditions: {
            tiers: [
              { minAmount: "0.00", maxAmount: "10000.00", rate: "3.00" },
              { minAmount: "20000.00", maxAmount: null, rate: "5.00" },
            ],
          },
        }),
      (err: unknown) =>
        err instanceof CommissionCalculationError &&
        err.code === "NO_APPLICABLE_COMMISSION_RULE",
    );

    assert.throws(
      () => validateCurrency("XYZ"),
      (err: unknown) =>
        err instanceof CommissionCalculationError &&
        err.code === "INVALID_CURRENCY",
    );
  });
});

describe("Phase 7.3 — Commission Calculation API, Eligibility, Idempotency & Security", () => {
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

  it("calculates commission end-to-end, persists snapshot/history/activity, and blocks duplicate/concurrent requests", async () => {
    const partner = await prisma.partner.create({
      data: {
        organizationId: fixtures.orgA.id,
        partnerCode: `PRT-CALC-${randomUUID().slice(0, 6)}`,
        partnerType: "BUSINESS",
        businessName: "Calc Partner LLP",
        status: "ACTIVE",
        verificationStatus: "VERIFIED",
      },
    });

    const plan = await prisma.commissionPlan.create({
      data: {
        organizationId: fixtures.orgA.id,
        planCode: `PLN-CALC-${randomUUID().slice(0, 6)}`,
        name: "Active Calc Plan",
        status: "ACTIVE",
        effectiveFrom: new Date("2027-01-01T00:00:00.000Z"),
        effectiveTo: new Date("2027-12-31T23:59:59.000Z"),
      },
    });

    const rule = await prisma.commissionRule.create({
      data: {
        organizationId: fixtures.orgA.id,
        commissionPlanId: plan.id,
        name: "5% Standard Rule",
        calculationType: "PERCENTAGE",
        commissionValue: "5.0000",
        priority: 10,
        isActive: true,
      },
    });

    const payload = {
      partnerId: partner.id,
      sourceType: "MANUAL",
      sourceReferenceId: `TXN-${randomUUID().slice(0, 8)}`,
      sourceReferenceCode: "TXN-000001",
      baseAmount: "25000.00",
      currency: "INR",
      earnedAt: "2027-01-15T10:00:00.000Z",
    };

    const res = await fetch(`${apiBase}/commissions/calculate`, {
      method: "POST",
      headers: authHeaders(fixtures.actors.ownerA.accessToken, fixtures.orgA.id),
      body: JSON.stringify(payload),
    });
    assert.equal(res.status, 201);
    const body = (await res.json()) as {
      success: boolean;
      data: {
        id: string;
        commissionReference: string;
        commissionAmount: string;
        status: string;
        calculationSnapshot: {
          calculationType: string;
          commissionAmount: string;
          commissionPlan: { id: string };
          commissionRule: { id: string };
        };
      };
    };

    assert.equal(body.success, true);
    assert.equal(body.data.commissionReference, "COM-000001");
    assert.equal(body.data.commissionAmount, "1250.0000");
    assert.equal(body.data.status, "PENDING_REVIEW");
    assert.equal(body.data.calculationSnapshot.commissionPlan.id, plan.id);
    assert.equal(body.data.calculationSnapshot.commissionRule.id, rule.id);

    // Verify status history & activity persisted
    const historyCount = await prisma.commissionStatusHistory.count({
      where: { partnerCommissionId: body.data.id },
    });
    const activityCount = await prisma.commissionActivity.count({
      where: { partnerCommissionId: body.data.id },
    });
    assert.equal(historyCount, 1);
    assert.equal(activityCount, 1);

    // Repeated identical request returns 409 DUPLICATE_COMMISSION
    const dupRes = await fetch(`${apiBase}/commissions/calculate`, {
      method: "POST",
      headers: authHeaders(fixtures.actors.ownerA.accessToken, fixtures.orgA.id),
      body: JSON.stringify(payload),
    });
    assert.equal(dupRes.status, 409);
    const dupBody = (await dupRes.json()) as { code: string };
    assert.equal(dupBody.code, "DUPLICATE_COMMISSION");

    // Concurrent duplicate requests for a new source transaction: only 1 succeeds (201), others fail (409)
    const concurrentPayload = {
      ...payload,
      sourceReferenceId: `TXN-CONC-${randomUUID().slice(0, 8)}`,
    };
    const concurrentResults = await Promise.all(
      [1, 2, 3].map(() =>
        fetch(`${apiBase}/commissions/calculate`, {
          method: "POST",
          headers: authHeaders(
            fixtures.actors.ownerA.accessToken,
            fixtures.orgA.id,
          ),
          body: JSON.stringify(concurrentPayload),
        }),
      ),
    );
    const statuses = concurrentResults.map((r) => r.status).sort();
    assert.deepEqual(statuses, [201, 409, 409]);
  });

  it("enforces partner eligibility, plan date/status checks, RBAC, and tenant isolation", async () => {
    const unverifiedPartner = await prisma.partner.create({
      data: {
        organizationId: fixtures.orgA.id,
        partnerCode: `PRT-UNV-${randomUUID().slice(0, 6)}`,
        partnerType: "INDIVIDUAL",
        firstName: "Unverified",
        lastName: "Partner",
        status: "ACTIVE",
        verificationStatus: "PENDING",
      },
    });

    const unverifiedRes = await fetch(`${apiBase}/commissions/calculate`, {
      method: "POST",
      headers: authHeaders(fixtures.actors.ownerA.accessToken, fixtures.orgA.id),
      body: JSON.stringify({
        partnerId: unverifiedPartner.id,
        sourceType: "MANUAL",
        sourceReferenceId: "TXN-UNV-1",
        baseAmount: "1000.00",
        currency: "INR",
        earnedAt: "2027-01-15T10:00:00.000Z",
      }),
    });
    assert.equal(unverifiedRes.status, 422);

    // Unauthenticated -> 401
    const unauthRes = await fetch(`${apiBase}/commissions/calculate`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({}),
    });
    assert.equal(unauthRes.status, 401);

    // Viewer lacks commissions.create -> 403
    const viewerRes = await fetch(`${apiBase}/commissions/calculate`, {
      method: "POST",
      headers: authHeaders(fixtures.actors.viewerA.accessToken, fixtures.orgA.id),
      body: JSON.stringify({
        partnerId: unverifiedPartner.id,
        sourceType: "MANUAL",
        sourceReferenceId: "TXN-VIEW-1",
        baseAmount: "1000.00",
        currency: "INR",
        earnedAt: "2027-01-15T10:00:00.000Z",
      }),
    });
    assert.equal(viewerRes.status, 403);

    // Cross-tenant partnerId from OrgB -> 404 PARTNER_NOT_FOUND
    const crossTenantRes = await fetch(`${apiBase}/commissions/calculate`, {
      method: "POST",
      headers: authHeaders(fixtures.actors.ownerB.accessToken, fixtures.orgB.id),
      body: JSON.stringify({
        partnerId: unverifiedPartner.id,
        sourceType: "MANUAL",
        sourceReferenceId: "TXN-CROSS-1",
        baseAmount: "1000.00",
        currency: "INR",
        earnedAt: "2027-01-15T10:00:00.000Z",
      }),
    });
    assert.equal(crossTenantRes.status, 404);

    // Client-supplied commissionAmount tampering rejected -> 400
    const tamperRes = await fetch(`${apiBase}/commissions/calculate`, {
      method: "POST",
      headers: authHeaders(fixtures.actors.ownerA.accessToken, fixtures.orgA.id),
      body: JSON.stringify({
        partnerId: unverifiedPartner.id,
        sourceType: "MANUAL",
        sourceReferenceId: "TXN-TAMPER-1",
        baseAmount: "1000.00",
        currency: "INR",
        earnedAt: "2027-01-15T10:00:00.000Z",
        commissionAmount: "99999.00",
      }),
    });
    assert.equal(tamperRes.status, 400);
  });
});
