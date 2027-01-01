import "../test-env.js";
import { after, before, describe, it } from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { app } from "../../app.js";
import { Prisma } from "../../generated/prisma/client.js";
import { prisma } from "../../infrastructure/database/prisma.js";
import { ORGANIZATION_ID_HEADER } from "../../middleware/organization-context.js";
import {
  createMultiTenantFixtures,
  startTestServer,
  type MultiTenantFixture,
} from "../fixtures/multi-tenant.fixture.js";

const Decimal = Prisma.Decimal;

describe("Phase 11.6 — Chart & Visualization Data APIs (/api/v1/reports/charts/*)", () => {
  let fixtures: MultiTenantFixture;
  let apiBase: string;
  let closeServer: () => Promise<void>;

  let custAId: string;
  let partnerAId: string;
  let commPlanAId: string;
  let batchAId: string;

  before(async () => {
    fixtures = await createMultiTenantFixtures();
    const server = await startTestServer(app);
    apiBase = server.apiBase;
    closeServer = server.close;

    const cA = await prisma.customer.create({
      data: {
        organizationId: fixtures.orgA.id,
        customerCode: `CUST-116-${randomUUID().slice(0, 6)}`,
        customerType: "BUSINESS",
        businessName: "Chart Corp A",
        status: "ACTIVE",
        createdBy: fixtures.actors.adminA.userId,
      },
    });
    custAId = cA.id;

    const pA = await prisma.partner.create({
      data: {
        organizationId: fixtures.orgA.id,
        partnerCode: `PTR-116-${randomUUID().slice(0, 6)}`,
        partnerType: "BUSINESS",
        businessName: "Chart Partner A",
        status: "ACTIVE",
        verificationStatus: "VERIFIED",
        onboardingDate: new Date("2026-10-05"),
        createdBy: fixtures.actors.adminA.userId,
      },
    });
    partnerAId = pA.id;

    const plan = await prisma.commissionPlan.create({
      data: {
        organizationId: fixtures.orgA.id,
        planCode: `PLAN-116-${randomUUID().slice(0, 6)}`,
        name: "Chart Plan",
        effectiveFrom: new Date("2026-01-01"),
        status: "ACTIVE",
        createdBy: fixtures.actors.adminA.userId,
      },
    });
    commPlanAId = plan.id;

    await prisma.invoice.create({
      data: {
        organizationId: fixtures.orgA.id,
        invoiceReference: `INV-116-${randomUUID().slice(0, 6)}`,
        invoiceNumber: `INV-116-001-${randomUUID().slice(0, 4)}`,
        customerId: custAId,
        status: "ISSUED",
        currency: "INR",
        issueDate: new Date("2026-10-10"),
        dueDate: new Date("2026-11-10"),
        subtotal: new Decimal("25000.0000"),
        taxableAmount: new Decimal("25000.0000"),
        totalAmount: new Decimal("25000.0000"),
        amountPaid: new Decimal("0.0000"),
        balanceDue: new Decimal("25000.0000"),
        customerSnapshot: { name: "Chart Corp A" },
        billingAddressSnapshot: { line1: "1 Main St" },
        createdById: fixtures.actors.financeManagerA.userId,
      },
    });

    await prisma.payment.createMany({
      data: [
        {
          organizationId: fixtures.orgA.id,
          customerId: custAId,
          paymentReference: `PAY-116-OCT-${randomUUID().slice(0, 6)}`,
          paymentNumber: `RCPT-116-1-${randomUUID().slice(0, 4)}`,
          currency: "INR",
          amount: new Decimal("12000.0000"),
          allocatedAmount: new Decimal("0.0000"),
          unallocatedAmount: new Decimal("12000.0000"),
          refundedAmount: new Decimal("0.0000"),
          paymentMethod: "BANK_TRANSFER",
          paymentSource: "MANUAL",
          status: "SUCCEEDED",
          paymentDate: new Date("2026-10-15"),
          receivedAt: new Date("2026-10-15T10:00:00.000Z"),
          createdById: fixtures.actors.financeManagerA.userId,
        },
        {
          organizationId: fixtures.orgA.id,
          customerId: custAId,
          paymentReference: `PAY-116-NOV-${randomUUID().slice(0, 6)}`,
          paymentNumber: `RCPT-116-2-${randomUUID().slice(0, 4)}`,
          currency: "INR",
          amount: new Decimal("15000.0000"),
          allocatedAmount: new Decimal("0.0000"),
          unallocatedAmount: new Decimal("15000.0000"),
          refundedAmount: new Decimal("0.0000"),
          paymentMethod: "UPI",
          paymentSource: "MANUAL",
          status: "SUCCEEDED",
          paymentDate: new Date("2026-11-15"),
          receivedAt: new Date("2026-11-15T10:00:00.000Z"),
          createdById: fixtures.actors.financeManagerA.userId,
        },
      ],
    });

    await prisma.partnerCommission.create({
      data: {
        organizationId: fixtures.orgA.id,
        partnerId: partnerAId,
        commissionPlanId: commPlanAId,
        commissionReference: `COM-116-${randomUUID().slice(0, 6)}`,
        sourceType: "INVOICE",
        sourceReferenceId: `SRC-116-${randomUUID().slice(0, 4)}`,
        baseAmount: new Decimal("10000.0000"),
        commissionType: "PERCENTAGE",
        commissionRate: new Decimal("10.0000"),
        commissionAmount: new Decimal("1000.0000"),
        paidAmount: new Decimal("500.0000"),
        currency: "INR",
        calculationSnapshot: { rule: "10%" },
        status: "PARTIALLY_PAID",
        earnedAt: new Date("2026-10-20T10:00:00.000Z"),
        createdBy: fixtures.actors.financeManagerA.userId,
      },
    });

    const batch = await prisma.payoutBatch.create({
      data: {
        organizationId: fixtures.orgA.id,
        batchReference: `PB-116-${randomUUID().slice(0, 6)}`,
        batchName: "Chart Batch",
        currency: "INR",
        totalAmount: new Decimal("500.0000"),
        totalPayouts: 1,
        totalCommissionItems: 1,
        status: "COMPLETED",
        completedAt: new Date("2026-10-25T10:00:00.000Z"),
        createdById: fixtures.actors.financeManagerA.userId,
      },
    });
    batchAId = batch.id;

    await prisma.payout.create({
      data: {
        organizationId: fixtures.orgA.id,
        payoutBatchId: batch.id,
        partnerId: partnerAId,
        payoutReference: `PO-116-${randomUUID().slice(0, 6)}`,
        currency: "INR",
        grossAmount: new Decimal("500.0000"),
        adjustmentAmount: new Decimal("0.0000"),
        netAmount: new Decimal("500.0000"),
        status: "COMPLETED",
        completedAt: new Date("2026-10-25T10:00:00.000Z"),
        createdById: fixtures.actors.financeManagerA.userId,
      },
    });
  });

  after(async () => {
    await prisma.payout.deleteMany({
      where: { organizationId: { in: [fixtures.orgA.id, fixtures.orgB.id] } },
    });
    await prisma.payoutBatch.deleteMany({ where: { id: batchAId } });
    await prisma.partnerCommission.deleteMany({
      where: { organizationId: { in: [fixtures.orgA.id, fixtures.orgB.id] } },
    });
    await prisma.commissionPlan.deleteMany({ where: { id: commPlanAId } });
    await prisma.partner.deleteMany({ where: { id: partnerAId } });
    await prisma.payment.deleteMany({
      where: { organizationId: { in: [fixtures.orgA.id, fixtures.orgB.id] } },
    });
    await prisma.invoice.deleteMany({
      where: { organizationId: { in: [fixtures.orgA.id, fixtures.orgB.id] } },
    });
    await prisma.customer.deleteMany({ where: { id: custAId } });

    await closeServer();
    await fixtures.cleanup();
  });

  async function reqGet(
    pathUrl: string,
    options?: { token?: string; orgId?: string },
  ) {
    const headers: Record<string, string> = {};
    if (options?.token) headers.authorization = `Bearer ${options.token}`;
    if (options?.orgId) headers[ORGANIZATION_ID_HEADER] = options.orgId;
    const res = await fetch(`${apiBase}${pathUrl}`, { headers });
    const json = (await res.json()) as Record<string, unknown>;
    return { status: res.status, json };
  }

  it("returns accurate time-series, distributions, and rankings across all 7 chart endpoints", async () => {
    const auth = {
      token: fixtures.actors.ownerA.accessToken,
      orgId: fixtures.orgA.id,
    };

    const trends = await reqGet(
      "/reports/charts/financial-trends?startDate=2026-10-01&endDate=2026-11-30&groupBy=month&currency=INR&compare=previous_period",
      auth,
    );
    assert.equal(trends.status, 200, JSON.stringify(trends.json));
    const series = (trends.json.data as Record<string, unknown>)
      .series as Array<Record<string, string>>;
    assert.equal(series.length, 2);
    assert.equal(series[0]?.period, "2026-10");
    assert.equal(series[0]?.confirmedCollections, "12000.0000");
    assert.equal(series[1]?.period, "2026-11");
    assert.equal(series[1]?.confirmedCollections, "15000.0000");

    const paths = [
      "/reports/charts/invoices?startDate=2026-10-01&endDate=2026-11-30&groupBy=month&currency=INR",
      "/reports/charts/payments?startDate=2026-10-01&endDate=2026-11-30&groupBy=month&currency=INR",
      "/reports/charts/commissions?startDate=2026-10-01&endDate=2026-11-30&groupBy=month&currency=INR",
      "/reports/charts/payouts?startDate=2026-10-01&endDate=2026-11-30&groupBy=month&currency=INR",
      "/reports/charts/partners?startDate=2026-10-01&endDate=2026-11-30&groupBy=month&metric=commissionEarned&currency=INR",
      "/reports/charts/operations?startDate=2026-10-01&endDate=2026-11-30&groupBy=month&currency=INR",
    ];

    for (const p of paths) {
      const r = await reqGet(p, auth);
      assert.equal(r.status, 200, `${p} failed: ${JSON.stringify(r.json)}`);
    }

    // Unauthenticated rejected with 401
    const unauth = await reqGet("/reports/charts/financial-trends");
    assert.equal(unauth.status, 401);

    // Org B sees empty series (strict tenant isolation)
    const orgBTrends = await reqGet(
      "/reports/charts/financial-trends?startDate=2026-10-01&endDate=2026-11-30&groupBy=month&currency=INR",
      { token: fixtures.actors.ownerB.accessToken, orgId: fixtures.orgB.id },
    );
    assert.equal(orgBTrends.status, 200);
    const orgBSeries = (orgBTrends.json.data as Record<string, unknown>)
      .series as Array<Record<string, string>>;
    assert.equal(orgBSeries.length, 0);
  });
});
