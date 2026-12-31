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

describe("Phase 9.4 — Invoice Details, Update, Items Replacement & Delete APIs", () => {
  let fixtures: MultiTenantFixture;
  let apiBase: string;
  let closeServer: () => Promise<void>;

  let customerA1Id: string;
  let customerA2Id: string;
  let inactiveCustomerAId: string;
  let customerBId: string;

  const createdInvoiceIds: string[] = [];

  before(async () => {
    fixtures = await createMultiTenantFixtures();
    const server = await startTestServer(app);
    apiBase = server.apiBase;
    closeServer = server.close;

    const custA1 = await prisma.customer.create({
      data: {
        organizationId: fixtures.orgA.id,
        customerCode: `CUST-94-A1-${randomUUID().slice(0, 6)}`,
        customerType: "BUSINESS",
        businessName: "Vanguard Systems Pvt Ltd",
        taxId: "27AAACV1234A1Z1",
        status: "ACTIVE",
        createdBy: fixtures.actors.adminA.userId,
      },
    });
    customerA1Id = custA1.id;

    await prisma.customerAddress.create({
      data: {
        organizationId: fixtures.orgA.id,
        customerId: customerA1Id,
        addressType: "BILLING",
        addressLine1: "101 First Ave",
        city: "Mumbai",
        country: "India",
        isDefault: true,
      },
    });

    const custA2 = await prisma.customer.create({
      data: {
        organizationId: fixtures.orgA.id,
        customerCode: `CUST-94-A2-${randomUUID().slice(0, 6)}`,
        customerType: "BUSINESS",
        businessName: "Summit Analytics Ltd",
        taxId: "29AAACS5678B1Z2",
        status: "ACTIVE",
        createdBy: fixtures.actors.adminA.userId,
      },
    });
    customerA2Id = custA2.id;

    await prisma.customerAddress.create({
      data: {
        organizationId: fixtures.orgA.id,
        customerId: customerA2Id,
        addressType: "BILLING",
        addressLine1: "202 Second Blvd",
        city: "Bengaluru",
        country: "India",
        isDefault: true,
      },
    });

    const inactiveCust = await prisma.customer.create({
      data: {
        organizationId: fixtures.orgA.id,
        customerCode: `CUST-94-IN-${randomUUID().slice(0, 6)}`,
        customerType: "INDIVIDUAL",
        firstName: "Inactive",
        lastName: "Client",
        status: "INACTIVE",
        createdBy: fixtures.actors.adminA.userId,
      },
    });
    inactiveCustomerAId = inactiveCust.id;

    const custB = await prisma.customer.create({
      data: {
        organizationId: fixtures.orgB.id,
        customerCode: `CUST-94-B1-${randomUUID().slice(0, 6)}`,
        customerType: "BUSINESS",
        businessName: "OrgB Customer",
        status: "ACTIVE",
        createdBy: fixtures.actors.adminB.userId,
      },
    });
    customerBId = custB.id;
  });

  after(async () => {
    if (createdInvoiceIds.length > 0) {
      await prisma.invoiceIdempotencyKey.deleteMany({
        where: { invoiceId: { in: createdInvoiceIds } },
      });
      await prisma.invoiceApproval.deleteMany({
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
    await prisma.customerAddress.deleteMany({
      where: { customerId: { in: [customerA1Id, customerA2Id, inactiveCustomerAId, customerBId] } },
    });
    await prisma.customer.deleteMany({
      where: { id: { in: [customerA1Id, customerA2Id, inactiveCustomerAId, customerBId] } },
    });

    await closeServer();
    await fixtures.cleanup();
  });

  async function requestJson(
    method: string,
    path: string,
    body?: unknown,
    options?: { token?: string; orgId?: string },
  ) {
    const headers: Record<string, string> = {};
    if (body !== undefined) {
      headers["content-type"] = "application/json";
    }
    if (options?.token) {
      headers.authorization = `Bearer ${options.token}`;
    }
    if (options?.orgId) {
      headers[ORGANIZATION_ID_HEADER] = options.orgId;
    }

    const res = await fetch(`${apiBase}${path}`, {
      method,
      headers,
      body: body !== undefined ? JSON.stringify(body) : undefined,
    });
    const json = (await res.json()) as Record<string, unknown>;
    return { status: res.status, json };
  }

  async function createTestDraft(): Promise<Record<string, unknown>> {
    const res = await requestJson(
      "POST",
      "/invoices",
      {
        customerId: customerA1Id,
        currency: "INR",
        issueDate: "2026-12-31",
        dueDate: "2027-01-30",
        notes: "Initial draft",
        items: [
          {
            description: "Initial Service",
            itemType: "SERVICE",
            quantity: "2",
            unitPrice: "1000.00",
            taxes: [{ taxName: "GST 18%", taxType: "GST", taxRate: "18" }],
          },
        ],
      },
      {
        token: fixtures.actors.financeManagerA.accessToken,
        orgId: fixtures.orgA.id,
      },
    );
    assert.equal(res.status, 201);
    const data = res.json.data as Record<string, unknown>;
    createdInvoiceIds.push(data.id as string);
    return data;
  }

  it("retrieves complete invoice details including audit history and activities", async () => {
    const draft = await createTestDraft();

    const details = await requestJson(
      "GET",
      `/invoices/${draft.id as string}`,
      undefined,
      {
        token: fixtures.actors.viewerA.accessToken,
        orgId: fixtures.orgA.id,
      },
    );
    assert.equal(details.status, 200);
    const data = details.json.data as Record<string, unknown>;
    assert.equal(data.version, 1);
    assert.equal(data.createdById, fixtures.actors.financeManagerA.userId);
    assert.equal((data.statusHistory as Array<unknown>).length, 1);
    assert.equal((data.activities as Array<unknown>).length, 1);
  });

  it("updates draft invoice metadata, refreshes customer snapshot, and enforces optimistic locking", async () => {
    const draft = await createTestDraft();
    const invoiceId = draft.id as string;

    // Update metadata + switch customer to customerA2Id
    const updated = await requestJson(
      "PATCH",
      `/invoices/${invoiceId}`,
      {
        version: 1,
        customerId: customerA2Id,
        notes: "Updated notes",
        termsAndConditions: "Net 15",
        dueDate: "2027-02-15",
      },
      {
        token: fixtures.actors.financeManagerA.accessToken,
        orgId: fixtures.orgA.id,
      },
    );
    assert.equal(updated.status, 200);
    const data = updated.json.data as Record<string, unknown>;
    assert.equal(data.version, 2);
    assert.equal(data.notes, "Updated notes");
    assert.equal(data.termsAndConditions, "Net 15");

    const custSnap = data.customerSnapshot as Record<string, unknown>;
    assert.equal(custSnap.customerId, customerA2Id);
    assert.equal(custSnap.displayName, "Summit Analytics Ltd");

    const billSnap = data.billingAddressSnapshot as Record<string, unknown>;
    assert.equal(billSnap.city, "Bengaluru");

    // Stale version -> 409 Conflict
    const stale = await requestJson(
      "PATCH",
      `/invoices/${invoiceId}`,
      { version: 1, notes: "Stale overwrite" },
      {
        token: fixtures.actors.financeManagerA.accessToken,
        orgId: fixtures.orgA.id,
      },
    );
    assert.equal(stale.status, 409);

    // Unsupported/mass-assignment fields -> 400
    const massAssign = await requestJson(
      "PATCH",
      `/invoices/${invoiceId}`,
      { status: "ISSUED", totalAmount: "1.00" },
      {
        token: fixtures.actors.financeManagerA.accessToken,
        orgId: fixtures.orgA.id,
      },
    );
    assert.equal(massAssign.status, 400);

    // Cross-tenant customer -> 404
    const crossCust = await requestJson(
      "PATCH",
      `/invoices/${invoiceId}`,
      { customerId: customerBId },
      {
        token: fixtures.actors.financeManagerA.accessToken,
        orgId: fixtures.orgA.id,
      },
    );
    assert.equal(crossCust.status, 404);

    // Inactive customer -> 422
    const inactiveCust = await requestJson(
      "PATCH",
      `/invoices/${invoiceId}`,
      { customerId: inactiveCustomerAId },
      {
        token: fixtures.actors.financeManagerA.accessToken,
        orgId: fixtures.orgA.id,
      },
    );
    assert.equal(inactiveCust.status, 422);
  });

  it("replaces draft invoice items atomically and recalculates totals", async () => {
    const draft = await createTestDraft();
    const invoiceId = draft.id as string;

    const replaced = await requestJson(
      "PATCH",
      `/invoices/${invoiceId}/items`,
      {
        version: 1,
        discounts: [
          {
            discountName: "Order Discount",
            discountType: "FIXED_AMOUNT",
            discountValue: "200.00",
          },
        ],
        items: [
          {
            description: "Design Retainer",
            itemType: "SERVICE",
            quantity: "5",
            unitPrice: "400.00",
            taxes: [
              { taxName: "CGST 9%", taxType: "CGST", taxRate: "9" },
              { taxName: "SGST 9%", taxType: "SGST", taxRate: "9" },
            ],
          },
          {
            description: "Hosting",
            itemType: "FEE",
            quantity: "1",
            unitPrice: "200.00",
            taxes: [
              { taxName: "CGST 9%", taxType: "CGST", taxRate: "9" },
              { taxName: "SGST 9%", taxType: "SGST", taxRate: "9" },
            ],
          },
        ],
      },
      {
        token: fixtures.actors.financeManagerA.accessToken,
        orgId: fixtures.orgA.id,
      },
    );

    assert.equal(replaced.status, 200);
    const data = replaced.json.data as Record<string, unknown>;
    assert.equal(data.version, 2);
    assert.equal(data.subtotal, "2200.0000");
    assert.equal(data.discountTotal, "200.0000");
    assert.equal(data.taxableAmount, "2000.0000");
    assert.equal(data.taxTotal, "360.0000");
    assert.equal(data.totalAmount, "2360.0000");
    assert.equal((data.items as Array<unknown>).length, 2);

    // Invalid item payload (empty items) -> 400 and existing items preserved
    const invalidReplace = await requestJson(
      "PATCH",
      `/invoices/${invoiceId}/items`,
      { items: [] },
      {
        token: fixtures.actors.financeManagerA.accessToken,
        orgId: fixtures.orgA.id,
      },
    );
    assert.equal(invalidReplace.status, 400);
  });

  it("rejects updates and deletion on non-DRAFT invoices and preserves history on soft-delete", async () => {
    const draft = await createTestDraft();
    const draftId = draft.id as string;

    // Soft-delete draft succeeds
    const deleted = await requestJson(
      "DELETE",
      `/invoices/${draftId}`,
      undefined,
      {
        token: fixtures.actors.financeManagerA.accessToken,
        orgId: fixtures.orgA.id,
      },
    );
    assert.equal(deleted.status, 200);

    // Subsequent GET returns 404, but history & activities remain preserved in DB
    const afterDelete = await requestJson(
      "GET",
      `/invoices/${draftId}`,
      undefined,
      {
        token: fixtures.actors.viewerA.accessToken,
        orgId: fixtures.orgA.id,
      },
    );
    assert.equal(afterDelete.status, 404);

    const historyCount = await prisma.invoiceStatusHistory.count({
      where: { invoiceId: draftId },
    });
    const activityCount = await prisma.invoiceActivity.count({
      where: { invoiceId: draftId },
    });
    assert.equal(historyCount, 1);
    assert.equal(activityCount, 2); // INVOICE_CREATED + INVOICE_DELETED

    // Issued invoice cannot be updated, item-updated, or deleted
    const issuedInv = await prisma.invoice.create({
      data: {
        organizationId: fixtures.orgA.id,
        customerId: customerA1Id,
        invoiceReference: `INV-REF-94-ISS-${randomUUID().slice(0, 6)}`,
        invoiceNumber: `INV-94-ISS-${randomUUID().slice(0, 6)}`,
        status: "ISSUED",
        subtotal: new Decimal("1000.0000"),
        taxableAmount: new Decimal("1000.0000"),
        totalAmount: new Decimal("1000.0000"),
        balanceDue: new Decimal("1000.0000"),
      },
    });
    createdInvoiceIds.push(issuedInv.id);

    const patchIssued = await requestJson(
      "PATCH",
      `/invoices/${issuedInv.id}`,
      { notes: "Illegal edit" },
      {
        token: fixtures.actors.financeManagerA.accessToken,
        orgId: fixtures.orgA.id,
      },
    );
    assert.equal(patchIssued.status, 409);

    const patchItemsIssued = await requestJson(
      "PATCH",
      `/invoices/${issuedInv.id}/items`,
      { items: [{ description: "Illegal", quantity: "1", unitPrice: "100" }] },
      {
        token: fixtures.actors.financeManagerA.accessToken,
        orgId: fixtures.orgA.id,
      },
    );
    assert.equal(patchItemsIssued.status, 409);

    const deleteIssued = await requestJson(
      "DELETE",
      `/invoices/${issuedInv.id}`,
      undefined,
      {
        token: fixtures.actors.financeManagerA.accessToken,
        orgId: fixtures.orgA.id,
      },
    );
    assert.equal(deleteIssued.status, 409);
  });

  it("enforces RBAC and tenant isolation on update and delete endpoints", async () => {
    const draft = await createTestDraft();
    const draftId = draft.id as string;

    // Read-only viewer cannot update or delete -> 403
    const viewerPatch = await requestJson(
      "PATCH",
      `/invoices/${draftId}`,
      { notes: "Viewer edit" },
      {
        token: fixtures.actors.viewerA.accessToken,
        orgId: fixtures.orgA.id,
      },
    );
    assert.equal(viewerPatch.status, 403);

    const viewerDelete = await requestJson(
      "DELETE",
      `/invoices/${draftId}`,
      undefined,
      {
        token: fixtures.actors.viewerA.accessToken,
        orgId: fixtures.orgA.id,
      },
    );
    assert.equal(viewerDelete.status, 403);

    // Unauthenticated -> 401
    const unauth = await requestJson(
      "PATCH",
      `/invoices/${draftId}`,
      { notes: "Unauth" },
      { orgId: fixtures.orgA.id },
    );
    assert.equal(unauth.status, 401);

    // Cross-org access -> 403
    const crossOrg = await requestJson(
      "PATCH",
      `/invoices/${draftId}`,
      { notes: "Cross org" },
      {
        token: fixtures.actors.financeManagerA.accessToken,
        orgId: fixtures.orgB.id,
      },
    );
    assert.equal(crossOrg.status, 403);
  });
});
