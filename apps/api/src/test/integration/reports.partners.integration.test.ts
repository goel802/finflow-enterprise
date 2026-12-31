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

describe("Phase 11.4 — Partner & Operational Analytics APIs (/api/v1/reports/partners/*)", () => {
  let fixtures: MultiTenantFixture;
  let apiBase: string;
  let closeServer: () => Promise<void>;

  let p1Id: string;
  let p2Id: string;
  let pBId: string;
  let commPlanAId: string;
  let batchAId: string;

  before(async () => {
    fixtures = await createMultiTenantFixtures();
    const server = await startTestServer(app);
    apiBase = server.apiBase;
    closeServer = server.close;

    const p1 = await prisma.partner.create({
      data: {
        organizationId: fixtures.orgA.id,
        partnerCode: `PTR-114-1-${randomUUID().slice(0, 6)}`,
        partnerType: "BUSINESS",
        businessName: "Alpha Partner",
        status: "ACTIVE",
        verificationStatus: "VERIFIED",
        onboardingDate: new Date("2026-04-10"),
        createdBy: fixtures.actors.adminA.userId,
      },
    });
    p1Id = p1.id;

    const p2 = await prisma.partner.create({
      data: {
        organizationId: fixtures.orgA.id,
        partnerCode: `PTR-114-2-${randomUUID().slice(0, 6)}`,
        partnerType: "INDIVIDUAL",
        firstName: "Beta",
        lastName: "Partner",
        status: "PENDING",
        verificationStatus: "REJECTED",
        createdBy: fixtures.actors.adminA.userId,
      },
    });
    p2Id = p2.id;

    const pB = await prisma.partner.create({
      data: {
        organizationId: fixtures.orgB.id,
        partnerCode: `PTR-114-B-${randomUUID().slice(0, 6)}`,
        partnerType: "BUSINESS",
        businessName: "OrgB Secret Partner",
        status: "ACTIVE",
        verificationStatus: "VERIFIED",
        createdBy: fixtures.actors.adminB.userId,
      },
    });
    pBId = pB.id;

    const plan = await prisma.commissionPlan.create({
      data: {
        organizationId: fixtures.orgA.id,
        planCode: `PLAN-114-${randomUUID().slice(0, 6)}`,
        name: "Partner Analytics Plan",
        effectiveFrom: new Date("2026-01-01"),
        status: "ACTIVE",
        createdBy: fixtures.actors.adminA.userId,
      },
    });
    commPlanAId = plan.id;

    await prisma.partnerCommission.createMany({
      data: [
        {
          organizationId: fixtures.orgA.id,
          partnerId: p1Id,
          commissionPlanId: commPlanAId,
          commissionReference: `COM-114-1-${randomUUID().slice(0, 6)}`,
          sourceType: "INVOICE",
          sourceReferenceId: `SRC-114-1-${randomUUID().slice(0, 4)}`,
          baseAmount: new Decimal("30000.0000"),
          commissionType: "PERCENTAGE",
          commissionRate: new Decimal("10.0000"),
          commissionAmount: new Decimal("3000.0000"),
          paidAmount: new Decimal("1500.0000"),
          currency: "INR",
          calculationSnapshot: { rule: "10%" },
          status: "PARTIALLY_PAID",
          earnedAt: new Date("2026-04-15T10:00:00.000Z"),
          approvedAt: new Date("2026-04-16T10:00:00.000Z"),
          createdBy: fixtures.actors.financeManagerA.userId,
        },
        {
          organizationId: fixtures.orgA.id,
          partnerId: p2Id,
          commissionPlanId: commPlanAId,
          commissionReference: `COM-114-2-${randomUUID().slice(0, 6)}`,
          sourceType: "INVOICE",
          sourceReferenceId: `SRC-114-2-${randomUUID().slice(0, 4)}`,
          baseAmount: new Decimal("10000.0000"),
          commissionType: "PERCENTAGE",
          commissionRate: new Decimal("10.0000"),
          commissionAmount: new Decimal("1000.0000"),
          paidAmount: new Decimal("0.0000"),
          currency: "INR",
          calculationSnapshot: { rule: "10%" },
          status: "PENDING_REVIEW",
          earnedAt: new Date("2026-04-18T10:00:00.000Z"),
          createdBy: fixtures.actors.financeManagerA.userId,
        },
      ],
    });

    const batch = await prisma.payoutBatch.create({
      data: {
        organizationId: fixtures.orgA.id,
        batchReference: `PB-114-${randomUUID().slice(0, 6)}`,
        batchName: "April Batch",
        currency: "INR",
        totalAmount: new Decimal("1500.0000"),
        totalPayouts: 1,
        totalCommissionItems: 1,
        status: "COMPLETED",
        completedAt: new Date("2026-04-20T10:00:00.000Z"),
        createdById: fixtures.actors.financeManagerA.userId,
      },
    });
    batchAId = batch.id;

    await prisma.payout.create({
      data: {
        organizationId: fixtures.orgA.id,
        payoutBatchId: batch.id,
        partnerId: p1Id,
        payoutReference: `PO-114-${randomUUID().slice(0, 6)}`,
        currency: "INR",
        grossAmount: new Decimal("1500.0000"),
        adjustmentAmount: new Decimal("0.0000"),
        netAmount: new Decimal("1500.0000"),
        status: "COMPLETED",
        completedAt: new Date("2026-04-20T10:00:00.000Z"),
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
    await prisma.partner.deleteMany({
      where: { id: { in: [p1Id, p2Id, pBId] } },
    });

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

  it("returns accurate partner overview, performance, rankings, operations, and detail summary", async () => {
    const auth = {
      token: fixtures.actors.ownerA.accessToken,
      orgId: fixtures.orgA.id,
    };

    // Overview
    const ov = await reqGet(
      "/reports/partners/overview?startDate=2026-04-01&endDate=2026-04-30",
      auth,
    );
    assert.equal(ov.status, 200, JSON.stringify(ov.json));
    const ovCounts = (ov.json.data as Record<string, unknown>)
      .counts as Record<string, number>;
    assert.equal(ovCounts.totalPartners, 2);
    assert.equal(ovCounts.activePartners, 1);
    assert.equal(ovCounts.pendingPartners, 1);
    assert.equal(ovCounts.verificationRejected, 1);

    // Performance (sorted by commissionEarned DESC in INR)
    const perf = await reqGet(
      "/reports/partners/performance?startDate=2026-04-01&endDate=2026-04-30&currency=INR&sortBy=commissionEarned&sortOrder=desc",
      auth,
    );
    assert.equal(perf.status, 200, JSON.stringify(perf.json));
    const perfItems = (perf.json.data as Record<string, unknown>)
      .items as Array<Record<string, unknown>>;
    assert.equal(perfItems[0]?.partnerId, p1Id);

    // Rankings (requires currency for monetary metric)
    const rankMissingCcy = await reqGet(
      "/reports/partners/rankings?metric=commissionEarned",
      auth,
    );
    assert.equal(rankMissingCcy.status, 400);

    const rank = await reqGet(
      "/reports/partners/rankings?metric=commissionEarned&currency=INR&startDate=2026-04-01&endDate=2026-04-30",
      auth,
    );
    assert.equal(rank.status, 200, JSON.stringify(rank.json));
    const rankItems = (rank.json.data as Record<string, unknown>)
      .items as Array<Record<string, unknown>>;
    assert.equal(rankItems[0]?.partnerId, p1Id);
    assert.equal(rankItems[0]?.value, "3000.0000");

    // Unsupported ranking metric -> 400
    const badMetric = await reqGet(
      "/reports/partners/rankings?metric=fakeScore&currency=INR",
      auth,
    );
    assert.equal(badMetric.status, 400);

    // Operations
    const ops = await reqGet(
      "/reports/partners/operations?startDate=2026-04-01&endDate=2026-04-30&currency=INR",
      auth,
    );
    assert.equal(ops.status, 200, JSON.stringify(ops.json));
    const opsComm = (ops.json.data as Record<string, unknown>)
      .commissions as Record<string, number>;
    assert.equal(opsComm.awaitingApprovalCount, 1);
    assert.equal(opsComm.approvedAwaitingPayoutCount, 1);

    // Detail summary for Org A partner
    const detail = await reqGet(
      `/reports/partners/${p1Id}/summary?startDate=2026-04-01&endDate=2026-04-30&currency=INR`,
      auth,
    );
    assert.equal(detail.status, 200, JSON.stringify(detail.json));

    // Cross-tenant Org B partner -> 404
    const cross = await reqGet(`/reports/partners/${pBId}/summary`, auth);
    assert.equal(cross.status, 404);
  });

  it("reuses Phase 11.3 endpoints cleanly for /partners/commissions and /partners/payouts and enforces auth", async () => {
    const auth = {
      token: fixtures.actors.ownerA.accessToken,
      orgId: fixtures.orgA.id,
    };

    const com = await reqGet(
      "/reports/partners/commissions?startDate=2026-04-01&endDate=2026-04-30&currency=INR",
      auth,
    );
    assert.equal(com.status, 200, JSON.stringify(com.json));

    const po = await reqGet(
      "/reports/partners/payouts?startDate=2026-04-01&endDate=2026-04-30&currency=INR",
      auth,
    );
    assert.equal(po.status, 200, JSON.stringify(po.json));

    const unauth = await reqGet("/reports/partners/overview");
    assert.equal(unauth.status, 401);
  });
});
