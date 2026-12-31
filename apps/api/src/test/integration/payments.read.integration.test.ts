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

describe("Phase 10.3 — Payment Listing, Details & Summary APIs", () => {
  let fixtures: MultiTenantFixture;
  let apiBase: string;
  let closeServer: () => Promise<void>;

  let custA1Id: string;
  let custA2Id: string;
  let custBId: string;
  let invA1Id: string;
  let invA2Id: string;
  let paySucceededInrId: string;
  let payPendingInrId: string;
  let payFailedInrId: string;
  let paySucceededUsdId: string;
  let payBId: string;

  const createdPaymentIds: string[] = [];
  const createdInvoiceIds: string[] = [];

  before(async () => {
    fixtures = await createMultiTenantFixtures();
    const server = await startTestServer(app);
    apiBase = server.apiBase;
    closeServer = server.close;

    const cA1 = await prisma.customer.create({
      data: {
        organizationId: fixtures.orgA.id,
        customerCode: "CUST-103-A1",
        customerType: "BUSINESS",
        businessName: "Polaris Energy Pvt Ltd",
        status: "ACTIVE",
        createdBy: fixtures.actors.adminA.userId,
      },
    });
    custA1Id = cA1.id;

    const cA2 = await prisma.customer.create({
      data: {
        organizationId: fixtures.orgA.id,
        customerCode: "CUST-103-A2",
        customerType: "INDIVIDUAL",
        firstName: "Aarav",
        lastName: "Patel",
        status: "ACTIVE",
        createdBy: fixtures.actors.adminA.userId,
      },
    });
    custA2Id = cA2.id;

    const cB = await prisma.customer.create({
      data: {
        organizationId: fixtures.orgB.id,
        customerCode: "CUST-103-B1",
        customerType: "BUSINESS",
        businessName: "OrgB Confidential",
        status: "ACTIVE",
        createdBy: fixtures.actors.adminB.userId,
      },
    });
    custBId = cB.id;

    const inv1 = await prisma.invoice.create({
      data: {
        organizationId: fixtures.orgA.id,
        customerId: custA1Id,
        invoiceReference: `INV-REF-103-1-${randomUUID().slice(0, 6)}`,
        invoiceNumber: `INV-103-1-${randomUUID().slice(0, 6)}`,
        status: "ISSUED",
        currency: "INR",
        subtotal: new Decimal("10000"),
        taxableAmount: new Decimal("10000"),
        totalAmount: new Decimal("10000"),
        balanceDue: new Decimal("10000"),
      },
    });
    invA1Id = inv1.id;
    createdInvoiceIds.push(invA1Id);

    const inv2 = await prisma.invoice.create({
      data: {
        organizationId: fixtures.orgA.id,
        customerId: custA1Id,
        invoiceReference: `INV-REF-103-2-${randomUUID().slice(0, 6)}`,
        invoiceNumber: `INV-103-2-${randomUUID().slice(0, 6)}`,
        status: "ISSUED",
        currency: "INR",
        subtotal: new Decimal("5000"),
        taxableAmount: new Decimal("5000"),
        totalAmount: new Decimal("5000"),
        balanceDue: new Decimal("5000"),
      },
    });
    invA2Id = inv2.id;
    createdInvoiceIds.push(invA2Id);

    // 1. SUCCEEDED INR 15000 with TWO allocations (must NOT double-count in summary!)
    const p1 = await prisma.payment.create({
      data: {
        organizationId: fixtures.orgA.id,
        customerId: custA1Id,
        paymentReference: "PAY-REF-103-001",
        paymentNumber: "RCPT-103-0001",
        status: "SUCCEEDED",
        currency: "INR",
        amount: new Decimal("15000.0000"),
        allocatedAmount: new Decimal("15000.0000"),
        unallocatedAmount: new Decimal("0.0000"),
        refundedAmount: new Decimal("2000.0000"),
        paymentMethod: "BANK_TRANSFER",
        paymentSource: "MANUAL",
        paymentDate: new Date("2026-12-20T00:00:00.000Z"),
        transactionReference: "UTR-103-ALPHA",
      },
    });
    paySucceededInrId = p1.id;
    createdPaymentIds.push(paySucceededInrId);

    await prisma.paymentAllocation.createMany({
      data: [
        {
          organizationId: fixtures.orgA.id,
          paymentId: paySucceededInrId,
          invoiceId: invA1Id,
          allocatedAmount: new Decimal("10000.0000"),
          currency: "INR",
          isActive: true,
        },
        {
          organizationId: fixtures.orgA.id,
          paymentId: paySucceededInrId,
          invoiceId: invA2Id,
          allocatedAmount: new Decimal("5000.0000"),
          currency: "INR",
          isActive: true,
        },
      ],
    });

    await prisma.paymentRefund.createMany({
      data: [
        {
          organizationId: fixtures.orgA.id,
          paymentId: paySucceededInrId,
          refundReference: "REF-103-001",
          amount: new Decimal("2000.0000"),
          currency: "INR",
          reason: "Partial refund",
          status: "SUCCEEDED",
          completedAt: new Date("2026-12-25T00:00:00.000Z"),
        },
        {
          organizationId: fixtures.orgA.id,
          paymentId: paySucceededInrId,
          refundReference: "REF-103-002",
          amount: new Decimal("500.0000"),
          currency: "INR",
          reason: "Pending refund must be excluded",
          status: "PENDING",
        },
      ],
    });

    await prisma.paymentStatusHistory.create({
      data: {
        organizationId: fixtures.orgA.id,
        paymentId: paySucceededInrId,
        previousStatus: "PENDING",
        newStatus: "SUCCEEDED",
        reason: "Confirmed",
      },
    });

    // 2. PENDING INR 3000
    const p2 = await prisma.payment.create({
      data: {
        organizationId: fixtures.orgA.id,
        customerId: custA2Id,
        paymentReference: "PAY-REF-103-002",
        status: "PENDING",
        currency: "INR",
        amount: new Decimal("3000.0000"),
        unallocatedAmount: new Decimal("3000.0000"),
        paymentMethod: "UPI",
        paymentSource: "OFFLINE",
        paymentDate: new Date("2026-12-28T00:00:00.000Z"),
      },
    });
    payPendingInrId = p2.id;
    createdPaymentIds.push(payPendingInrId);

    // 3. FAILED INR 1000
    const p3 = await prisma.payment.create({
      data: {
        organizationId: fixtures.orgA.id,
        customerId: custA2Id,
        paymentReference: "PAY-REF-103-003",
        status: "FAILED",
        currency: "INR",
        amount: new Decimal("1000.0000"),
        paymentMethod: "CARD",
        paymentSource: "MANUAL",
        paymentDate: new Date("2026-12-29T00:00:00.000Z"),
      },
    });
    payFailedInrId = p3.id;
    createdPaymentIds.push(payFailedInrId);

    // 4. SUCCEEDED USD 500
    const p4 = await prisma.payment.create({
      data: {
        organizationId: fixtures.orgA.id,
        customerId: custA1Id,
        paymentReference: "PAY-REF-103-004",
        paymentNumber: "RCPT-103-0002",
        status: "SUCCEEDED",
        currency: "USD",
        amount: new Decimal("500.0000"),
        unallocatedAmount: new Decimal("500.0000"),
        paymentMethod: "BANK_TRANSFER",
        paymentSource: "MANUAL",
        paymentDate: new Date("2026-12-30T00:00:00.000Z"),
      },
    });
    paySucceededUsdId = p4.id;
    createdPaymentIds.push(paySucceededUsdId);

    // 5. OrgB payment (isolated)
    const pB = await prisma.payment.create({
      data: {
        organizationId: fixtures.orgB.id,
        customerId: custBId,
        paymentReference: "PAY-REF-103-B01",
        status: "SUCCEEDED",
        currency: "INR",
        amount: new Decimal("999999.0000"),
        paymentMethod: "BANK_TRANSFER",
        paymentSource: "MANUAL",
        paymentDate: new Date("2026-12-30T00:00:00.000Z"),
      },
    });
    payBId = pB.id;
    createdPaymentIds.push(payBId);
  });

  after(async () => {
    if (createdPaymentIds.length > 0) {
      await prisma.paymentRefund.deleteMany({
        where: { paymentId: { in: createdPaymentIds } },
      });
      await prisma.paymentStatusHistory.deleteMany({
        where: { paymentId: { in: createdPaymentIds } },
      });
      await prisma.paymentAllocation.deleteMany({
        where: { paymentId: { in: createdPaymentIds } },
      });
      await prisma.payment.deleteMany({
        where: { id: { in: createdPaymentIds } },
      });
    }
    if (createdInvoiceIds.length > 0) {
      await prisma.invoice.deleteMany({
        where: { id: { in: createdInvoiceIds } },
      });
    }
    await prisma.customer.deleteMany({
      where: { id: { in: [custA1Id, custA2Id, custBId] } },
    });

    await closeServer();
    await fixtures.cleanup();
  });

  async function getJson(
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

  it("lists payments with pagination, search, filters, invoice filter, and sorting", async () => {
    const auth = {
      token: fixtures.actors.viewerA.accessToken,
      orgId: fixtures.orgA.id,
    };

    const page1 = await getJson("/payments?page=1&limit=2&sortBy=amount&sortOrder=desc", auth);
    assert.equal(page1.status, 200);
    assert.equal((page1.json.data as Array<unknown>).length, 2);
    assert.equal((page1.json.pagination as Record<string, number>).total, 4);
    assert.equal((page1.json.data as Array<Record<string, unknown>>)[0]!.id, paySucceededInrId);

    const byTxn = await getJson("/payments?search=UTR-103-ALPHA", auth);
    assert.equal(byTxn.status, 200);
    assert.equal((byTxn.json.data as Array<unknown>).length, 1);

    const byCust = await getJson("/payments?search=Polaris", auth);
    assert.equal(byCust.status, 200);
    assert.equal((byCust.json.data as Array<unknown>).length, 2);

    const byInvoice = await getJson(`/payments?invoiceId=${invA1Id}`, auth);
    assert.equal(byInvoice.status, 200);
    assert.equal((byInvoice.json.data as Array<Record<string, unknown>>)[0]!.id, paySucceededInrId);

    const byStatusMethod = await getJson("/payments?status=PENDING&paymentMethod=UPI", auth);
    assert.equal(byStatusMethod.status, 200);
    assert.equal((byStatusMethod.json.data as Array<Record<string, unknown>>)[0]!.id, payPendingInrId);

    const byRange = await getJson("/payments?minAmount=2000&maxAmount=4000&currency=INR", auth);
    assert.equal(byRange.status, 200);
    assert.equal((byRange.json.data as Array<unknown>).length, 1);

    // Invalid query params -> 400
    assert.equal((await getJson("/payments?limit=101", auth)).status, 400);
    assert.equal((await getJson("/payments?sortBy=badField", auth)).status, 400);
    assert.equal((await getJson("/payments?startDate=2026-12-31&endDate=2026-01-01", auth)).status, 400);
  });

  it("retrieves payment details with allocations, history, and refunds, and isolates tenants", async () => {
    const auth = {
      token: fixtures.actors.viewerA.accessToken,
      orgId: fixtures.orgA.id,
    };

    const details = await getJson(`/payments/${paySucceededInrId}`, auth);
    assert.equal(details.status, 200);
    const data = details.json.data as Record<string, unknown>;
    assert.equal(data.paymentNumber, "RCPT-103-0001");
    assert.equal((data.allocations as Array<unknown>).length, 2);
    assert.equal((data.statusHistory as Array<unknown>).length, 1);
    assert.equal((data.refunds as Array<unknown>).length, 2);

    // Cross-tenant & invalid ID
    assert.equal((await getJson(`/payments/${payBId}`, auth)).status, 404);
    assert.equal((await getJson(`/payments/${randomUUID()}`, auth)).status, 404);
    assert.equal((await getJson("/payments/not-a-uuid", auth)).status, 400);
  });

  it("computes multi-currency payment summary without double-counting allocations and excludes unconfirmed payments", async () => {
    const auth = {
      token: fixtures.actors.viewerA.accessToken,
      orgId: fixtures.orgA.id,
    };

    const summary = await getJson("/payments/summary", auth);
    assert.equal(summary.status, 200);
    const data = summary.json.data as {
      totalPayments: number;
      statusCounts: Record<string, number>;
      amountsByCurrency: Array<Record<string, string>>;
    };

    assert.equal(data.totalPayments, 4);
    assert.equal(data.statusCounts.succeeded, 2);
    assert.equal(data.statusCounts.pending, 1);
    assert.equal(data.statusCounts.failed, 1);

    const inr = data.amountsByCurrency.find((a) => a.currency === "INR");
    const usd = data.amountsByCurrency.find((a) => a.currency === "USD");
    assert.ok(inr);
    // 15000 (NOT 30000 from 2 allocations!), 3000 pending, 1000 failed, 2000 succeeded refund (excludes 500 PENDING refund)
    assert.equal(inr.confirmedAmount, "15000.0000");
    assert.equal(inr.pendingAmount, "3000.0000");
    assert.equal(inr.failedAmount, "1000.0000");
    assert.equal(inr.refundedAmount, "2000.0000");
    assert.equal(inr.netConfirmedAmount, "13000.0000");

    assert.ok(usd);
    assert.equal(usd.confirmedAmount, "500.0000");
    assert.equal(usd.netConfirmedAmount, "500.0000");

    // Security checks
    assert.equal((await getJson("/payments", { orgId: fixtures.orgA.id })).status, 401);
    assert.equal(
      (
        await getJson("/payments/summary", {
          token: fixtures.actors.viewerA.accessToken,
          orgId: fixtures.orgB.id,
        })
      ).status,
      403,
    );
  });
});
