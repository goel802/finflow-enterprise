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

describe("Phase 10.2 — Payment Creation & Recording API (POST /api/v1/payments)", () => {
  let fixtures: MultiTenantFixture;
  let apiBase: string;
  let closeServer: () => Promise<void>;

  let customerA1Id: string;
  let customerA2Id: string;
  let customerBId: string;
  let invA1InrId: string;
  let invA2InrId: string;
  let invAUsdId: string;
  let invADraftId: string;
  let invBId: string;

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
        customerCode: `CUST-102-A1-${randomUUID().slice(0, 6)}`,
        customerType: "BUSINESS",
        businessName: "Helios Motors Pvt Ltd",
        status: "ACTIVE",
        createdBy: fixtures.actors.adminA.userId,
      },
    });
    customerA1Id = cA1.id;

    const cA2 = await prisma.customer.create({
      data: {
        organizationId: fixtures.orgA.id,
        customerCode: `CUST-102-A2-${randomUUID().slice(0, 6)}`,
        customerType: "INDIVIDUAL",
        firstName: "Neha",
        lastName: "Verma",
        status: "ACTIVE",
        createdBy: fixtures.actors.adminA.userId,
      },
    });
    customerA2Id = cA2.id;

    const cB = await prisma.customer.create({
      data: {
        organizationId: fixtures.orgB.id,
        customerCode: `CUST-102-B1-${randomUUID().slice(0, 6)}`,
        customerType: "BUSINESS",
        businessName: "OrgB Payer Corp",
        status: "ACTIVE",
        createdBy: fixtures.actors.adminB.userId,
      },
    });
    customerBId = cB.id;

    const makeInvoice = async (data: {
      orgId: string;
      customerId: string;
      currency?: string;
      status: "DRAFT" | "ISSUED";
      total: string;
    }) => {
      const inv = await prisma.invoice.create({
        data: {
          organizationId: data.orgId,
          customerId: data.customerId,
          invoiceReference: `INV-REF-102-${randomUUID().slice(0, 8)}`,
          invoiceNumber:
            data.status === "ISSUED"
              ? `INV-102-${randomUUID().slice(0, 8)}`
              : null,
          status: data.status,
          currency: data.currency ?? "INR",
          subtotal: new Decimal(data.total),
          taxableAmount: new Decimal(data.total),
          totalAmount: new Decimal(data.total),
          amountPaid: new Decimal("0.0000"),
          balanceDue: new Decimal(data.total),
        },
      });
      createdInvoiceIds.push(inv.id);
      return inv.id;
    };

    invA1InrId = await makeInvoice({
      orgId: fixtures.orgA.id,
      customerId: customerA1Id,
      status: "ISSUED",
      total: "10000.0000",
    });
    invA2InrId = await makeInvoice({
      orgId: fixtures.orgA.id,
      customerId: customerA1Id,
      status: "ISSUED",
      total: "5000.0000",
    });
    invAUsdId = await makeInvoice({
      orgId: fixtures.orgA.id,
      customerId: customerA1Id,
      currency: "USD",
      status: "ISSUED",
      total: "1000.0000",
    });
    invADraftId = await makeInvoice({
      orgId: fixtures.orgA.id,
      customerId: customerA1Id,
      status: "DRAFT",
      total: "2000.0000",
    });
    invBId = await makeInvoice({
      orgId: fixtures.orgB.id,
      customerId: customerBId,
      status: "ISSUED",
      total: "1000.0000",
    });
  });

  after(async () => {
    if (createdPaymentIds.length > 0) {
      await prisma.paymentIdempotencyKey.deleteMany({
        where: { paymentId: { in: createdPaymentIds } },
      });
      await prisma.paymentActivity.deleteMany({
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

    await prisma.paymentNumberSequence.deleteMany({
      where: { organizationId: { in: [fixtures.orgA.id, fixtures.orgB.id] } },
    });

    if (createdInvoiceIds.length > 0) {
      await prisma.invoice.deleteMany({
        where: { id: { in: createdInvoiceIds } },
      });
    }

    await prisma.customer.deleteMany({
      where: { id: { in: [customerA1Id, customerA2Id, customerBId] } },
    });

    await closeServer();
    await fixtures.cleanup();
  });

  async function postPayment(
    body: unknown,
    options?: { token?: string; orgId?: string; idempotencyKey?: string },
  ) {
    const headers: Record<string, string> = {
      "content-type": "application/json",
    };
    if (options?.token) {
      headers.authorization = `Bearer ${options.token}`;
    }
    if (options?.orgId) {
      headers[ORGANIZATION_ID_HEADER] = options.orgId;
    }
    if (options?.idempotencyKey) {
      headers["idempotency-key"] = options.idempotencyKey;
    }

    const res = await fetch(`${apiBase}/payments`, {
      method: "POST",
      headers,
      body: JSON.stringify(body),
    });
    const json = (await res.json()) as Record<string, unknown>;
    return { status: res.status, json };
  }

  it("creates a PENDING payment allocated across multiple invoices without mutating Invoice.amountPaid", async () => {
    const { status, json } = await postPayment(
      {
        customerId: customerA1Id,
        amount: "15000.00",
        currency: "INR",
        paymentMethod: "BANK_TRANSFER",
        paymentSource: "MANUAL",
        paymentDate: "2026-12-31",
        transactionReference: `BANK-TXN-${randomUUID().slice(0, 8)}`,
        providerName: "manual-bank",
        providerReference: `PR-${randomUUID().slice(0, 8)}`,
        notes: "Payment received against two invoices",
        allocations: [
          { invoiceId: invA1InrId, amount: "10000.00" },
          { invoiceId: invA2InrId, amount: "5000.00" },
        ],
      },
      {
        token: fixtures.actors.financeExecutiveA.accessToken,
        orgId: fixtures.orgA.id,
      },
    );

    assert.equal(status, 201);
    const data = json.data as Record<string, unknown>;
    const paymentId = data.id as string;
    createdPaymentIds.push(paymentId);

    assert.equal(data.status, "PENDING");
    assert.equal(data.paymentNumber, null);
    assert.equal(data.receivedAt, null);
    assert.match(data.paymentReference as string, /^PAY-REF-\d{6}$/);
    assert.equal(data.amount, "15000.0000");
    assert.equal(data.allocatedAmount, "15000.0000");
    assert.equal(data.unallocatedAmount, "0.0000");
    assert.equal((data.allocations as Array<unknown>).length, 2);

    // Crucial boundary: Invoice.amountPaid must NOT increase for PENDING payment!
    const inv1 = await prisma.invoice.findUniqueOrThrow({ where: { id: invA1InrId } });
    const inv2 = await prisma.invoice.findUniqueOrThrow({ where: { id: invA2InrId } });
    assert.equal(inv1.amountPaid.toFixed(4), "0.0000");
    assert.equal(inv1.balanceDue.toFixed(4), "10000.0000");
    assert.equal(inv1.status, "ISSUED");
    assert.equal(inv2.amountPaid.toFixed(4), "0.0000");
    assert.equal(inv2.balanceDue.toFixed(4), "5000.0000");

    // Verify status history & activity persisted
    const histCount = await prisma.paymentStatusHistory.count({ where: { paymentId } });
    const actCount = await prisma.paymentActivity.count({ where: { paymentId } });
    assert.equal(histCount, 1);
    assert.equal(actCount, 1);
  });

  it("creates an unallocated PENDING payment", async () => {
    const { status, json } = await postPayment(
      {
        customerId: customerA1Id,
        amount: "2500.50",
        currency: "INR",
        paymentMethod: "UPI",
        paymentSource: "OFFLINE",
        paymentDate: "2026-12-31",
      },
      {
        token: fixtures.actors.financeManagerA.accessToken,
        orgId: fixtures.orgA.id,
      },
    );

    assert.equal(status, 201);
    const data = json.data as Record<string, unknown>;
    createdPaymentIds.push(data.id as string);
    assert.equal(data.allocatedAmount, "0.0000");
    assert.equal(data.unallocatedAmount, "2500.5000");
    assert.equal((data.allocations as Array<unknown>).length, 0);
  });

  it("rejects invalid inputs, mismatches, cross-tenant references, duplicates, and protected fields", async () => {
    const auth = {
      token: fixtures.actors.financeManagerA.accessToken,
      orgId: fixtures.orgA.id,
    };

    // Cross-tenant customer -> 404
    const xtCust = await postPayment(
      { customerId: customerBId, amount: "100", paymentDate: "2026-12-31" },
      auth,
    );
    assert.equal(xtCust.status, 404);

    // Cross-tenant invoice -> 404
    const xtInv = await postPayment(
      {
        customerId: customerA1Id,
        amount: "100",
        paymentDate: "2026-12-31",
        allocations: [{ invoiceId: invBId, amount: "100" }],
      },
      auth,
    );
    assert.equal(xtInv.status, 404);

    // Customer/invoice mismatch -> 400
    const mismatch = await postPayment(
      {
        customerId: customerA2Id,
        amount: "100",
        paymentDate: "2026-12-31",
        allocations: [{ invoiceId: invA1InrId, amount: "100" }],
      },
      auth,
    );
    assert.equal(mismatch.status, 400);

    // Currency mismatch -> 400
    const currMismatch = await postPayment(
      {
        customerId: customerA1Id,
        amount: "100",
        currency: "INR",
        paymentDate: "2026-12-31",
        allocations: [{ invoiceId: invAUsdId, amount: "100" }],
      },
      auth,
    );
    assert.equal(currMismatch.status, 400);

    // Ineligible invoice status (DRAFT) -> 422
    const draftAlloc = await postPayment(
      {
        customerId: customerA1Id,
        amount: "100",
        paymentDate: "2026-12-31",
        allocations: [{ invoiceId: invADraftId, amount: "100" }],
      },
      auth,
    );
    assert.equal(draftAlloc.status, 422);

    // Allocation exceeds invoice balance -> 422
    const overInv = await postPayment(
      {
        customerId: customerA1Id,
        amount: "20000",
        paymentDate: "2026-12-31",
        allocations: [{ invoiceId: invA2InrId, amount: "6000" }],
      },
      auth,
    );
    assert.equal(overInv.status, 422);

    // Allocation exceeds payment amount -> 400
    const overPay = await postPayment(
      {
        customerId: customerA1Id,
        amount: "100",
        paymentDate: "2026-12-31",
        allocations: [{ invoiceId: invA2InrId, amount: "200" }],
      },
      auth,
    );
    assert.equal(overPay.status, 400);

    // Duplicate invoice allocation -> 400
    const dupAlloc = await postPayment(
      {
        customerId: customerA1Id,
        amount: "200",
        paymentDate: "2026-12-31",
        allocations: [
          { invoiceId: invA2InrId, amount: "100" },
          { invoiceId: invA2InrId, amount: "100" },
        ],
      },
      auth,
    );
    assert.equal(dupAlloc.status, 400);

    // Mass assignment (status, organizationId) -> 400
    const massAssign = await postPayment(
      {
        customerId: customerA1Id,
        amount: "100",
        paymentDate: "2026-12-31",
        status: "SUCCEEDED",
        organizationId: fixtures.orgB.id,
      },
      auth,
    );
    assert.equal(massAssign.status, 400);
  });

  it("enforces idempotency, provider uniqueness, concurrent reference generation, and RBAC", async () => {
    const auth = {
      token: fixtures.actors.financeManagerA.accessToken,
      orgId: fixtures.orgA.id,
    };

    // Idempotency replay & conflict
    const idemKey = `pay-idem-${randomUUID()}`;
    const providerRef = `gw-ref-${randomUUID().slice(0, 8)}`;
    const payload = {
      customerId: customerA1Id,
      amount: "500.00",
      paymentDate: "2026-12-31",
      providerName: "test-gw",
      providerReference: providerRef,
    };

    const first = await postPayment(payload, { ...auth, idempotencyKey: idemKey });
    assert.equal(first.status, 201);
    const firstId = (first.json.data as Record<string, unknown>).id as string;
    createdPaymentIds.push(firstId);

    const replay = await postPayment(payload, { ...auth, idempotencyKey: idemKey });
    assert.equal(replay.status, 200);
    assert.equal(replay.json.idempotentReplay, true);
    assert.equal((replay.json.data as Record<string, unknown>).id, firstId);

    const conflict = await postPayment(
      { ...payload, amount: "600.00" },
      { ...auth, idempotencyKey: idemKey },
    );
    assert.equal(conflict.status, 409);

    // Duplicate providerReference without same idempotency key -> 409
    const dupProvider = await postPayment(payload, auth);
    assert.equal(dupProvider.status, 409);

    // Concurrent creation -> distinct paymentReferences
    const concurrent = await Promise.all(
      [1, 2, 3].map(() =>
        postPayment(
          { customerId: customerA1Id, amount: "100.00", paymentDate: "2026-12-31" },
          auth,
        ),
      ),
    );
    const refs = new Set<string>();
    for (const r of concurrent) {
      assert.equal(r.status, 201);
      const d = r.json.data as Record<string, unknown>;
      createdPaymentIds.push(d.id as string);
      refs.add(d.paymentReference as string);
    }
    assert.equal(refs.size, 3);

    // RBAC & Auth
    const unauth = await postPayment(
      { customerId: customerA1Id, amount: "100", paymentDate: "2026-12-31" },
      { orgId: fixtures.orgA.id },
    );
    assert.equal(unauth.status, 401);

    const viewerForbidden = await postPayment(
      { customerId: customerA1Id, amount: "100", paymentDate: "2026-12-31" },
      { token: fixtures.actors.viewerA.accessToken, orgId: fixtures.orgA.id },
    );
    assert.equal(viewerForbidden.status, 403);

    const crossOrg = await postPayment(
      { customerId: customerA1Id, amount: "100", paymentDate: "2026-12-31" },
      { token: fixtures.actors.financeManagerA.accessToken, orgId: fixtures.orgB.id },
    );
    assert.equal(crossOrg.status, 403);
  });
});
