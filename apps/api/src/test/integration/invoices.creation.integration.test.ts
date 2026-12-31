import "../test-env.js";
import { after, before, describe, it } from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { app } from "../../app.js";
import { prisma } from "../../infrastructure/database/prisma.js";
import { ORGANIZATION_ID_HEADER } from "../../middleware/organization-context.js";
import {
  createMultiTenantFixtures,
  startTestServer,
  type MultiTenantFixture,
} from "../fixtures/multi-tenant.fixture.js";

describe("Phase 9.2 — Invoice Creation API (POST /api/v1/invoices)", () => {
  let fixtures: MultiTenantFixture;
  let apiBase: string;
  let closeServer: () => Promise<void>;

  let customerAId: string;
  let inactiveCustomerAId: string;
  let customerBId: string;
  let billingAddrAId: string;
  let shippingAddrAId: string;
  const createdInvoiceIds: string[] = [];

  before(async () => {
    fixtures = await createMultiTenantFixtures();
    const server = await startTestServer(app);
    apiBase = server.apiBase;
    closeServer = server.close;

    const customerA = await prisma.customer.create({
      data: {
        organizationId: fixtures.orgA.id,
        customerCode: `CUST-92A-${randomUUID().slice(0, 6)}`,
        customerType: "BUSINESS",
        businessName: "Alpha Tech Solutions Pvt Ltd",
        email: "finance@alphatech.example",
        phone: "+91-9876543210",
        taxId: "27AAACA1234A1Z5",
        status: "ACTIVE",
        createdBy: fixtures.actors.adminA.userId,
      },
    });
    customerAId = customerA.id;

    const billingAddrA = await prisma.customerAddress.create({
      data: {
        organizationId: fixtures.orgA.id,
        customerId: customerAId,
        addressType: "BILLING",
        addressLine1: "100 MG Road",
        city: "Mumbai",
        state: "Maharashtra",
        postalCode: "400001",
        country: "India",
        isDefault: true,
      },
    });
    billingAddrAId = billingAddrA.id;

    const shippingAddrA = await prisma.customerAddress.create({
      data: {
        organizationId: fixtures.orgA.id,
        customerId: customerAId,
        addressType: "SHIPPING",
        addressLine1: "200 Tech Park",
        city: "Pune",
        state: "Maharashtra",
        postalCode: "411001",
        country: "India",
        isDefault: true,
      },
    });
    shippingAddrAId = shippingAddrA.id;

    await prisma.customerContact.create({
      data: {
        organizationId: fixtures.orgA.id,
        customerId: customerAId,
        firstName: "Priya",
        lastName: "Sharma",
        email: "priya@alphatech.example",
        designation: "AP Lead",
        isPrimary: true,
      },
    });

    const inactiveCustomerA = await prisma.customer.create({
      data: {
        organizationId: fixtures.orgA.id,
        customerCode: `CUST-92I-${randomUUID().slice(0, 6)}`,
        customerType: "INDIVIDUAL",
        firstName: "Inactive",
        lastName: "User",
        status: "INACTIVE",
        createdBy: fixtures.actors.adminA.userId,
      },
    });
    inactiveCustomerAId = inactiveCustomerA.id;

    const customerB = await prisma.customer.create({
      data: {
        organizationId: fixtures.orgB.id,
        customerCode: `CUST-92B-${randomUUID().slice(0, 6)}`,
        customerType: "BUSINESS",
        businessName: "Beta Global Corp",
        status: "ACTIVE",
        createdBy: fixtures.actors.adminB.userId,
      },
    });
    customerBId = customerB.id;
  });

  after(async () => {
    if (createdInvoiceIds.length > 0) {
      await prisma.invoiceIdempotencyKey.deleteMany({
        where: { invoiceId: { in: createdInvoiceIds } },
      });
      await prisma.invoiceActivity.deleteMany({
        where: { invoiceId: { in: createdInvoiceIds } },
      });
      await prisma.invoiceStatusHistory.deleteMany({
        where: { invoiceId: { in: createdInvoiceIds } },
      });
      await prisma.invoiceTax.deleteMany({
        where: { invoiceId: { in: createdInvoiceIds } },
      });
      await prisma.invoiceDiscount.deleteMany({
        where: { invoiceId: { in: createdInvoiceIds } },
      });
      await prisma.invoiceItem.deleteMany({
        where: { invoiceId: { in: createdInvoiceIds } },
      });
      await prisma.invoice.deleteMany({
        where: { id: { in: createdInvoiceIds } },
      });
    }

    await prisma.invoiceNumberSequence.deleteMany({
      where: { organizationId: { in: [fixtures.orgA.id, fixtures.orgB.id] } },
    });
    await prisma.customerContact.deleteMany({
      where: { customerId: { in: [customerAId, inactiveCustomerAId, customerBId] } },
    });
    await prisma.customerAddress.deleteMany({
      where: { customerId: { in: [customerAId, inactiveCustomerAId, customerBId] } },
    });
    await prisma.customer.deleteMany({
      where: { id: { in: [customerAId, inactiveCustomerAId, customerBId] } },
    });

    await closeServer();
    await fixtures.cleanup();
  });

  async function postInvoice(
    body: unknown,
    options?: {
      token?: string;
      orgId?: string;
      idempotencyKey?: string;
    },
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

    const res = await fetch(`${apiBase}/invoices`, {
      method: "POST",
      headers,
      body: JSON.stringify(body),
    });
    const json = (await res.json()) as Record<string, unknown>;
    return { status: res.status, json };
  }

  it("creates a draft invoice with multiple items, discounts, taxes, snapshots, history, and activity", async () => {
    const { status, json } = await postInvoice(
      {
        customerId: customerAId,
        currency: "INR",
        issueDate: "2026-12-31",
        dueDate: "2027-01-30",
        notes: "Q4 Platform Services",
        termsAndConditions: "Net 30",
        // Client-supplied totals & organizationId must be ignored
        organizationId: fixtures.orgB.id,
        totalAmount: "1.00",
        subtotal: "1.00",
        discounts: [
          {
            discountName: "Volume Rebate",
            discountType: "FIXED_AMOUNT",
            discountValue: "500.00",
          },
        ],
        items: [
          {
            description: "Frontend development services",
            itemType: "SERVICE",
            itemCode: "SAC-998314",
            quantity: "10",
            unitOfMeasure: "HOUR",
            unitPrice: "1500.00",
            discount: {
              discountName: "Line 10%",
              discountType: "PERCENTAGE",
              discountValue: "10",
            },
            taxes: [
              { taxName: "CGST 9%", taxCode: "CGST", taxType: "CGST", taxRate: "9" },
              { taxName: "SGST 9%", taxCode: "SGST", taxType: "SGST", taxRate: "9" },
            ],
          },
          {
            description: "Cloud setup fee",
            itemType: "FEE",
            quantity: "1",
            unitPrice: "2000.00",
            taxes: [
              { taxName: "CGST 9%", taxCode: "CGST", taxType: "CGST", taxRate: "9" },
              { taxName: "SGST 9%", taxCode: "SGST", taxType: "SGST", taxRate: "9" },
            ],
          },
        ],
      },
      {
        token: fixtures.actors.financeManagerA.accessToken,
        orgId: fixtures.orgA.id,
      },
    );

    assert.equal(status, 201);
    assert.equal(json.success, true);

    const data = json.data as Record<string, unknown>;
    createdInvoiceIds.push(data.id as string);

    assert.equal(data.status, "DRAFT");
    assert.equal(data.invoiceNumber, null);
    assert.match(data.invoiceReference as string, /^INV-REF-\d{6}$/);
    assert.equal(data.subtotal, "17000.0000");
    assert.equal(data.discountTotal, "2000.0000");
    assert.equal(data.taxableAmount, "15000.0000");
    assert.equal(data.taxTotal, "2700.0000");
    assert.equal(data.totalAmount, "17700.0000");
    assert.equal(data.amountPaid, "0.0000");
    assert.equal(data.balanceDue, "17700.0000");

    const customerSnapshot = data.customerSnapshot as Record<string, unknown>;
    assert.equal(customerSnapshot.displayName, "Alpha Tech Solutions Pvt Ltd");
    assert.equal(customerSnapshot.taxId, "27AAACA1234A1Z5");

    const billingSnap = data.billingAddressSnapshot as Record<string, unknown>;
    assert.equal(billingSnap.addressId, billingAddrAId);
    assert.equal(billingSnap.city, "Mumbai");

    const shippingSnap = data.shippingAddressSnapshot as Record<string, unknown>;
    assert.equal(shippingSnap.addressId, shippingAddrAId);
    assert.equal(shippingSnap.city, "Pune");

    // Verify status history & activity persisted in orgA
    const dbInvoice = await prisma.invoice.findUniqueOrThrow({
      where: { id: data.id as string },
      include: { statusHistory: true, activities: true },
    });
    assert.equal(dbInvoice.organizationId, fixtures.orgA.id);
    assert.equal(dbInvoice.statusHistory.length, 1);
    assert.equal(dbInvoice.statusHistory[0]!.newStatus, "DRAFT");
    assert.equal(dbInvoice.activities.length, 1);
    assert.equal(dbInvoice.activities[0]!.activityType, "INVOICE_CREATED");
  });

  it("rejects cross-tenant customer, inactive customer, and invalid payloads", async () => {
    const baseItem = {
      description: "Service",
      quantity: "1",
      unitPrice: "100",
    };

    // Cross-tenant customer -> 404
    const crossTenant = await postInvoice(
      { customerId: customerBId, items: [baseItem] },
      { token: fixtures.actors.financeManagerA.accessToken, orgId: fixtures.orgA.id },
    );
    assert.equal(crossTenant.status, 404);

    // Non-existent customer -> 404
    const missingCustomer = await postInvoice(
      { customerId: randomUUID(), items: [baseItem] },
      { token: fixtures.actors.financeManagerA.accessToken, orgId: fixtures.orgA.id },
    );
    assert.equal(missingCustomer.status, 404);

    // Inactive customer -> 422
    const inactiveCustomer = await postInvoice(
      { customerId: inactiveCustomerAId, items: [baseItem] },
      { token: fixtures.actors.financeManagerA.accessToken, orgId: fixtures.orgA.id },
    );
    assert.equal(inactiveCustomer.status, 422);

    // Invalid date range (dueDate < issueDate) -> 400
    const badDates = await postInvoice(
      {
        customerId: customerAId,
        issueDate: "2026-12-31",
        dueDate: "2026-12-01",
        items: [baseItem],
      },
      { token: fixtures.actors.financeManagerA.accessToken, orgId: fixtures.orgA.id },
    );
    assert.equal(badDates.status, 400);

    // Empty items -> 400
    const emptyItems = await postInvoice(
      { customerId: customerAId, items: [] },
      { token: fixtures.actors.financeManagerA.accessToken, orgId: fixtures.orgA.id },
    );
    assert.equal(emptyItems.status, 400);

    // Zero quantity -> 400
    const zeroQty = await postInvoice(
      {
        customerId: customerAId,
        items: [{ description: "Zero", quantity: "0", unitPrice: "100" }],
      },
      { token: fixtures.actors.financeManagerA.accessToken, orgId: fixtures.orgA.id },
    );
    assert.equal(zeroQty.status, 400);
  });

  it("enforces authentication, RBAC permissions, and organization access", async () => {
    const payload = {
      customerId: customerAId,
      items: [{ description: "Service", quantity: "1", unitPrice: "500" }],
    };

    // Unauthenticated -> 401
    const unauth = await postInvoice(payload, { orgId: fixtures.orgA.id });
    assert.equal(unauth.status, 401);

    // Viewer lacks invoices.create -> 403
    const forbidden = await postInvoice(payload, {
      token: fixtures.actors.viewerA.accessToken,
      orgId: fixtures.orgA.id,
    });
    assert.equal(forbidden.status, 403);

    // AdminA cannot access orgB -> 403
    const crossOrg = await postInvoice(payload, {
      token: fixtures.actors.adminA.accessToken,
      orgId: fixtures.orgB.id,
    });
    assert.equal(crossOrg.status, 403);
  });

  it("handles idempotency replay and conflict, plus concurrent reference generation", async () => {
    const idemKey = `idem-${randomUUID()}`;
    const payload = {
      customerId: customerAId,
      items: [{ description: "Idempotent Item", quantity: "2", unitPrice: "250" }],
    };

    const first = await postInvoice(payload, {
      token: fixtures.actors.financeManagerA.accessToken,
      orgId: fixtures.orgA.id,
      idempotencyKey: idemKey,
    });
    assert.equal(first.status, 201);
    const firstId = (first.json.data as Record<string, unknown>).id as string;
    createdInvoiceIds.push(firstId);

    // Replay with same payload -> 200 and same invoice id
    const replay = await postInvoice(payload, {
      token: fixtures.actors.financeManagerA.accessToken,
      orgId: fixtures.orgA.id,
      idempotencyKey: idemKey,
    });
    assert.equal(replay.status, 200);
    assert.equal(replay.json.idempotentReplay, true);
    assert.equal((replay.json.data as Record<string, unknown>).id, firstId);

    // Reuse key with different payload -> 409 Conflict
    const conflict = await postInvoice(
      {
        customerId: customerAId,
        items: [{ description: "Changed Item", quantity: "2", unitPrice: "300" }],
      },
      {
        token: fixtures.actors.financeManagerA.accessToken,
        orgId: fixtures.orgA.id,
        idempotencyKey: idemKey,
      },
    );
    assert.equal(conflict.status, 409);

    // Concurrent creation -> all succeed with distinct invoiceReference values
    const concurrentResults = await Promise.all(
      [1, 2, 3].map((i) =>
        postInvoice(
          {
            customerId: customerAId,
            items: [
              {
                description: `Concurrent Item ${i}`,
                quantity: "1",
                unitPrice: "100",
              },
            ],
          },
          {
            token: fixtures.actors.financeManagerA.accessToken,
            orgId: fixtures.orgA.id,
          },
        ),
      ),
    );

    const refs = new Set<string>();
    for (const r of concurrentResults) {
      assert.equal(r.status, 201);
      const d = r.json.data as Record<string, unknown>;
      createdInvoiceIds.push(d.id as string);
      refs.add(d.invoiceReference as string);
    }
    assert.equal(refs.size, 3);
  });
});
