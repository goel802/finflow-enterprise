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

describe("Phase 10.5 — Invoice-Payment Allocation & Reconciliation APIs", () => {
  let fixtures: MultiTenantFixture;
  let apiBase: string;
  let closeServer: () => Promise<void>;

  let custA1Id: string;
  let custA2Id: string;
  let custBId: string;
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
        customerCode: `CUST-105-A1-${randomUUID().slice(0, 6)}`,
        customerType: "BUSINESS",
        businessName: "Solstice Corp Pvt Ltd",
        status: "ACTIVE",
        createdBy: fixtures.actors.adminA.userId,
      },
    });
    custA1Id = cA1.id;

    const cA2 = await prisma.customer.create({
      data: {
        organizationId: fixtures.orgA.id,
        customerCode: `CUST-105-A2-${randomUUID().slice(0, 6)}`,
        customerType: "INDIVIDUAL",
        firstName: "Riya",
        lastName: "Sen",
        status: "ACTIVE",
        createdBy: fixtures.actors.adminA.userId,
      },
    });
    custA2Id = cA2.id;

    const cB = await prisma.customer.create({
      data: {
        organizationId: fixtures.orgB.id,
        customerCode: `CUST-105-B1-${randomUUID().slice(0, 6)}`,
        customerType: "BUSINESS",
        businessName: "OrgB Co",
        status: "ACTIVE",
        createdBy: fixtures.actors.adminB.userId,
      },
    });
    custBId = cB.id;
  });

  after(async () => {
    if (createdInvoiceIds.length > 0) {
      await prisma.invoiceActivity.deleteMany({
        where: { invoiceId: { in: createdInvoiceIds } },
      });
      await prisma.invoiceStatusHistory.deleteMany({
        where: { invoiceId: { in: createdInvoiceIds } },
      });
    }
    if (createdPaymentIds.length > 0) {
      await prisma.paymentActivity.deleteMany({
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

  async function reqJson(
    method: string,
    pathUrl: string,
    body?: unknown,
    options?: { token?: string; orgId?: string },
  ) {
    const headers: Record<string, string> = {};
    if (body !== undefined) headers["content-type"] = "application/json";
    if (options?.token) headers.authorization = `Bearer ${options.token}`;
    if (options?.orgId) headers[ORGANIZATION_ID_HEADER] = options.orgId;
    const res = await fetch(`${apiBase}${pathUrl}`, {
      method,
      headers,
      body: body !== undefined ? JSON.stringify(body) : undefined,
    });
    const json = (await res.json()) as Record<string, unknown>;
    return { status: res.status, json };
  }

  async function makeInvoice(
    orgId: string,
    customerId: string,
    total: string,
    status: "DRAFT" | "ISSUED" = "ISSUED",
    currency = "INR",
  ) {
    const inv = await prisma.invoice.create({
      data: {
        organizationId: orgId,
        customerId,
        invoiceReference: `INV-REF-105-${randomUUID().slice(0, 8)}`,
        invoiceNumber:
          status === "ISSUED" ? `INV-105-${randomUUID().slice(0, 8)}` : null,
        status,
        currency,
        subtotal: new Decimal(total),
        taxableAmount: new Decimal(total),
        totalAmount: new Decimal(total),
        amountPaid: new Decimal("0.0000"),
        balanceDue: new Decimal(total),
      },
    });
    createdInvoiceIds.push(inv.id);
    return inv.id;
  }

  async function makePayment(
    orgId: string,
    customerId: string,
    amount: string,
    status: "PENDING" | "SUCCEEDED" | "FAILED" = "SUCCEEDED",
    currency = "INR",
  ) {
    const p = await prisma.payment.create({
      data: {
        organizationId: orgId,
        customerId,
        paymentReference: `PAY-REF-105-${randomUUID().slice(0, 8)}`,
        paymentNumber:
          status === "SUCCEEDED"
            ? `RCPT-105-${randomUUID().slice(0, 8)}`
            : null,
        status,
        currency,
        amount: new Decimal(amount),
        allocatedAmount: new Decimal("0.0000"),
        unallocatedAmount:
          status === "SUCCEEDED" ? new Decimal(amount) : new Decimal("0.0000"),
        paymentDate: new Date("2026-12-30T00:00:00.000Z"),
        receivedAt: status === "SUCCEEDED" ? new Date() : null,
      },
    });
    createdPaymentIds.push(p.id);
    return p.id;
  }

  it("allocates confirmed payment across multiple invoices, reconciles balances, and exposes payment history", async () => {
    const invExistingId = await makeInvoice(fixtures.orgA.id, custA1Id, "5000.0000");
    const invAId = await makeInvoice(fixtures.orgA.id, custA1Id, "10000.0000");
    const invBId = await makeInvoice(fixtures.orgA.id, custA1Id, "8000.0000");
    const payId = await makePayment(fixtures.orgA.id, custA1Id, "20000.0000", "SUCCEEDED");

    const auth = {
      token: fixtures.actors.financeManagerA.accessToken,
      orgId: fixtures.orgA.id,
    };

    // First allocation: 5000 to invExisting
    const first = await reqJson(
      "POST",
      `/payments/${payId}/allocations`,
      { allocations: [{ invoiceId: invExistingId, amount: "5000.00" }], reason: "Initial allocation" },
      auth,
    );
    assert.equal(first.status, 201);

    // Second allocation: 10000 to invA (full -> PAID), 5000 to invB (partial -> PARTIALLY_PAID)
    const second = await reqJson(
      "POST",
      `/payments/${payId}/allocations`,
      {
        allocations: [
          { invoiceId: invAId, amount: "10000.00" },
          { invoiceId: invBId, amount: "5000.00" },
        ],
        reason: "Remaining allocation",
      },
      auth,
    );
    assert.equal(second.status, 201);
    const secondData = second.json.data as Record<string, unknown>;
    assert.equal(secondData.allocatedAmount, "20000.0000");
    assert.equal(secondData.unallocatedAmount, "0.0000");

    // Verify Invoice A -> PAID (balance 0), Invoice B -> PARTIALLY_PAID (balance 3000)
    const invA = await prisma.invoice.findUniqueOrThrow({ where: { id: invAId } });
    const invB = await prisma.invoice.findUniqueOrThrow({ where: { id: invBId } });
    assert.equal(invA.status, "PAID");
    assert.equal(invA.amountPaid.toFixed(4), "10000.0000");
    assert.equal(invA.balanceDue.toFixed(4), "0.0000");
    assert.equal(invB.status, "PARTIALLY_PAID");
    assert.equal(invB.amountPaid.toFixed(4), "5000.0000");
    assert.equal(invB.balanceDue.toFixed(4), "3000.0000");

    // GET /payments/:paymentId/allocations
    const payAllocs = await reqJson("GET", `/payments/${payId}/allocations`, undefined, {
      token: fixtures.actors.viewerA.accessToken,
      orgId: fixtures.orgA.id,
    });
    assert.equal(payAllocs.status, 200);
    assert.equal(((payAllocs.json.data as Record<string, unknown>).allocations as Array<unknown>).length, 3);

    // GET /invoices/:invoiceId/payments
    const invHist = await reqJson("GET", `/invoices/${invBId}/payments`, undefined, {
      token: fixtures.actors.viewerA.accessToken,
      orgId: fixtures.orgA.id,
    });
    assert.equal(invHist.status, 200);
    const invHistData = invHist.json.data as {
      invoice: Record<string, unknown>;
      payments: Array<Record<string, unknown>>;
    };
    assert.equal(invHistData.invoice.status, "PARTIALLY_PAID");
    assert.equal(invHistData.payments.length, 1);
    assert.equal(invHistData.payments[0]!.allocatedAmount, "5000.0000");
  });

  it("rejects ineligible payments, ineligible invoices, mismatches, over-allocations, and cross-tenant access", async () => {
    const invAId = await makeInvoice(fixtures.orgA.id, custA1Id, "5000.0000");
    const invDraftId = await makeInvoice(fixtures.orgA.id, custA1Id, "1000.0000", "DRAFT");
    const invUsdId = await makeInvoice(fixtures.orgA.id, custA1Id, "1000.0000", "ISSUED", "USD");
    const invOtherCustId = await makeInvoice(fixtures.orgA.id, custA2Id, "1000.0000");
    const invBId = await makeInvoice(fixtures.orgB.id, custBId, "1000.0000");

    const pendingPayId = await makePayment(fixtures.orgA.id, custA1Id, "5000.0000", "PENDING");
    const failedPayId = await makePayment(fixtures.orgA.id, custA1Id, "5000.0000", "FAILED");
    const okPayId = await makePayment(fixtures.orgA.id, custA1Id, "2000.0000", "SUCCEEDED");
    const auth = {
      token: fixtures.actors.financeManagerA.accessToken,
      orgId: fixtures.orgA.id,
    };

    // PENDING & FAILED payments rejected -> 422
    assert.equal(
      (await reqJson("POST", `/payments/${pendingPayId}/allocations`, { allocations: [{ invoiceId: invAId, amount: "100" }] }, auth)).status,
      422,
    );
    assert.equal(
      (await reqJson("POST", `/payments/${failedPayId}/allocations`, { allocations: [{ invoiceId: invAId, amount: "100" }] }, auth)).status,
      422,
    );

    // Exceeds payment balance (2000) -> 422
    assert.equal(
      (await reqJson("POST", `/payments/${okPayId}/allocations`, { allocations: [{ invoiceId: invAId, amount: "2500" }] }, auth)).status,
      422,
    );

    // DRAFT invoice -> 422
    assert.equal(
      (await reqJson("POST", `/payments/${okPayId}/allocations`, { allocations: [{ invoiceId: invDraftId, amount: "100" }] }, auth)).status,
      422,
    );

    // Currency mismatch -> 400
    assert.equal(
      (await reqJson("POST", `/payments/${okPayId}/allocations`, { allocations: [{ invoiceId: invUsdId, amount: "100" }] }, auth)).status,
      400,
    );

    // Customer mismatch -> 400
    assert.equal(
      (await reqJson("POST", `/payments/${okPayId}/allocations`, { allocations: [{ invoiceId: invOtherCustId, amount: "100" }] }, auth)).status,
      400,
    );

    // Cross-tenant invoice -> 404
    assert.equal(
      (await reqJson("POST", `/payments/${okPayId}/allocations`, { allocations: [{ invoiceId: invBId, amount: "100" }] }, auth)).status,
      404,
    );

    // Viewer cannot allocate -> 403
    assert.equal(
      (
        await reqJson(
          "POST",
          `/payments/${okPayId}/allocations`,
          { allocations: [{ invoiceId: invAId, amount: "100" }] },
          { token: fixtures.actors.viewerA.accessToken, orgId: fixtures.orgA.id },
        )
      ).status,
      403,
    );
  });

  it("prevents concurrent over-allocation of a payment and concurrent overpayment of an invoice", async () => {
    const auth = {
      token: fixtures.actors.financeManagerA.accessToken,
      orgId: fixtures.orgA.id,
    };

    // 1. Two concurrent allocations competing for the same remaining 1000 payment balance
    const inv1 = await makeInvoice(fixtures.orgA.id, custA1Id, "1000.0000");
    const inv2 = await makeInvoice(fixtures.orgA.id, custA1Id, "1000.0000");
    const singlePay = await makePayment(fixtures.orgA.id, custA1Id, "1000.0000", "SUCCEEDED");

    const [pRace1, pRace2] = await Promise.all([
      reqJson("POST", `/payments/${singlePay}/allocations`, { allocations: [{ invoiceId: inv1, amount: "1000" }] }, auth),
      reqJson("POST", `/payments/${singlePay}/allocations`, { allocations: [{ invoiceId: inv2, amount: "1000" }] }, auth),
    ]);
    assert.deepEqual([pRace1.status, pRace2.status].sort(), [201, 422]);

    // 2. Two different payments competing to pay the same 1000 invoice
    const sharedInv = await makeInvoice(fixtures.orgA.id, custA1Id, "1000.0000");
    const payA = await makePayment(fixtures.orgA.id, custA1Id, "1000.0000", "SUCCEEDED");
    const payB = await makePayment(fixtures.orgA.id, custA1Id, "1000.0000", "SUCCEEDED");

    const [iRace1, iRace2] = await Promise.all([
      reqJson("POST", `/payments/${payA}/allocations`, { allocations: [{ invoiceId: sharedInv, amount: "1000" }] }, auth),
      reqJson("POST", `/payments/${payB}/allocations`, { allocations: [{ invoiceId: sharedInv, amount: "1000" }] }, auth),
    ]);
    assert.deepEqual([iRace1.status, iRace2.status].sort(), [201, 422]);
  });
});
