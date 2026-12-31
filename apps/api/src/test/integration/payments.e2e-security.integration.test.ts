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

describe("Phase 10.8 — Payment Security, Multi-Tenant & End-to-End Integration", () => {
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
        customerCode: `CUST-108-A-${randomUUID().slice(0, 6)}`,
        customerType: "BUSINESS",
        businessName: "Orion Global Ltd",
        status: "ACTIVE",
        createdBy: fixtures.actors.adminA.userId,
      },
    });
    custAId = cA.id;

    const cB = await prisma.customer.create({
      data: {
        organizationId: fixtures.orgB.id,
        customerCode: `CUST-108-B-${randomUUID().slice(0, 6)}`,
        customerType: "BUSINESS",
        businessName: "Vega Holdings Ltd",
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
    await prisma.paymentIdempotencyKey.deleteMany({
      where: { organizationId: { in: [fixtures.orgA.id, fixtures.orgB.id] } },
    });
    if (createdPaymentIds.length > 0) {
      await prisma.paymentRefund.deleteMany({
        where: { paymentId: { in: createdPaymentIds } },
      });
      await prisma.paymentStatusHistory.deleteMany({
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
    options?: { token?: string; orgId?: string; idempotencyKey?: string },
  ) {
    const headers: Record<string, string> = {};
    if (body !== undefined) headers["content-type"] = "application/json";
    if (options?.token) headers.authorization = `Bearer ${options.token}`;
    if (options?.orgId) headers[ORGANIZATION_ID_HEADER] = options.orgId;
    if (options?.idempotencyKey) {
      headers["idempotency-key"] = options.idempotencyKey;
    }
    const res = await fetch(`${apiBase}${pathUrl}`, {
      method,
      headers,
      body: body !== undefined ? JSON.stringify(body) : undefined,
    });
    const json = (await res.json()) as Record<string, unknown>;
    return { status: res.status, json };
  }

  async function makeIssuedInvoice(
    orgId: string,
    customerId: string,
    total: string,
    currency = "INR",
    createdById = fixtures.actors.financeManagerA.userId,
  ) {
    const inv = await prisma.invoice.create({
      data: {
        organizationId: orgId,
        invoiceReference: `INV-REF-108-${randomUUID().slice(0, 8)}`,
        invoiceNumber: `INV-108-${randomUUID().slice(0, 6)}`,
        customerId,
        status: "ISSUED",
        currency,
        issueDate: new Date("2026-12-01"),
        dueDate: new Date("2026-12-31"),
        subtotal: new Decimal(total),
        taxableAmount: new Decimal(total),
        totalAmount: new Decimal(total),
        amountPaid: new Decimal("0.0000"),
        balanceDue: new Decimal(total),
        customerSnapshot: { name: "Snapshot Customer" },
        billingAddressSnapshot: { line1: "100 Main St" },
        createdById,
      },
    });
    createdInvoiceIds.push(inv.id);
    return inv;
  }

  it("Scenario A/B/C: full, partial, and multiple payments reconcile invoice balances and summary", async () => {
    const inv = await makeIssuedInvoice(fixtures.orgA.id, custAId, "10000.0000");

    // Payment 1 (4000) recorded with idempotency key and confirmed -> partial
    const idempKey = `e2e-pay-${randomUUID()}`;
    const create1 = await reqJson(
      "POST",
      "/payments",
      {
        customerId: custAId,
        amount: "4000.0000",
        currency: "INR",
        paymentMethod: "BANK_TRANSFER",
        paymentSource: "MANUAL",
        paymentDate: "2026-12-20",
      },
      {
        token: fixtures.actors.financeManagerA.accessToken,
        orgId: fixtures.orgA.id,
        idempotencyKey: idempKey,
      },
    );
    assert.equal(create1.status, 201);
    const p1Id = String((create1.json.data as Record<string, unknown>).id);
    createdPaymentIds.push(p1Id);

    // Replay returns 200 with same ID and idempotentReplay: true
    const replay1 = await reqJson(
      "POST",
      "/payments",
      {
        customerId: custAId,
        amount: "4000.0000",
        currency: "INR",
        paymentMethod: "BANK_TRANSFER",
        paymentSource: "MANUAL",
        paymentDate: "2026-12-20",
      },
      {
        token: fixtures.actors.financeManagerA.accessToken,
        orgId: fixtures.orgA.id,
        idempotencyKey: idempKey,
      },
    );
    assert.equal(replay1.status, 200);
    assert.equal(replay1.json.idempotentReplay, true);
    assert.equal((replay1.json.data as Record<string, unknown>).id, p1Id);

    // Confirm p1
    const c1 = await reqJson(
      "POST",
      `/payments/${p1Id}/transitions`,
      { toStatus: "SUCCEEDED", reason: "UTR matched" },
      {
        token: fixtures.actors.financeManagerA.accessToken,
        orgId: fixtures.orgA.id,
      },
    );
    assert.equal(c1.status, 200);

    // Allocate p1 to inv -> PARTIALLY_PAID (4000 / 6000)
    const a1 = await reqJson(
      "POST",
      `/payments/${p1Id}/allocations`,
      { allocations: [{ invoiceId: inv.id, amount: "4000.0000" }] },
      {
        token: fixtures.actors.financeManagerA.accessToken,
        orgId: fixtures.orgA.id,
      },
    );
    assert.equal(a1.status, 201);

    const invMid = await prisma.invoice.findUniqueOrThrow({
      where: { id: inv.id },
    });
    assert.equal(invMid.status, "PARTIALLY_PAID");
    assert.equal(invMid.amountPaid.toFixed(4), "4000.0000");
    assert.equal(invMid.balanceDue.toFixed(4), "6000.0000");

    // Payment 2 (7000) confirmed, allocate 6000 -> invoice PAID, 1000 remains unallocated
    const create2 = await reqJson(
      "POST",
      "/payments",
      {
        customerId: custAId,
        amount: "7000.0000",
        currency: "INR",
        paymentMethod: "UPI",
        paymentSource: "MANUAL",
        paymentDate: "2026-12-21",
      },
      {
        token: fixtures.actors.financeManagerA.accessToken,
        orgId: fixtures.orgA.id,
      },
    );
    assert.equal(create2.status, 201);
    const p2Id = String((create2.json.data as Record<string, unknown>).id);
    createdPaymentIds.push(p2Id);

    assert.equal(
      (
        await reqJson(
          "POST",
          `/payments/${p2Id}/transitions`,
          { toStatus: "SUCCEEDED" },
          {
            token: fixtures.actors.financeManagerA.accessToken,
            orgId: fixtures.orgA.id,
          },
        )
      ).status,
      200,
    );

    const a2 = await reqJson(
      "POST",
      `/payments/${p2Id}/allocations`,
      { allocations: [{ invoiceId: inv.id, amount: "6000.0000" }] },
      {
        token: fixtures.actors.financeManagerA.accessToken,
        orgId: fixtures.orgA.id,
      },
    );
    assert.equal(a2.status, 201);

    const invPaid = await prisma.invoice.findUniqueOrThrow({
      where: { id: inv.id },
    });
    assert.equal(invPaid.status, "PAID");
    assert.equal(invPaid.amountPaid.toFixed(4), "10000.0000");
    assert.equal(invPaid.balanceDue.toFixed(4), "0.0000");

    const p2 = await prisma.payment.findUniqueOrThrow({ where: { id: p2Id } });
    assert.equal(p2.allocatedAmount.toFixed(4), "6000.0000");
    assert.equal(p2.unallocatedAmount.toFixed(4), "1000.0000");

    // Invoice payment history reflects both confirmed allocations
    const invHist = await reqJson("GET", `/invoices/${inv.id}/payments`, undefined, {
      token: fixtures.actors.financeManagerA.accessToken,
      orgId: fixtures.orgA.id,
    });
    assert.equal(invHist.status, 200);
    const paymentsList = (invHist.json.data as Record<string, unknown>)
      .payments as Array<Record<string, unknown>>;
    assert.equal(paymentsList.length, 2);

    // Summary endpoint aggregates safely by currency
    const summary = await reqJson(
      "GET",
      `/payments/summary?customerId=${custAId}&currency=INR`,
      undefined,
      {
        token: fixtures.actors.financeManagerA.accessToken,
        orgId: fixtures.orgA.id,
      },
    );
    assert.equal(summary.status, 200);
  });

  it("Scenario F & G: failed payment cannot be allocated; allocation reversal preserves record and rejects duplicates", async () => {
    const inv = await makeIssuedInvoice(fixtures.orgA.id, custAId, "5000.0000");

    // Failed payment
    const failCreate = await reqJson(
      "POST",
      "/payments",
      {
        customerId: custAId,
        amount: "2000.0000",
        currency: "INR",
        paymentMethod: "CHEQUE",
        paymentSource: "MANUAL",
        paymentDate: "2026-12-22",
      },
      {
        token: fixtures.actors.financeManagerA.accessToken,
        orgId: fixtures.orgA.id,
      },
    );
    const pFailId = String((failCreate.json.data as Record<string, unknown>).id);
    createdPaymentIds.push(pFailId);

    assert.equal(
      (
        await reqJson(
          "POST",
          `/payments/${pFailId}/transitions`,
          { toStatus: "FAILED", reason: "Dishonoured" },
          {
            token: fixtures.actors.financeManagerA.accessToken,
            orgId: fixtures.orgA.id,
          },
        )
      ).status,
      200,
    );

    const allocFailed = await reqJson(
      "POST",
      `/payments/${pFailId}/allocations`,
      { allocations: [{ invoiceId: inv.id, amount: "1000.0000" }] },
      {
        token: fixtures.actors.financeManagerA.accessToken,
        orgId: fixtures.orgA.id,
      },
    );
    assert.equal(allocFailed.status, 422);

    // Good payment allocated then reversed
    const okCreate = await reqJson(
      "POST",
      "/payments",
      {
        customerId: custAId,
        amount: "5000.0000",
        currency: "INR",
        paymentMethod: "BANK_TRANSFER",
        paymentSource: "MANUAL",
        paymentDate: "2026-12-22",
      },
      {
        token: fixtures.actors.financeManagerA.accessToken,
        orgId: fixtures.orgA.id,
      },
    );
    const pOkId = String((okCreate.json.data as Record<string, unknown>).id);
    createdPaymentIds.push(pOkId);

    await reqJson(
      "POST",
      `/payments/${pOkId}/transitions`,
      { toStatus: "SUCCEEDED" },
      {
        token: fixtures.actors.financeManagerA.accessToken,
        orgId: fixtures.orgA.id,
      },
    );

    const allocOk = await reqJson(
      "POST",
      `/payments/${pOkId}/allocations`,
      { allocations: [{ invoiceId: inv.id, amount: "5000.0000" }] },
      {
        token: fixtures.actors.financeManagerA.accessToken,
        orgId: fixtures.orgA.id,
      },
    );
    assert.equal(allocOk.status, 201);
    const allocId = String(
      (
        (allocOk.json.data as Record<string, unknown>)
          .createdAllocationIds as string[]
      )[0],
    );

    // Reverse allocation
    const rev1 = await reqJson(
      "POST",
      `/payments/${pOkId}/allocations/${allocId}/reverse`,
      { reason: "Posted to wrong invoice" },
      {
        token: fixtures.actors.financeManagerA.accessToken,
        orgId: fixtures.orgA.id,
      },
    );
    assert.equal(rev1.status, 200);

    // Original record preserved with isActive: false
    const allocRow = await prisma.paymentAllocation.findUniqueOrThrow({
      where: { id: allocId },
    });
    assert.equal(allocRow.isActive, false);
    assert.equal(allocRow.reversalReason, "Posted to wrong invoice");

    // Invoice restored to ISSUED 0 / 5000
    const invRestored = await prisma.invoice.findUniqueOrThrow({
      where: { id: inv.id },
    });
    assert.equal(invRestored.status, "ISSUED");
    assert.equal(invRestored.amountPaid.toFixed(4), "0.0000");
    assert.equal(invRestored.balanceDue.toFixed(4), "5000.0000");

    // Duplicate reversal rejected with 409
    const rev2 = await reqJson(
      "POST",
      `/payments/${pOkId}/allocations/${allocId}/reverse`,
      { reason: "Duplicate reversal" },
      {
        token: fixtures.actors.financeManagerA.accessToken,
        orgId: fixtures.orgA.id,
      },
    );
    assert.equal(rev2.status, 409);
  });

  it("enforces complete multi-tenant isolation across direct and nested payment/refund/invoice endpoints", async () => {
    const invB = await makeIssuedInvoice(
      fixtures.orgB.id,
      custBId,
      "2500.0000",
      "INR",
      fixtures.actors.ownerB.userId,
    );
    const pBRes = await reqJson(
      "POST",
      "/payments",
      {
        customerId: custBId,
        amount: "2500.0000",
        currency: "INR",
        paymentMethod: "BANK_TRANSFER",
        paymentSource: "MANUAL",
        paymentDate: "2026-12-23",
      },
      {
        token: fixtures.actors.ownerB.accessToken,
        orgId: fixtures.orgB.id,
      },
    );
    assert.equal(pBRes.status, 201);
    const pBId = String((pBRes.json.data as Record<string, unknown>).id);
    createdPaymentIds.push(pBId);

    await reqJson(
      "POST",
      `/payments/${pBId}/transitions`,
      { toStatus: "SUCCEEDED" },
      {
        token: fixtures.actors.ownerB.accessToken,
        orgId: fixtures.orgB.id,
      },
    );

    const allocBRes = await reqJson(
      "POST",
      `/payments/${pBId}/allocations`,
      { allocations: [{ invoiceId: invB.id, amount: "1000.0000" }] },
      {
        token: fixtures.actors.ownerB.accessToken,
        orgId: fixtures.orgB.id,
      },
    );
    const allocBId = String(
      (
        (allocBRes.json.data as Record<string, unknown>)
          .createdAllocationIds as string[]
      )[0],
    );

    const refundBRes = await reqJson(
      "POST",
      `/payments/${pBId}/refunds`,
      { amount: "500.0000", reason: "OrgB refund" },
      {
        token: fixtures.actors.ownerB.accessToken,
        orgId: fixtures.orgB.id,
      },
    );
    const refundBId = String(
      (refundBRes.json.data as Record<string, unknown>).id,
    );

    // Org A owner must get 404 on every single Org B payment/refund/allocation/invoice endpoint
    const orgAAuth = {
      token: fixtures.actors.ownerA.accessToken,
      orgId: fixtures.orgA.id,
    };

    const checks = await Promise.all([
      reqJson("GET", `/payments/${pBId}`, undefined, orgAAuth),
      reqJson("PATCH", `/payments/${pBId}`, { notes: "hack" }, orgAAuth),
      reqJson(
        "POST",
        `/payments/${pBId}/allocations`,
        { allocations: [{ invoiceId: invB.id, amount: "100.0000" }] },
        orgAAuth,
      ),
      reqJson("GET", `/payments/${pBId}/allocations`, undefined, orgAAuth),
      reqJson(
        "POST",
        `/payments/${pBId}/allocations/${allocBId}/reverse`,
        { reason: "Cross tenant" },
        orgAAuth,
      ),
      reqJson(
        "POST",
        `/payments/${pBId}/refunds`,
        { amount: "100.0000", reason: "Cross tenant" },
        orgAAuth,
      ),
      reqJson("GET", `/payments/${pBId}/refunds`, undefined, orgAAuth),
      reqJson("GET", `/refunds/${refundBId}`, undefined, orgAAuth),
      reqJson(
        "POST",
        `/refunds/${refundBId}/transitions`,
        { toStatus: "SUCCEEDED" },
        orgAAuth,
      ),
      reqJson(
        "POST",
        `/payments/${pBId}/transitions`,
        { toStatus: "FAILED", reason: "Cross tenant" },
        orgAAuth,
      ),
      reqJson("GET", `/invoices/${invB.id}/payments`, undefined, orgAAuth),
    ]);

    for (const c of checks) {
      assert.equal(c.status, 404, `Expected 404, got ${c.status}: ${JSON.stringify(c.json)}`);
    }
  });

  it("rejects invalid amounts, mass assignment, unbounded pagination, and unallowlisted sortBy", async () => {
    const auth = {
      token: fixtures.actors.financeManagerA.accessToken,
      orgId: fixtures.orgA.id,
    };

    const zeroAmt = await reqJson(
      "POST",
      "/payments",
      {
        customerId: custAId,
        amount: "0",
        currency: "INR",
        paymentDate: "2026-12-23",
      },
      auth,
    );
    assert.equal(zeroAmt.status, 400);

    const negAmt = await reqJson(
      "POST",
      "/payments",
      {
        customerId: custAId,
        amount: "-50.00",
        currency: "INR",
        paymentDate: "2026-12-23",
      },
      auth,
    );
    assert.equal(negAmt.status, 400);

    const badCurrency = await reqJson(
      "POST",
      "/payments",
      {
        customerId: custAId,
        amount: "100.00",
        currency: "INVALID",
        paymentDate: "2026-12-23",
      },
      auth,
    );
    assert.equal(badCurrency.status, 400);

    const massAssign = await reqJson(
      "POST",
      "/payments",
      {
        customerId: custAId,
        amount: "100.00",
        currency: "INR",
        paymentDate: "2026-12-23",
        organizationId: fixtures.orgB.id,
        status: "SUCCEEDED",
      },
      auth,
    );
    assert.equal(massAssign.status, 400);

    const unboundedPage = await reqJson(
      "GET",
      "/payments?limit=500",
      undefined,
      auth,
    );
    assert.equal(unboundedPage.status, 400);

    const badSort = await reqJson(
      "GET",
      "/payments?sortBy=deletedAt",
      undefined,
      auth,
    );
    assert.equal(badSort.status, 400);
  });
});
