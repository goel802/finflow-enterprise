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

describe("Phase 10.4 — Payment Details & Safe Metadata Update APIs", () => {
  let fixtures: MultiTenantFixture;
  let apiBase: string;
  let closeServer: () => Promise<void>;

  let custAId: string;
  let custBId: string;
  let invAId: string;
  let pendingPayId: string;
  let succeededPayId: string;
  let failedPayId: string;
  let payBId: string;

  const createdPaymentIds: string[] = [];

  before(async () => {
    fixtures = await createMultiTenantFixtures();
    const server = await startTestServer(app);
    apiBase = server.apiBase;
    closeServer = server.close;

    const cA = await prisma.customer.create({
      data: {
        organizationId: fixtures.orgA.id,
        customerCode: `CUST-104-A-${randomUUID().slice(0, 6)}`,
        customerType: "BUSINESS",
        businessName: "Nova Logistics Pvt Ltd",
        status: "ACTIVE",
        createdBy: fixtures.actors.adminA.userId,
      },
    });
    custAId = cA.id;

    const cB = await prisma.customer.create({
      data: {
        organizationId: fixtures.orgB.id,
        customerCode: `CUST-104-B-${randomUUID().slice(0, 6)}`,
        customerType: "BUSINESS",
        businessName: "OrgB Customer",
        status: "ACTIVE",
        createdBy: fixtures.actors.adminB.userId,
      },
    });
    custBId = cB.id;

    const inv = await prisma.invoice.create({
      data: {
        organizationId: fixtures.orgA.id,
        customerId: custAId,
        invoiceReference: `INV-REF-104-${randomUUID().slice(0, 6)}`,
        invoiceNumber: `INV-104-${randomUUID().slice(0, 6)}`,
        status: "ISSUED",
        currency: "INR",
        subtotal: new Decimal("5000.0000"),
        taxableAmount: new Decimal("5000.0000"),
        totalAmount: new Decimal("5000.0000"),
        amountPaid: new Decimal("0.0000"),
        balanceDue: new Decimal("5000.0000"),
      },
    });
    invAId = inv.id;

    const pPending = await prisma.payment.create({
      data: {
        organizationId: fixtures.orgA.id,
        customerId: custAId,
        paymentReference: `PAY-REF-104-P-${randomUUID().slice(0, 6)}`,
        status: "PENDING",
        currency: "INR",
        amount: new Decimal("5000.0000"),
        allocatedAmount: new Decimal("5000.0000"),
        unallocatedAmount: new Decimal("0.0000"),
        paymentMethod: "BANK_TRANSFER",
        paymentSource: "MANUAL",
        paymentDate: new Date("2026-12-20T00:00:00.000Z"),
        notes: "Initial pending note",
      },
    });
    pendingPayId = pPending.id;
    createdPaymentIds.push(pendingPayId);

    await prisma.paymentAllocation.create({
      data: {
        organizationId: fixtures.orgA.id,
        paymentId: pendingPayId,
        invoiceId: invAId,
        allocatedAmount: new Decimal("5000.0000"),
        currency: "INR",
        isActive: true,
      },
    });

    const pSucceeded = await prisma.payment.create({
      data: {
        organizationId: fixtures.orgA.id,
        customerId: custAId,
        paymentReference: `PAY-REF-104-S-${randomUUID().slice(0, 6)}`,
        paymentNumber: `RCPT-104-${randomUUID().slice(0, 6)}`,
        status: "SUCCEEDED",
        currency: "INR",
        amount: new Decimal("2000.0000"),
        paymentMethod: "UPI",
        paymentSource: "MANUAL",
        paymentDate: new Date("2026-12-21T00:00:00.000Z"),
        receivedAt: new Date("2026-12-21T01:00:00.000Z"),
        transactionReference: "UTR-LOCKED-104",
      },
    });
    succeededPayId = pSucceeded.id;
    createdPaymentIds.push(succeededPayId);

    const pFailed = await prisma.payment.create({
      data: {
        organizationId: fixtures.orgA.id,
        customerId: custAId,
        paymentReference: `PAY-REF-104-F-${randomUUID().slice(0, 6)}`,
        status: "FAILED",
        currency: "INR",
        amount: new Decimal("1000.0000"),
        paymentMethod: "CARD",
        paymentSource: "MANUAL",
        paymentDate: new Date("2026-12-22T00:00:00.000Z"),
      },
    });
    failedPayId = pFailed.id;
    createdPaymentIds.push(failedPayId);

    const pB = await prisma.payment.create({
      data: {
        organizationId: fixtures.orgB.id,
        customerId: custBId,
        paymentReference: `PAY-REF-104-B-${randomUUID().slice(0, 6)}`,
        status: "PENDING",
        currency: "INR",
        amount: new Decimal("1000.0000"),
        paymentDate: new Date("2026-12-22T00:00:00.000Z"),
      },
    });
    payBId = pB.id;
    createdPaymentIds.push(payBId);
  });

  after(async () => {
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
    await prisma.invoice.deleteMany({ where: { id: invAId } });
    await prisma.customer.deleteMany({ where: { id: { in: [custAId, custBId] } } });

    await closeServer();
    await fixtures.cleanup();
  });

  async function patchPayment(
    paymentId: string,
    body: unknown,
    options?: { token?: string; orgId?: string },
  ) {
    const headers: Record<string, string> = {
      "content-type": "application/json",
    };
    if (options?.token) headers.authorization = `Bearer ${options.token}`;
    if (options?.orgId) headers[ORGANIZATION_ID_HEADER] = options.orgId;
    const res = await fetch(`${apiBase}/payments/${paymentId}`, {
      method: "PATCH",
      headers,
      body: JSON.stringify(body),
    });
    const json = (await res.json()) as Record<string, unknown>;
    return { status: res.status, json };
  }

  it("updates permitted metadata on PENDING payment, writes audit activity, and enforces optimistic locking", async () => {
    const auth = {
      token: fixtures.actors.financeExecutiveA.accessToken,
      orgId: fixtures.orgA.id,
    };

    const updated = await patchPayment(
      pendingPayId,
      {
        version: 1,
        paymentDate: "2026-12-25",
        paymentMethod: "NEFT".replace("NEFT", "UPI"),
        transactionReference: "UTR-UPDATED-001",
        notes: "Updated pending note",
        reason: "Corrected bank ref",
      },
      auth,
    );
    assert.equal(updated.status, 200);
    const data = updated.json.data as Record<string, unknown>;
    assert.equal(data.version, 2);
    assert.equal(data.paymentMethod, "UPI");
    assert.equal(data.transactionReference, "UTR-UPDATED-001");
    assert.equal(data.notes, "Updated pending note");

    // Invoice balances remain untouched
    const inv = await prisma.invoice.findUniqueOrThrow({ where: { id: invAId } });
    assert.equal(inv.amountPaid.toFixed(4), "0.0000");
    assert.equal(inv.balanceDue.toFixed(4), "5000.0000");

    // Audit activity persisted with previousValues/newValues
    const acts = await prisma.paymentActivity.findMany({
      where: { paymentId: pendingPayId, activityType: "PAYMENT_UPDATED" },
    });
    assert.equal(acts.length, 1);

    // Stale version -> 409 Conflict
    const stale = await patchPayment(
      pendingPayId,
      { version: 1, notes: "Stale write" },
      auth,
    );
    assert.equal(stale.status, 409);

    // Concurrent update race with same version -> one 200, one 409
    const [r1, r2] = await Promise.all([
      patchPayment(pendingPayId, { version: 2, notes: "Race A" }, auth),
      patchPayment(pendingPayId, { version: 2, notes: "Race B" }, auth),
    ]);
    assert.deepEqual([r1.status, r2.status].sort(), [200, 409]);
  });

  it("enforces lifecycle field locks on SUCCEEDED and FAILED payments and rejects protected fields", async () => {
    const auth = {
      token: fixtures.actors.financeManagerA.accessToken,
      orgId: fixtures.orgA.id,
    };

    // SUCCEEDED allows notes update
    const okNotes = await patchPayment(
      succeededPayId,
      { notes: "Administrative memo" },
      auth,
    );
    assert.equal(okNotes.status, 200);

    // SUCCEEDED blocks paymentMethod / transactionReference / paymentDate
    const lockedRef = await patchPayment(
      succeededPayId,
      { transactionReference: "TAMPERED" },
      auth,
    );
    assert.equal(lockedRef.status, 409);

    // FAILED blocks paymentMethod
    const lockedFailed = await patchPayment(
      failedPayId,
      { paymentMethod: "CASH" },
      auth,
    );
    assert.equal(lockedFailed.status, 409);

    // Protected fields rejected with 400
    assert.equal((await patchPayment(pendingPayId, { amount: "1.00" }, auth)).status, 400);
    assert.equal((await patchPayment(pendingPayId, { currency: "USD" }, auth)).status, 400);
    assert.equal((await patchPayment(pendingPayId, { status: "SUCCEEDED" }, auth)).status, 400);
    assert.equal((await patchPayment(pendingPayId, { organizationId: fixtures.orgB.id }, auth)).status, 400);
    assert.equal((await patchPayment(pendingPayId, {}, auth)).status, 400);
  });

  it("enforces authentication, RBAC, and tenant isolation", async () => {
    // Unauthenticated -> 401
    assert.equal(
      (await patchPayment(pendingPayId, { notes: "No auth" }, { orgId: fixtures.orgA.id })).status,
      401,
    );

    // Viewer lacks payments.create -> 403
    assert.equal(
      (
        await patchPayment(
          pendingPayId,
          { notes: "Viewer edit" },
          { token: fixtures.actors.viewerA.accessToken, orgId: fixtures.orgA.id },
        )
      ).status,
      403,
    );

    // Cross-tenant payment -> 404
    assert.equal(
      (
        await patchPayment(
          payBId,
          { notes: "Cross tenant" },
          { token: fixtures.actors.financeManagerA.accessToken, orgId: fixtures.orgA.id },
        )
      ).status,
      404,
    );

    // Cross-org header -> 403
    assert.equal(
      (
        await patchPayment(
          pendingPayId,
          { notes: "Cross org" },
          { token: fixtures.actors.financeManagerA.accessToken, orgId: fixtures.orgB.id },
        )
      ).status,
      403,
    );
  });
});
