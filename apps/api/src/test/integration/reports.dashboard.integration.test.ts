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

describe("Phase 11.2 — Dashboard Summary & KPI API (GET /api/v1/reports/dashboard)", () => {
  let fixtures: MultiTenantFixture;
  let apiBase: string;
  let closeServer: () => Promise<void>;

  let custAId: string;
  let custBId: string;
  let partnerAId: string;
  let partnerAPendingId: string;
  let commPlanAId: string;

  before(async () => {
    fixtures = await createMultiTenantFixtures();
    const server = await startTestServer(app);
    apiBase = server.apiBase;
    closeServer = server.close;

    const cA = await prisma.customer.create({
      data: {
        organizationId: fixtures.orgA.id,
        customerCode: `CUST-112-A-${randomUUID().slice(0, 6)}`,
        customerType: "BUSINESS",
        businessName: "Dashboard Corp A",
        status: "ACTIVE",
        createdBy: fixtures.actors.adminA.userId,
      },
    });
    custAId = cA.id;

    const cB = await prisma.customer.create({
      data: {
        organizationId: fixtures.orgB.id,
        customerCode: `CUST-112-B-${randomUUID().slice(0, 6)}`,
        customerType: "BUSINESS",
        businessName: "Dashboard Corp B",
        status: "ACTIVE",
        createdBy: fixtures.actors.adminB.userId,
      },
    });
    custBId = cB.id;

    const pA = await prisma.partner.create({
      data: {
        organizationId: fixtures.orgA.id,
        partnerCode: `PTR-112-A-${randomUUID().slice(0, 6)}`,
        partnerType: "BUSINESS",
        businessName: "Partner Active A",
        status: "ACTIVE",
        createdBy: fixtures.actors.adminA.userId,
      },
    });
    partnerAId = pA.id;

    const pPending = await prisma.partner.create({
      data: {
        organizationId: fixtures.orgA.id,
        partnerCode: `PTR-112-P-${randomUUID().slice(0, 6)}`,
        partnerType: "INDIVIDUAL",
        firstName: "Pending",
        lastName: "Partner",
        status: "PENDING",
        createdBy: fixtures.actors.adminA.userId,
      },
    });
    partnerAPendingId = pPending.id;

    const plan = await prisma.commissionPlan.create({
      data: {
        organizationId: fixtures.orgA.id,
        planCode: `PLAN-112-${randomUUID().slice(0, 6)}`,
        name: "Default Dashboard Plan",
        effectiveFrom: new Date("2026-01-01"),
        status: "ACTIVE",
        createdBy: fixtures.actors.adminA.userId,
      },
    });
    commPlanAId = plan.id;

    // Org A Invoices:
    // - INR ISSUED overdue (balance 10000)
    // - INR DRAFT (should NOT be counted in totalInvoiceValue)
    // - INR PAID (should NOT be counted in overdue)
    // - USD ISSUED not overdue (balance 500)
    await prisma.invoice.createMany({
      data: [
        {
          organizationId: fixtures.orgA.id,
          invoiceReference: `INV-112-1-${randomUUID().slice(0, 6)}`,
          invoiceNumber: `INV-112-001-${randomUUID().slice(0, 4)}`,
          customerId: custAId,
          status: "ISSUED",
          currency: "INR",
          issueDate: new Date("2026-05-01"),
          dueDate: new Date("2026-05-15"),
          subtotal: new Decimal("10000.0000"),
          taxableAmount: new Decimal("10000.0000"),
          totalAmount: new Decimal("10000.0000"),
          amountPaid: new Decimal("0.0000"),
          balanceDue: new Decimal("10000.0000"),
          customerSnapshot: { name: "Dashboard Corp A" },
          billingAddressSnapshot: { line1: "1 Main St" },
          createdById: fixtures.actors.financeManagerA.userId,
        },
        {
          organizationId: fixtures.orgA.id,
          invoiceReference: `INV-112-2-${randomUUID().slice(0, 6)}`,
          customerId: custAId,
          status: "DRAFT",
          currency: "INR",
          issueDate: new Date("2026-05-02"),
          dueDate: new Date("2026-05-20"),
          subtotal: new Decimal("9999.0000"),
          taxableAmount: new Decimal("9999.0000"),
          totalAmount: new Decimal("9999.0000"),
          amountPaid: new Decimal("0.0000"),
          balanceDue: new Decimal("9999.0000"),
          customerSnapshot: { name: "Dashboard Corp A" },
          billingAddressSnapshot: { line1: "1 Main St" },
          createdById: fixtures.actors.financeManagerA.userId,
        },
        {
          organizationId: fixtures.orgA.id,
          invoiceReference: `INV-112-3-${randomUUID().slice(0, 6)}`,
          invoiceNumber: `INV-112-003-${randomUUID().slice(0, 4)}`,
          customerId: custAId,
          status: "PAID",
          currency: "INR",
          issueDate: new Date("2026-05-03"),
          dueDate: new Date("2026-05-10"),
          subtotal: new Decimal("4000.0000"),
          taxableAmount: new Decimal("4000.0000"),
          totalAmount: new Decimal("4000.0000"),
          amountPaid: new Decimal("4000.0000"),
          balanceDue: new Decimal("0.0000"),
          customerSnapshot: { name: "Dashboard Corp A" },
          billingAddressSnapshot: { line1: "1 Main St" },
          createdById: fixtures.actors.financeManagerA.userId,
        },
        {
          organizationId: fixtures.orgA.id,
          invoiceReference: `INV-112-4-${randomUUID().slice(0, 6)}`,
          invoiceNumber: `INV-112-004-${randomUUID().slice(0, 4)}`,
          customerId: custAId,
          status: "ISSUED",
          currency: "USD",
          issueDate: new Date("2026-05-05"),
          dueDate: new Date("2027-05-05"),
          subtotal: new Decimal("500.0000"),
          taxableAmount: new Decimal("500.0000"),
          totalAmount: new Decimal("500.0000"),
          amountPaid: new Decimal("0.0000"),
          balanceDue: new Decimal("500.0000"),
          customerSnapshot: { name: "Dashboard Corp A" },
          billingAddressSnapshot: { line1: "1 Main St" },
          createdById: fixtures.actors.financeManagerA.userId,
        },
      ],
    });

    // Org B Invoice (must NEVER appear in Org A dashboard)
    await prisma.invoice.create({
      data: {
        organizationId: fixtures.orgB.id,
        invoiceReference: `INV-112-B-${randomUUID().slice(0, 6)}`,
        invoiceNumber: `INV-112-B1-${randomUUID().slice(0, 4)}`,
        customerId: custBId,
        status: "ISSUED",
        currency: "INR",
        issueDate: new Date("2026-05-01"),
        dueDate: new Date("2026-05-15"),
        subtotal: new Decimal("77777.0000"),
        taxableAmount: new Decimal("77777.0000"),
        totalAmount: new Decimal("77777.0000"),
        amountPaid: new Decimal("0.0000"),
        balanceDue: new Decimal("77777.0000"),
        customerSnapshot: { name: "Dashboard Corp B" },
        billingAddressSnapshot: { line1: "2 Main St" },
        createdById: fixtures.actors.ownerB.userId,
      },
    });

    // Org A Payments:
    // - INR SUCCEEDED 8000 (with SUCCEEDED refund 2000 & PENDING refund 1000) -> net collections 6000
    // - INR PENDING 3000 (excluded from collections)
    // - INR FAILED 1500 (excluded from collections)
    const pOk = await prisma.payment.create({
      data: {
        organizationId: fixtures.orgA.id,
        customerId: custAId,
        paymentReference: `PAY-112-OK-${randomUUID().slice(0, 6)}`,
        paymentNumber: `RCPT-112-1-${randomUUID().slice(0, 4)}`,
        currency: "INR",
        amount: new Decimal("8000.0000"),
        allocatedAmount: new Decimal("0.0000"),
        unallocatedAmount: new Decimal("6000.0000"),
        refundedAmount: new Decimal("2000.0000"),
        paymentMethod: "BANK_TRANSFER",
        paymentSource: "MANUAL",
        status: "PARTIALLY_REFUNDED",
        paymentDate: new Date("2026-05-04"),
        receivedAt: new Date("2026-05-04T12:00:00.000Z"),
        createdById: fixtures.actors.financeManagerA.userId,
      },
    });

    await prisma.paymentRefund.createMany({
      data: [
        {
          organizationId: fixtures.orgA.id,
          paymentId: pOk.id,
          refundReference: `REF-112-OK-${randomUUID().slice(0, 6)}`,
          amount: new Decimal("2000.0000"),
          currency: "INR",
          reason: "Settled partial refund",
          status: "SUCCEEDED",
          completedAt: new Date("2026-05-06T12:00:00.000Z"),
          initiatedById: fixtures.actors.financeManagerA.userId,
        },
        {
          organizationId: fixtures.orgA.id,
          paymentId: pOk.id,
          refundReference: `REF-112-PEND-${randomUUID().slice(0, 6)}`,
          amount: new Decimal("1000.0000"),
          currency: "INR",
          reason: "Pending refund must NOT reduce collections",
          status: "PENDING",
          initiatedById: fixtures.actors.financeManagerA.userId,
        },
      ],
    });

    await prisma.payment.createMany({
      data: [
        {
          organizationId: fixtures.orgA.id,
          customerId: custAId,
          paymentReference: `PAY-112-PEND-${randomUUID().slice(0, 6)}`,
          currency: "INR",
          amount: new Decimal("3000.0000"),
          allocatedAmount: new Decimal("0.0000"),
          unallocatedAmount: new Decimal("3000.0000"),
          refundedAmount: new Decimal("0.0000"),
          paymentMethod: "BANK_TRANSFER",
          paymentSource: "MANUAL",
          status: "PENDING",
          paymentDate: new Date("2026-05-05"),
          createdById: fixtures.actors.financeManagerA.userId,
        },
        {
          organizationId: fixtures.orgA.id,
          customerId: custAId,
          paymentReference: `PAY-112-FAIL-${randomUUID().slice(0, 6)}`,
          currency: "INR",
          amount: new Decimal("1500.0000"),
          allocatedAmount: new Decimal("0.0000"),
          unallocatedAmount: new Decimal("1500.0000"),
          refundedAmount: new Decimal("0.0000"),
          paymentMethod: "CHEQUE",
          paymentSource: "MANUAL",
          status: "FAILED",
          paymentDate: new Date("2026-05-05"),
          createdById: fixtures.actors.financeManagerA.userId,
        },
      ],
    });

    // Org A Commissions: APPROVED 1200 (paid 400), PENDING_REVIEW 500
    await prisma.partnerCommission.createMany({
      data: [
        {
          organizationId: fixtures.orgA.id,
          partnerId: partnerAId,
          commissionPlanId: commPlanAId,
          commissionReference: `COM-112-1-${randomUUID().slice(0, 6)}`,
          sourceType: "INVOICE",
          sourceReferenceId: `DEAL-112-1-${randomUUID().slice(0, 4)}`,
          baseAmount: new Decimal("12000.0000"),
          commissionType: "PERCENTAGE",
          commissionRate: new Decimal("10.0000"),
          commissionAmount: new Decimal("1200.0000"),
          paidAmount: new Decimal("400.0000"),
          currency: "INR",
          calculationSnapshot: { rule: "10%" },
          status: "PARTIALLY_PAID",
          earnedAt: new Date("2026-05-05T10:00:00.000Z"),
          approvedAt: new Date("2026-05-06T10:00:00.000Z"),
          createdBy: fixtures.actors.financeManagerA.userId,
        },
        {
          organizationId: fixtures.orgA.id,
          partnerId: partnerAId,
          commissionPlanId: commPlanAId,
          commissionReference: `COM-112-2-${randomUUID().slice(0, 6)}`,
          sourceType: "INVOICE",
          sourceReferenceId: `DEAL-112-2-${randomUUID().slice(0, 4)}`,
          baseAmount: new Decimal("5000.0000"),
          commissionType: "PERCENTAGE",
          commissionRate: new Decimal("10.0000"),
          commissionAmount: new Decimal("500.0000"),
          paidAmount: new Decimal("0.0000"),
          currency: "INR",
          calculationSnapshot: { rule: "10%" },
          status: "PENDING_REVIEW",
          earnedAt: new Date("2026-05-07T10:00:00.000Z"),
          createdBy: fixtures.actors.financeManagerA.userId,
        },
      ],
    });
  });

  after(async () => {
    await prisma.paymentRefund.deleteMany({
      where: { organizationId: { in: [fixtures.orgA.id, fixtures.orgB.id] } },
    });
    await prisma.payment.deleteMany({
      where: { organizationId: { in: [fixtures.orgA.id, fixtures.orgB.id] } },
    });
    await prisma.partnerCommission.deleteMany({
      where: { organizationId: { in: [fixtures.orgA.id, fixtures.orgB.id] } },
    });
    await prisma.commissionPlan.deleteMany({
      where: { id: commPlanAId },
    });
    await prisma.partner.deleteMany({
      where: { id: { in: [partnerAId, partnerAPendingId] } },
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

  it("returns accurate currency-grouped KPIs excluding draft invoices, pending/failed payments, pending refunds, and Org B data", async () => {
    const res = await reqGet(
      "/reports/dashboard?from=2026-05-01&to=2026-05-31",
      {
        token: fixtures.actors.ownerA.accessToken,
        orgId: fixtures.orgA.id,
      },
    );
    assert.equal(res.status, 200, JSON.stringify(res.json));
    const data = res.json.data as Record<string, unknown>;
    const financial = data.financial as {
      byCurrency: Array<Record<string, string>>;
      invoiceCounts: Record<string, number>;
    };

    const inr = financial.byCurrency.find((r) => r.currency === "INR");
    const usd = financial.byCurrency.find((r) => r.currency === "USD");
    assert.ok(inr);
    assert.ok(usd);

    // INR: 10000 ISSUED + 4000 PAID = 14000 (DRAFT 9999 excluded, OrgB 77777 excluded)
    assert.equal(inr.totalInvoiceValue, "14000.0000");
    assert.equal(inr.outstandingInvoiceBalance, "10000.0000");
    assert.equal(inr.overdueInvoiceBalance, "10000.0000");
    assert.equal(financial.invoiceCounts.overdue, 1);

    // INR Payments: 8000 confirmed - 2000 succeeded refund = 6000 (PENDING 3000, FAILED 1500, pending refund 1000 excluded)
    assert.equal(inr.confirmedPaymentAmount, "8000.0000");
    assert.equal(inr.successfulRefundAmount, "2000.0000");
    assert.equal(inr.confirmedCollections, "6000.0000");
    assert.equal(inr.pendingPaymentAmount, "3000.0000");
    assert.equal(inr.failedPaymentAmount, "1500.0000");

    // USD kept strictly separate
    assert.equal(usd.totalInvoiceValue, "500.0000");
    assert.equal(usd.overdueInvoiceBalance, "0.0000");

    // Commissions
    const commissions = data.commissions as {
      count: number;
      byCurrency: Array<Record<string, string>>;
    };
    assert.equal(commissions.count, 2);
    const commInr = commissions.byCurrency.find((c) => c.currency === "INR");
    assert.ok(commInr);
    assert.equal(commInr.totalAmount, "1700.0000");
    assert.equal(commInr.pendingAmount, "500.0000");
    assert.equal(commInr.approvedAmount, "1200.0000");
    assert.equal(commInr.paidAmount, "400.0000");
    assert.equal(commInr.outstandingAmount, "800.0000");

    // Partners
    const partners = data.partners as Record<string, number>;
    assert.equal(partners.total, 2);
    assert.equal(partners.active, 1);
    assert.equal(partners.pending, 1);
    assert.equal(partners.partnersWithCommissions, 1);
  });

  it("handles currency filtering, invalid query params, auth, and domain-level section redaction", async () => {
    const ownerAuth = {
      token: fixtures.actors.ownerA.accessToken,
      orgId: fixtures.orgA.id,
    };

    // Currency filter returns only USD
    const usdOnly = await reqGet(
      "/reports/dashboard?from=2026-05-01&to=2026-05-31&currency=USD",
      ownerAuth,
    );
    assert.equal(usdOnly.status, 200);
    const usdFin = (usdOnly.json.data as Record<string, unknown>).financial as {
      byCurrency: Array<Record<string, string>>;
    };
    assert.equal(usdFin.byCurrency.length, 1);
    assert.equal(usdFin.byCurrency[0]?.currency, "USD");

    // Invalid date range (to < from) -> 400
    const badRange = await reqGet(
      "/reports/dashboard?from=2026-06-01&to=2026-05-01",
      ownerAuth,
    );
    assert.equal(badRange.status, 400);

    // Client-supplied organizationId rejected by .strict() -> 400
    const badOrgParam = await reqGet(
      `/reports/dashboard?organizationId=${fixtures.orgB.id}`,
      ownerAuth,
    );
    assert.equal(badOrgParam.status, 400);

    // Unauthenticated -> 401
    const unauth = await reqGet("/reports/dashboard");
    assert.equal(unauth.status, 401);

    // Org B sees ONLY Org B's 77777 INR invoice
    const orgBRes = await reqGet(
      "/reports/dashboard?from=2026-05-01&to=2026-05-31",
      {
        token: fixtures.actors.ownerB.accessToken,
        orgId: fixtures.orgB.id,
      },
    );
    assert.equal(orgBRes.status, 200);
    const orgBFin = (orgBRes.json.data as Record<string, unknown>)
      .financial as { byCurrency: Array<Record<string, string>> };
    assert.equal(orgBFin.byCurrency.length, 1);
    assert.equal(orgBFin.byCurrency[0]?.totalInvoiceValue, "77777.0000");

    // Historical date window has 0 billed invoices and 0 collections (overdue snapshot reflects current unpaid overdue balance)
    const emptyRes = await reqGet(
      "/reports/dashboard?from=2020-01-01&to=2020-01-31",
      ownerAuth,
    );
    assert.equal(emptyRes.status, 200);
    const emptyFin = (emptyRes.json.data as Record<string, unknown>)
      .financial as { byCurrency: Array<Record<string, string>> };
    assert.equal(emptyFin.byCurrency.length, 1);
    assert.equal(emptyFin.byCurrency[0]?.totalInvoiceValue, "0.0000");
    assert.equal(emptyFin.byCurrency[0]?.confirmedCollections, "0.0000");
    assert.equal(emptyFin.byCurrency[0]?.pendingPaymentAmount, "0.0000");
    assert.equal(emptyFin.byCurrency[0]?.failedPaymentAmount, "0.0000");
    assert.equal(emptyFin.byCurrency[0]?.overdueInvoiceBalance, "10000.0000");
  });
});
