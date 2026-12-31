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

describe("Phase 10.6 — Refund & Allocation Reversal Management APIs", () => {
  let fixtures: MultiTenantFixture;
  let apiBase: string;
  let closeServer: () => Promise<void>;

  let custAId: string;
  let custBId: string;
  const createdPaymentIds: string[] = [];
  const createdInvoiceIds: string[] = [];

  before(async () => {
    fixtures = await createMultiTenantFixtures();
    const server = await startTestServer(app);
    apiBase = server.apiBase;
    closeServer = server.close;

    const cA = await prisma.customer.create({
      data: {
        organizationId: fixtures.orgA.id,
        customerCode: `CUST-106-A-${randomUUID().slice(0, 6)}`,
        customerType: "BUSINESS",
        businessName: "Aurora Solutions Pvt Ltd",
        status: "ACTIVE",
        createdBy: fixtures.actors.adminA.userId,
      },
    });
    custAId = cA.id;

    const cB = await prisma.customer.create({
      data: {
        organizationId: fixtures.orgB.id,
        customerCode: `CUST-106-B-${randomUUID().slice(0, 6)}`,
        customerType: "BUSINESS",
        businessName: "OrgB Customer",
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
      await prisma.paymentRefund.deleteMany({
        where: { paymentId: { in: createdPaymentIds } },
      });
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
    await prisma.paymentNumberSequence.deleteMany({
      where: { organizationId: { in: [fixtures.orgA.id, fixtures.orgB.id] } },
    });
    if (createdInvoiceIds.length > 0) {
      await prisma.invoice.deleteMany({
        where: { id: { in: createdInvoiceIds } },
      });
    }
    await prisma.customer.deleteMany({
      where: { id: { in: [custAId, custBId] } },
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

  async function makePayment(
    orgId: string,
    customerId: string,
    amount: string,
    status: "PENDING" | "SUCCEEDED" | "FAILED" | "CANCELLED" = "SUCCEEDED",
    currency = "INR",
  ) {
    const p = await prisma.payment.create({
      data: {
        organizationId: orgId,
        customerId,
        paymentReference: `PAY-REF-106-${randomUUID().slice(0, 8)}`,
        paymentNumber:
          status === "SUCCEEDED" ? `RCPT-106-${randomUUID().slice(0, 8)}` : null,
        status,
        currency,
        amount: new Decimal(amount),
        unallocatedAmount:
          status === "SUCCEEDED" ? new Decimal(amount) : new Decimal("0.0000"),
        paymentDate: new Date("2026-12-30T00:00:00.000Z"),
        receivedAt: status === "SUCCEEDED" ? new Date() : null,
      },
    });
    createdPaymentIds.push(p.id);
    return p.id;
  }

  it("creates multiple partial refunds reserving refundable balance without mutating confirmed totals, and handles concurrency", async () => {
    const payId = await makePayment(fixtures.orgA.id, custAId, "10000.0000", "SUCCEEDED");
    const mgrAuth = {
      token: fixtures.actors.financeManagerA.accessToken,
      orgId: fixtures.orgA.id,
    };

    // 1. First partial refund: 6000
    const r1 = await reqJson(
      "POST",
      `/payments/${payId}/refunds`,
      { amount: "6000.00", currency: "INR", reason: "Customer cancelled portion" },
      mgrAuth,
    );
    assert.equal(r1.status, 201);
    const ref1 = r1.json.data as Record<string, unknown>;
    assert.equal(ref1.status, "PENDING");
    assert.match(ref1.refundReference as string, /^REF-\d{6}$/);

    // Payment confirmed refundedAmount stays 0 while refund is PENDING
    const dbPay = await prisma.payment.findUniqueOrThrow({ where: { id: payId } });
    assert.equal(dbPay.refundedAmount.toFixed(4), "0.0000");

    // 2. Concurrent requests each asking for 4000 (only 4000 remains!) -> [201, 422]
    const [raceA, raceB] = await Promise.all([
      reqJson(
        "POST",
        `/payments/${payId}/refunds`,
        { amount: "4000.00", reason: "Remaining A" },
        mgrAuth,
      ),
      reqJson(
        "POST",
        `/payments/${payId}/refunds`,
        { amount: "4000.00", reason: "Remaining B" },
        mgrAuth,
      ),
    ]);
    assert.deepEqual([raceA.status, raceB.status].sort(), [201, 422]);

    // 3. List refunds & get refund details (viewerA allowed)
    const viewerAuth = {
      token: fixtures.actors.viewerA.accessToken,
      orgId: fixtures.orgA.id,
    };
    const listRes = await reqJson("GET", `/payments/${payId}/refunds?status=PENDING`, undefined, viewerAuth);
    assert.equal(listRes.status, 200);
    assert.equal((listRes.json.data as Array<unknown>).length, 2);

    const detailsRes = await reqJson("GET", `/refunds/${ref1.id as string}`, undefined, viewerAuth);
    assert.equal(detailsRes.status, 200);
    assert.equal((detailsRes.json.data as Record<string, unknown>).refundReference, ref1.refundReference);

    // Cross-tenant refund details -> 404
    const crossTenantRef = await reqJson("GET", `/refunds/${ref1.id as string}`, undefined, {
      token: fixtures.actors.adminB.accessToken,
      orgId: fixtures.orgB.id,
    });
    assert.equal(crossTenantRef.status, 404);
  });

  it("rejects refunds on ineligible payments, wrong currency, invalid amount, and unauthorized users", async () => {
    const pendingPay = await makePayment(fixtures.orgA.id, custAId, "1000.0000", "PENDING");
    const failedPay = await makePayment(fixtures.orgA.id, custAId, "1000.0000", "FAILED");
    const okPay = await makePayment(fixtures.orgA.id, custAId, "1000.0000", "SUCCEEDED");
    const mgrAuth = {
      token: fixtures.actors.financeManagerA.accessToken,
      orgId: fixtures.orgA.id,
    };

    assert.equal(
      (await reqJson("POST", `/payments/${pendingPay}/refunds`, { amount: "100", reason: "Bad" }, mgrAuth)).status,
      422,
    );
    assert.equal(
      (await reqJson("POST", `/payments/${failedPay}/refunds`, { amount: "100", reason: "Bad" }, mgrAuth)).status,
      422,
    );
    assert.equal(
      (await reqJson("POST", `/payments/${okPay}/refunds`, { amount: "100", currency: "USD", reason: "FX mismatch" }, mgrAuth)).status,
      400,
    );
    assert.equal(
      (await reqJson("POST", `/payments/${okPay}/refunds`, { amount: "0", reason: "Zero" }, mgrAuth)).status,
      400,
    );

    // Finance Executive lacks payments.refund -> 403
    assert.equal(
      (
        await reqJson(
          "POST",
          `/payments/${okPay}/refunds`,
          { amount: "100", reason: "No perm" },
          { token: fixtures.actors.financeExecutiveA.accessToken, orgId: fixtures.orgA.id },
        )
      ).status,
      403,
    );
  });

  it("reverses an active allocation on a PAID invoice, restoring invoice balance and preserving audit history", async () => {
    const inv = await prisma.invoice.create({
      data: {
        organizationId: fixtures.orgA.id,
        customerId: custAId,
        invoiceReference: `INV-REF-106-${randomUUID().slice(0, 8)}`,
        invoiceNumber: `INV-106-${randomUUID().slice(0, 8)}`,
        status: "ISSUED",
        currency: "INR",
        subtotal: new Decimal("5000.0000"),
        taxableAmount: new Decimal("5000.0000"),
        totalAmount: new Decimal("5000.0000"),
        amountPaid: new Decimal("0.0000"),
        balanceDue: new Decimal("5000.0000"),
      },
    });
    createdInvoiceIds.push(inv.id);

    const payId = await makePayment(fixtures.orgA.id, custAId, "5000.0000", "SUCCEEDED");
    const mgrAuth = {
      token: fixtures.actors.financeManagerA.accessToken,
      orgId: fixtures.orgA.id,
    };

    // Allocate 5000 -> Invoice becomes PAID
    const allocRes = await reqJson(
      "POST",
      `/payments/${payId}/allocations`,
      { allocations: [{ invoiceId: inv.id, amount: "5000.00" }] },
      mgrAuth,
    );
    assert.equal(allocRes.status, 201);
    const allocId = ((allocRes.json.data as Record<string, unknown>).createdAllocationIds as string[])[0]!;

    const paidInv = await prisma.invoice.findUniqueOrThrow({ where: { id: inv.id } });
    assert.equal(paidInv.status, "PAID");
    assert.equal(paidInv.balanceDue.toFixed(4), "0.0000");

    // Reverse the allocation -> Invoice returns to ISSUED, balance 5000, Payment unallocated 5000
    const revRes = await reqJson(
      "POST",
      `/payments/${payId}/allocations/${allocId}/reverse`,
      { reason: "Applied to wrong invoice" },
      mgrAuth,
    );
    assert.equal(revRes.status, 200);
    const revData = revRes.json.data as Record<string, unknown>;
    assert.equal(revData.isActive, false);
    assert.equal(revData.paymentUnallocatedAmount, "5000.0000");

    const restoredInv = await prisma.invoice.findUniqueOrThrow({ where: { id: inv.id } });
    assert.equal(restoredInv.status, "ISSUED");
    assert.equal(restoredInv.amountPaid.toFixed(4), "0.0000");
    assert.equal(restoredInv.balanceDue.toFixed(4), "5000.0000");

    // Allocation row preserved in DB (not deleted!)
    const dbAlloc = await prisma.paymentAllocation.findUniqueOrThrow({ where: { id: allocId } });
    assert.equal(dbAlloc.isActive, false);
    assert.equal(dbAlloc.reversalReason, "Applied to wrong invoice");

    // Duplicate reversal rejected -> 409
    const dupRev = await reqJson(
      "POST",
      `/payments/${payId}/allocations/${allocId}/reverse`,
      { reason: "Again" },
      mgrAuth,
    );
    assert.equal(dupRev.status, 409);
  });
});
