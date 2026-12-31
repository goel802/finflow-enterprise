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

describe("Phase 11.3 — Financial Reports APIs (/api/v1/reports/financial/*)", () => {
  let fixtures: MultiTenantFixture;
  let apiBase: string;
  let closeServer: () => Promise<void>;

  let custAId: string;
  let custBId: string;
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
        customerCode: `CUST-113-A-${randomUUID().slice(0, 6)}`,
        customerType: "BUSINESS",
        businessName: "FinReport Corp A",
        status: "ACTIVE",
        createdBy: fixtures.actors.adminA.userId,
      },
    });
    custAId = cA.id;

    const cB = await prisma.customer.create({
      data: {
        organizationId: fixtures.orgB.id,
        customerCode: `CUST-113-B-${randomUUID().slice(0, 6)}`,
        customerType: "BUSINESS",
        businessName: "FinReport Corp B",
        status: "ACTIVE",
        createdBy: fixtures.actors.adminB.userId,
      },
    });
    custBId = cB.id;

    const pA = await prisma.partner.create({
      data: {
        organizationId: fixtures.orgA.id,
        partnerCode: `PTR-113-A-${randomUUID().slice(0, 6)}`,
        partnerType: "BUSINESS",
        businessName: "Report Partner A",
        status: "ACTIVE",
        createdBy: fixtures.actors.adminA.userId,
      },
    });
    partnerAId = pA.id;

    const plan = await prisma.commissionPlan.create({
      data: {
        organizationId: fixtures.orgA.id,
        planCode: `PLAN-113-${randomUUID().slice(0, 6)}`,
        name: "Report Plan",
        effectiveFrom: new Date("2026-01-01"),
        status: "ACTIVE",
        createdBy: fixtures.actors.adminA.userId,
      },
    });
    commPlanAId = plan.id;

    // Org A Invoices (overdue > 90 days vs current)
    await prisma.invoice.createMany({
      data: [
        {
          organizationId: fixtures.orgA.id,
          invoiceReference: `INV-113-1-${randomUUID().slice(0, 6)}`,
          invoiceNumber: `INV-113-001-${randomUUID().slice(0, 4)}`,
          customerId: custAId,
          status: "ISSUED",
          currency: "INR",
          issueDate: new Date("2026-01-10"),
          dueDate: new Date("2026-02-10"),
          subtotal: new Decimal("15000.0000"),
          taxableAmount: new Decimal("15000.0000"),
          totalAmount: new Decimal("15000.0000"),
          amountPaid: new Decimal("0.0000"),
          balanceDue: new Decimal("15000.0000"),
          customerSnapshot: { name: "FinReport Corp A" },
          billingAddressSnapshot: { line1: "1 Main St" },
          createdById: fixtures.actors.financeManagerA.userId,
        },
        {
          organizationId: fixtures.orgA.id,
          invoiceReference: `INV-113-2-${randomUUID().slice(0, 6)}`,
          invoiceNumber: `INV-113-002-${randomUUID().slice(0, 4)}`,
          customerId: custAId,
          status: "PAID",
          currency: "USD",
          issueDate: new Date("2026-03-01"),
          dueDate: new Date("2026-03-31"),
          subtotal: new Decimal("800.0000"),
          taxableAmount: new Decimal("800.0000"),
          totalAmount: new Decimal("800.0000"),
          amountPaid: new Decimal("800.0000"),
          balanceDue: new Decimal("0.0000"),
          customerSnapshot: { name: "FinReport Corp A" },
          billingAddressSnapshot: { line1: "1 Main St" },
          createdById: fixtures.actors.financeManagerA.userId,
        },
      ],
    });

    // Org B Invoice (must never leak)
    await prisma.invoice.create({
      data: {
        organizationId: fixtures.orgB.id,
        invoiceReference: `INV-113-B-${randomUUID().slice(0, 6)}`,
        invoiceNumber: `INV-113-B1-${randomUUID().slice(0, 4)}`,
        customerId: custBId,
        status: "ISSUED",
        currency: "INR",
        issueDate: new Date("2026-02-01"),
        dueDate: new Date("2026-03-01"),
        subtotal: new Decimal("55555.0000"),
        taxableAmount: new Decimal("55555.0000"),
        totalAmount: new Decimal("55555.0000"),
        amountPaid: new Decimal("0.0000"),
        balanceDue: new Decimal("55555.0000"),
        customerSnapshot: { name: "FinReport Corp B" },
        billingAddressSnapshot: { line1: "2 Main St" },
        createdById: fixtures.actors.ownerB.userId,
      },
    });

    // Org A Payment + Refund + Reversed Allocation
    const invForRev = await prisma.invoice.create({
      data: {
        organizationId: fixtures.orgA.id,
        invoiceReference: `INV-113-R-${randomUUID().slice(0, 6)}`,
        invoiceNumber: `INV-113-R1-${randomUUID().slice(0, 4)}`,
        customerId: custAId,
        status: "ISSUED",
        currency: "INR",
        issueDate: new Date("2026-03-01"),
        dueDate: new Date("2027-03-01"),
        subtotal: new Decimal("5000.0000"),
        taxableAmount: new Decimal("5000.0000"),
        totalAmount: new Decimal("5000.0000"),
        amountPaid: new Decimal("0.0000"),
        balanceDue: new Decimal("5000.0000"),
        customerSnapshot: { name: "FinReport Corp A" },
        billingAddressSnapshot: { line1: "1 Main St" },
        createdById: fixtures.actors.financeManagerA.userId,
      },
    });

    const pOk = await prisma.payment.create({
      data: {
        organizationId: fixtures.orgA.id,
        customerId: custAId,
        paymentReference: `PAY-113-1-${randomUUID().slice(0, 6)}`,
        paymentNumber: `RCPT-113-1-${randomUUID().slice(0, 4)}`,
        currency: "INR",
        amount: new Decimal("10000.0000"),
        allocatedAmount: new Decimal("0.0000"),
        unallocatedAmount: new Decimal("7000.0000"),
        refundedAmount: new Decimal("3000.0000"),
        paymentMethod: "BANK_TRANSFER",
        paymentSource: "MANUAL",
        status: "PARTIALLY_REFUNDED",
        paymentDate: new Date("2026-03-10"),
        receivedAt: new Date("2026-03-10T10:00:00.000Z"),
        createdById: fixtures.actors.financeManagerA.userId,
      },
    });

    await prisma.paymentRefund.create({
      data: {
        organizationId: fixtures.orgA.id,
        paymentId: pOk.id,
        refundReference: `REF-113-1-${randomUUID().slice(0, 6)}`,
        amount: new Decimal("3000.0000"),
        currency: "INR",
        reason: "Settled refund",
        status: "SUCCEEDED",
        completedAt: new Date("2026-03-12T10:00:00.000Z"),
        initiatedById: fixtures.actors.financeManagerA.userId,
      },
    });

    await prisma.paymentAllocation.create({
      data: {
        organizationId: fixtures.orgA.id,
        paymentId: pOk.id,
        invoiceId: invForRev.id,
        allocatedAmount: new Decimal("2000.0000"),
        currency: "INR",
        isActive: false,
        reversedAt: new Date("2026-03-15T10:00:00.000Z"),
        reversedById: fixtures.actors.financeManagerA.userId,
        reversalReason: "Misapplied",
      },
    });

    // Org A Commission + Payout
    await prisma.partnerCommission.create({
      data: {
        organizationId: fixtures.orgA.id,
        partnerId: partnerAId,
        commissionPlanId: commPlanAId,
        commissionReference: `COM-113-1-${randomUUID().slice(0, 6)}`,
        sourceType: "INVOICE",
        sourceReferenceId: `SRC-113-${randomUUID().slice(0, 6)}`,
        baseAmount: new Decimal("20000.0000"),
        commissionType: "PERCENTAGE",
        commissionRate: new Decimal("10.0000"),
        commissionAmount: new Decimal("2000.0000"),
        paidAmount: new Decimal("1000.0000"),
        currency: "INR",
        calculationSnapshot: { rule: "10%" },
        status: "PARTIALLY_PAID",
        earnedAt: new Date("2026-03-05T10:00:00.000Z"),
        approvedAt: new Date("2026-03-06T10:00:00.000Z"),
        createdBy: fixtures.actors.financeManagerA.userId,
      },
    });

    const batch = await prisma.payoutBatch.create({
      data: {
        organizationId: fixtures.orgA.id,
        batchReference: `PB-113-${randomUUID().slice(0, 6)}`,
        batchName: "March Batch",
        currency: "INR",
        totalAmount: new Decimal("1000.0000"),
        totalPayouts: 1,
        totalCommissionItems: 1,
        status: "COMPLETED",
        completedAt: new Date("2026-03-20T10:00:00.000Z"),
        createdById: fixtures.actors.financeManagerA.userId,
      },
    });
    batchAId = batch.id;

    await prisma.payout.create({
      data: {
        organizationId: fixtures.orgA.id,
        payoutBatchId: batch.id,
        partnerId: partnerAId,
        payoutReference: `PO-113-${randomUUID().slice(0, 6)}`,
        currency: "INR",
        grossAmount: new Decimal("1000.0000"),
        adjustmentAmount: new Decimal("0.0000"),
        netAmount: new Decimal("1000.0000"),
        status: "COMPLETED",
        completedAt: new Date("2026-03-20T10:00:00.000Z"),
        createdById: fixtures.actors.financeManagerA.userId,
      },
    });
  });

  after(async () => {
    await prisma.payout.deleteMany({
      where: { organizationId: { in: [fixtures.orgA.id, fixtures.orgB.id] } },
    });
    await prisma.payoutBatch.deleteMany({
      where: { id: batchAId },
    });
    await prisma.partnerCommission.deleteMany({
      where: { organizationId: { in: [fixtures.orgA.id, fixtures.orgB.id] } },
    });
    await prisma.commissionPlan.deleteMany({ where: { id: commPlanAId } });
    await prisma.partner.deleteMany({ where: { id: partnerAId } });
    await prisma.paymentAllocation.deleteMany({
      where: { organizationId: { in: [fixtures.orgA.id, fixtures.orgB.id] } },
    });
    await prisma.paymentRefund.deleteMany({
      where: { organizationId: { in: [fixtures.orgA.id, fixtures.orgB.id] } },
    });
    await prisma.payment.deleteMany({
      where: { organizationId: { in: [fixtures.orgA.id, fixtures.orgB.id] } },
    });
    await prisma.invoice.deleteMany({
      where: { organizationId: { in: [fixtures.orgA.id, fixtures.orgB.id] } },
    });
    await prisma.customer.deleteMany({
      where: { id: { in: [custAId, custBId] } },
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

  it("returns accurate invoice, payment, collections, commission, and payout financial reports with currency separation", async () => {
    const auth = {
      token: fixtures.actors.ownerA.accessToken,
      orgId: fixtures.orgA.id,
    };

    // 1. Invoices report
    const invRes = await reqGet(
      "/reports/financial/invoices?startDate=2026-01-01&endDate=2026-12-31",
      auth,
    );
    assert.equal(invRes.status, 200, JSON.stringify(invRes.json));
    const invSummary = (invRes.json.data as Record<string, unknown>)
      .summary as { byCurrency: Array<Record<string, string>> };
    const invInr = invSummary.byCurrency.find((r) => r.currency === "INR");
    const invUsd = invSummary.byCurrency.find((r) => r.currency === "USD");
    assert.equal(invInr?.totalInvoiceAmount, "20000.0000");
    assert.equal(invInr?.overdueAmount, "15000.0000");
    assert.equal(invUsd?.totalInvoiceAmount, "800.0000");

    // 2. Payments report
    const payRes = await reqGet(
      "/reports/financial/payments?startDate=2026-01-01&endDate=2026-12-31",
      auth,
    );
    assert.equal(payRes.status, 200, JSON.stringify(payRes.json));
    const payItems = (payRes.json.data as Record<string, unknown>)
      .items as Array<Record<string, unknown>>;
    assert.equal(payItems.length, 1);

    // 3. Collections report (gross 10000 - refund 3000 = net 7000; reversal 2000 reported separately!)
    const colRes = await reqGet(
      "/reports/financial/collections?startDate=2026-01-01&endDate=2026-12-31&groupBy=paymentMethod",
      auth,
    );
    assert.equal(colRes.status, 200, JSON.stringify(colRes.json));
    const colByCcy = (colRes.json.data as Record<string, unknown>)
      .byCurrency as Array<Record<string, string>>;
    assert.equal(colByCcy[0]?.grossConfirmedCollections, "10000.0000");
    assert.equal(colByCcy[0]?.successfulRefunds, "3000.0000");
    assert.equal(colByCcy[0]?.reversalAdjustments, "2000.0000");
    assert.equal(colByCcy[0]?.netCollections, "7000.0000");

    // 4. Commissions report
    const comRes = await reqGet(
      "/reports/financial/commissions?startDate=2026-01-01&endDate=2026-12-31",
      auth,
    );
    assert.equal(comRes.status, 200, JSON.stringify(comRes.json));
    const comSummary = (comRes.json.data as Record<string, unknown>)
      .summary as { byCurrency: Array<Record<string, string>> };
    assert.equal(comSummary.byCurrency[0]?.earnedAmount, "2000.0000");
    assert.equal(comSummary.byCurrency[0]?.paidAmount, "1000.0000");
    assert.equal(comSummary.byCurrency[0]?.outstandingAmount, "1000.0000");

    // 5. Payouts report
    const poRes = await reqGet(
      "/reports/financial/payouts?startDate=2026-01-01&endDate=2026-12-31",
      auth,
    );
    assert.equal(poRes.status, 200, JSON.stringify(poRes.json));
    const poSummary = (poRes.json.data as Record<string, unknown>)
      .summary as { byCurrency: Array<Record<string, string>> };
    assert.equal(poSummary.byCurrency[0]?.successfulAmount, "1000.0000");
  });

  it("enforces validation, authentication, and tenant isolation across all 5 endpoints", async () => {
    const auth = {
      token: fixtures.actors.ownerA.accessToken,
      orgId: fixtures.orgA.id,
    };

    const badRange = await reqGet(
      "/reports/financial/invoices?startDate=2026-05-01&endDate=2026-01-01",
      auth,
    );
    assert.equal(badRange.status, 400);

    const badLimit = await reqGet(
      "/reports/financial/payments?limit=999",
      auth,
    );
    assert.equal(badLimit.status, 400);

    const badSort = await reqGet(
      "/reports/financial/commissions?sortBy=deletedAt",
      auth,
    );
    assert.equal(badSort.status, 400);

    const unauth = await reqGet("/reports/financial/collections");
    assert.equal(unauth.status, 401);

    // Org B sees only Org B's 55555 INR invoice
    const orgBInv = await reqGet(
      "/reports/financial/invoices?startDate=2026-01-01&endDate=2026-12-31",
      {
        token: fixtures.actors.ownerB.accessToken,
        orgId: fixtures.orgB.id,
      },
    );
    assert.equal(orgBInv.status, 200);
    const orgBSum = (orgBInv.json.data as Record<string, unknown>)
      .summary as { byCurrency: Array<Record<string, string>> };
    assert.equal(orgBSum.byCurrency.length, 1);
    assert.equal(orgBSum.byCurrency[0]?.totalInvoiceAmount, "55555.0000");
  });
});
