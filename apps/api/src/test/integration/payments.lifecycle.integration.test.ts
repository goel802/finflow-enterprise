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

describe("Phase 10.7 — Payment Lifecycle & Status Management APIs", () => {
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
        customerCode: `CUST-107-A-${randomUUID().slice(0, 6)}`,
        customerType: "BUSINESS",
        businessName: "Helios Financial Corp",
        status: "ACTIVE",
        createdBy: fixtures.actors.adminA.userId,
      },
    });
    custAId = cA.id;

    const cB = await prisma.customer.create({
      data: {
        organizationId: fixtures.orgB.id,
        customerCode: `CUST-107-B-${randomUUID().slice(0, 6)}`,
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

  async function makeIssuedInvoice(total: string) {
    const inv = await prisma.invoice.create({
      data: {
        organizationId: fixtures.orgA.id,
        invoiceReference: `INV-REF-107-${randomUUID().slice(0, 8)}`,
        invoiceNumber: `INV-107-${randomUUID().slice(0, 6)}`,
        customerId: custAId,
        status: "ISSUED",
        currency: "INR",
        issueDate: new Date("2026-12-01"),
        dueDate: new Date("2026-12-31"),
        subtotal: new Decimal(total),
        taxableAmount: new Decimal(total),
        totalAmount: new Decimal(total),
        amountPaid: new Decimal("0.0000"),
        balanceDue: new Decimal(total),
        customerSnapshot: { name: "Helios Financial Corp" },
        billingAddressSnapshot: { line1: "100 Main St" },
        createdById: fixtures.actors.financeManagerA.userId,
      },
    });
    createdInvoiceIds.push(inv.id);
    return inv;
  }

  async function recordPendingPayment(
    amount: string,
    allocations: Array<{ invoiceId: string; amount: string }> = [],
  ) {
    const res = await reqJson(
      "POST",
      "/payments",
      {
        customerId: custAId,
        amount,
        currency: "INR",
        paymentMethod: "BANK_TRANSFER",
        paymentSource: "MANUAL",
        paymentDate: "2026-12-31",
        allocations,
      },
      {
        token: fixtures.actors.financeManagerA.accessToken,
        orgId: fixtures.orgA.id,
      },
    );
    assert.equal(res.status, 201, JSON.stringify(res.json));
    const data = res.json.data as Record<string, unknown>;
    createdPaymentIds.push(String(data.id));
    return data;
  }

  it("transitions PENDING -> PROCESSING -> SUCCEEDED, assigns receipt number, and reconciles attached invoice allocation exactly once", async () => {
    const inv = await makeIssuedInvoice("10000.0000");
    const pay = await recordPendingPayment("6000.0000", [
      { invoiceId: inv.id, amount: "6000.0000" },
    ]);
    const payId = String(pay.id);

    // Before confirmation, invoice must remain untouched
    const invBefore = await prisma.invoice.findUniqueOrThrow({
      where: { id: inv.id },
    });
    assert.equal(invBefore.amountPaid.toFixed(4), "0.0000");
    assert.equal(invBefore.balanceDue.toFixed(4), "10000.0000");
    assert.equal(invBefore.status, "ISSUED");

    // PENDING -> PROCESSING
    const p1 = await reqJson(
      "POST",
      `/payments/${payId}/transitions`,
      {
        toStatus: "PROCESSING",
        reason: "Sent to bank clearing",
        reference: "CLR-107-001",
      },
      {
        token: fixtures.actors.financeManagerA.accessToken,
        orgId: fixtures.orgA.id,
      },
    );
    assert.equal(p1.status, 200, JSON.stringify(p1.json));
    assert.equal((p1.json.data as Record<string, unknown>).status, "PROCESSING");
    assert.equal(
      (p1.json.data as Record<string, unknown>).paymentNumber,
      null,
    );

    // PROCESSING -> SUCCEEDED
    const p2 = await reqJson(
      "POST",
      `/payments/${payId}/transitions`,
      {
        toStatus: "SUCCEEDED",
        reason: "Bank statement matched",
        reference: "UTR-107-001",
      },
      {
        token: fixtures.actors.financeManagerA.accessToken,
        orgId: fixtures.orgA.id,
      },
    );
    assert.equal(p2.status, 200, JSON.stringify(p2.json));
    const confirmed = p2.json.data as Record<string, unknown>;
    assert.equal(confirmed.status, "SUCCEEDED");
    assert.match(String(confirmed.paymentNumber), /^RCPT-\d{6}$/);
    assert.ok(confirmed.receivedAt);
    assert.equal(confirmed.allocatedAmount, "6000.0000");
    assert.equal(confirmed.unallocatedAmount, "0.0000");

    // Invoice must now reflect PARTIALLY_PAID 6000 / 4000
    const invAfter = await prisma.invoice.findUniqueOrThrow({
      where: { id: inv.id },
    });
    assert.equal(invAfter.amountPaid.toFixed(4), "6000.0000");
    assert.equal(invAfter.balanceDue.toFixed(4), "4000.0000");
    assert.equal(invAfter.status, "PARTIALLY_PAID");

    // Duplicate confirmation rejected with 409
    const dup = await reqJson(
      "POST",
      `/payments/${payId}/transitions`,
      { toStatus: "SUCCEEDED", reason: "Duplicate attempt" },
      {
        token: fixtures.actors.financeManagerA.accessToken,
        orgId: fixtures.orgA.id,
      },
    );
    assert.equal(dup.status, 409);

    // Status history records all transitions
    const history = await prisma.paymentStatusHistory.findMany({
      where: { paymentId: payId },
      orderBy: { createdAt: "asc" },
    });
    assert.ok(history.length >= 2);
    assert.ok(
      history.some(
        (h) => h.previousStatus === "PENDING" && h.newStatus === "PROCESSING",
      ),
    );
    assert.ok(
      history.some(
        (h) => h.previousStatus === "PROCESSING" && h.newStatus === "SUCCEEDED",
      ),
    );
  });

  it("enforces FAILED / CANCELLED reason requirement, blocks cancellation with active allocations, and blocks invalid transitions", async () => {
    const inv = await makeIssuedInvoice("5000.0000");
    const payWithAlloc = await recordPendingPayment("2000.0000", [
      { invoiceId: inv.id, amount: "2000.0000" },
    ]);
    const payUnalloc = await recordPendingPayment("1000.0000");

    // Missing reason for FAILED -> 400
    const noReasonFail = await reqJson(
      "POST",
      `/payments/${payUnalloc.id}/transitions`,
      { toStatus: "FAILED" },
      {
        token: fixtures.actors.financeManagerA.accessToken,
        orgId: fixtures.orgA.id,
      },
    );
    assert.equal(noReasonFail.status, 400);

    // Cancellation with active allocations -> 409
    const cancelWithAlloc = await reqJson(
      "POST",
      `/payments/${payWithAlloc.id}/transitions`,
      { toStatus: "CANCELLED", reason: "Customer withdrew" },
      {
        token: fixtures.actors.financeManagerA.accessToken,
        orgId: fixtures.orgA.id,
      },
    );
    assert.equal(cancelWithAlloc.status, 409);
    assert.match(
      String(cancelWithAlloc.json.message),
      /active invoice allocations/i,
    );

    // Unallocated PENDING -> FAILED succeeds
    const failRes = await reqJson(
      "POST",
      `/payments/${payUnalloc.id}/transitions`,
      { toStatus: "FAILED", reason: "Cheque bounced" },
      {
        token: fixtures.actors.financeManagerA.accessToken,
        orgId: fixtures.orgA.id,
      },
    );
    assert.equal(failRes.status, 200);
    assert.equal((failRes.json.data as Record<string, unknown>).status, "FAILED");
    assert.equal(
      (failRes.json.data as Record<string, unknown>).failureReason,
      "Cheque bounced",
    );

    // FAILED -> SUCCEEDED rejected with 409
    const invalidRetry = await reqJson(
      "POST",
      `/payments/${payUnalloc.id}/transitions`,
      { toStatus: "SUCCEEDED", reason: "Illegal retry" },
      {
        token: fixtures.actors.financeManagerA.accessToken,
        orgId: fixtures.orgA.id,
      },
    );
    assert.equal(invalidRetry.status, 409);
  });

  it("handles refund lifecycle: partial -> PARTIALLY_REFUNDED, full -> REFUNDED, and failed refund releases reserved balance", async () => {
    const pay = await recordPendingPayment("10000.0000");
    const payId = String(pay.id);

    // Confirm payment directly PENDING -> SUCCEEDED
    const confirm = await reqJson(
      "POST",
      `/payments/${payId}/transitions`,
      { toStatus: "SUCCEEDED", reason: "Confirmed" },
      {
        token: fixtures.actors.financeManagerA.accessToken,
        orgId: fixtures.orgA.id,
      },
    );
    assert.equal(confirm.status, 200);

    // Request refund 1 (4000) -> pending
    const r1 = await reqJson(
      "POST",
      `/payments/${payId}/refunds`,
      { amount: "4000.0000", reason: "Partial return" },
      {
        token: fixtures.actors.financeManagerA.accessToken,
        orgId: fixtures.orgA.id,
      },
    );
    assert.equal(r1.status, 201);
    const r1Id = String((r1.json.data as Record<string, unknown>).id);

    // Request refund 2 (6000) -> pending
    const r2 = await reqJson(
      "POST",
      `/payments/${payId}/refunds`,
      { amount: "6000.0000", reason: "Balance return" },
      {
        token: fixtures.actors.financeManagerA.accessToken,
        orgId: fixtures.orgA.id,
      },
    );
    assert.equal(r2.status, 201);
    const r2Id = String((r2.json.data as Record<string, unknown>).id);

    // Fail refund 2 -> releases 6000 refundable balance
    const r2Fail = await reqJson(
      "POST",
      `/refunds/${r2Id}/transitions`,
      { toStatus: "FAILED", reason: "Beneficiary bank rejected" },
      {
        token: fixtures.actors.financeManagerA.accessToken,
        orgId: fixtures.orgA.id,
      },
    );
    assert.equal(r2Fail.status, 200);
    assert.equal((r2Fail.json.data as Record<string, unknown>).status, "FAILED");

    // Payment must still be SUCCEEDED with refundedAmount 0
    const payAfterFail = await prisma.payment.findUniqueOrThrow({
      where: { id: payId },
    });
    assert.equal(payAfterFail.status, "SUCCEEDED");
    assert.equal(payAfterFail.refundedAmount.toFixed(4), "0.0000");

    // Confirm refund 1 (4000) -> payment becomes PARTIALLY_REFUNDED
    const r1Ok = await reqJson(
      "POST",
      `/refunds/${r1Id}/transitions`,
      { toStatus: "SUCCEEDED", providerReference: "RFND-TXN-1" },
      {
        token: fixtures.actors.financeManagerA.accessToken,
        orgId: fixtures.orgA.id,
      },
    );
    assert.equal(r1Ok.status, 200);
    const payPartial = await prisma.payment.findUniqueOrThrow({
      where: { id: payId },
    });
    assert.equal(payPartial.status, "PARTIALLY_REFUNDED");
    assert.equal(payPartial.refundedAmount.toFixed(4), "4000.0000");
    assert.equal(payPartial.unallocatedAmount.toFixed(4), "6000.0000");

    // Request refund 3 (6000 — now available because r2 failed!) and confirm -> REFUNDED
    const r3 = await reqJson(
      "POST",
      `/payments/${payId}/refunds`,
      { amount: "6000.0000", reason: "Final refund" },
      {
        token: fixtures.actors.financeManagerA.accessToken,
        orgId: fixtures.orgA.id,
      },
    );
    assert.equal(r3.status, 201);
    const r3Id = String((r3.json.data as Record<string, unknown>).id);

    const r3Ok = await reqJson(
      "POST",
      `/refunds/${r3Id}/transitions`,
      { toStatus: "SUCCEEDED", providerReference: "RFND-TXN-3" },
      {
        token: fixtures.actors.financeManagerA.accessToken,
        orgId: fixtures.orgA.id,
      },
    );
    assert.equal(r3Ok.status, 200);
    const payFull = await prisma.payment.findUniqueOrThrow({
      where: { id: payId },
    });
    assert.equal(payFull.status, "REFUNDED");
    assert.equal(payFull.refundedAmount.toFixed(4), "10000.0000");
    assert.equal(payFull.unallocatedAmount.toFixed(4), "0.0000");

    // Duplicate refund confirmation rejected with 409
    const dupRefund = await reqJson(
      "POST",
      `/refunds/${r3Id}/transitions`,
      { toStatus: "SUCCEEDED" },
      {
        token: fixtures.actors.financeManagerA.accessToken,
        orgId: fixtures.orgA.id,
      },
    );
    assert.equal(dupRefund.status, 409);
  });

  it("handles concurrent confirmation races and enforces RBAC and tenant isolation", async () => {
    const inv = await makeIssuedInvoice("3000.0000");
    const pay = await recordPendingPayment("3000.0000", [
      { invoiceId: inv.id, amount: "3000.0000" },
    ]);
    const payId = String(pay.id);

    // Unauthenticated -> 401
    const unauth = await reqJson("POST", `/payments/${payId}/transitions`, {
      toStatus: "SUCCEEDED",
    });
    assert.equal(unauth.status, 401);

    // Cross-tenant orgB -> 404
    const crossTenant = await reqJson(
      "POST",
      `/payments/${payId}/transitions`,
      { toStatus: "SUCCEEDED" },
      {
        token: fixtures.actors.ownerB.accessToken,
        orgId: fixtures.orgB.id,
      },
    );
    assert.equal(crossTenant.status, 404);

    // Role without payments.refund (financeExecutive / admin) -> 403
    const forbidden = await reqJson(
      "POST",
      `/payments/${payId}/transitions`,
      { toStatus: "SUCCEEDED" },
      {
        token: fixtures.actors.adminA.accessToken,
        orgId: fixtures.orgA.id,
      },
    );
    assert.equal(forbidden.status, 403);

    // Concurrent double confirmation: exactly one 200, one 409
    const [res1, res2] = await Promise.all([
      reqJson(
        "POST",
        `/payments/${payId}/transitions`,
        { toStatus: "SUCCEEDED", reason: "Race 1" },
        {
          token: fixtures.actors.financeManagerA.accessToken,
          orgId: fixtures.orgA.id,
        },
      ),
      reqJson(
        "POST",
        `/payments/${payId}/transitions`,
        { toStatus: "SUCCEEDED", reason: "Race 2" },
        {
          token: fixtures.actors.financeManagerA.accessToken,
          orgId: fixtures.orgA.id,
        },
      ),
    ]);
    const statuses = [res1.status, res2.status].sort((a, b) => a - b);
    assert.deepEqual(statuses, [200, 409]);

    // Invoice must be reconciled EXACTLY ONCE to PAID 3000 / 0
    const invFinal = await prisma.invoice.findUniqueOrThrow({
      where: { id: inv.id },
    });
    assert.equal(invFinal.amountPaid.toFixed(4), "3000.0000");
    assert.equal(invFinal.balanceDue.toFixed(4), "0.0000");
    assert.equal(invFinal.status, "PAID");
  });
});
