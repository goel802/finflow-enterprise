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

describe("Phase 9.3 — Invoice Listing, Details & Summary APIs", () => {
  let fixtures: MultiTenantFixture;
  let apiBase: string;
  let closeServer: () => Promise<void>;

  let customerA1Id: string;
  let customerA2Id: string;
  let customerBId: string;

  let invDraftAId: string;
  let invIssuedOverdueAId: string;
  let invPartialUsdAId: string;
  let invPaidAId: string;
  let invBId: string;

  const createdInvoiceIds: string[] = [];

  before(async () => {
    fixtures = await createMultiTenantFixtures();
    const server = await startTestServer(app);
    apiBase = server.apiBase;
    closeServer = server.close;

    const custA1 = await prisma.customer.create({
      data: {
        organizationId: fixtures.orgA.id,
        customerCode: "CUST-93-A1",
        customerType: "BUSINESS",
        businessName: "Orion Fintech Pvt Ltd",
        status: "ACTIVE",
        createdBy: fixtures.actors.adminA.userId,
      },
    });
    customerA1Id = custA1.id;

    const custA2 = await prisma.customer.create({
      data: {
        organizationId: fixtures.orgA.id,
        customerCode: "CUST-93-A2",
        customerType: "INDIVIDUAL",
        firstName: "Rohan",
        lastName: "Mehta",
        status: "ACTIVE",
        createdBy: fixtures.actors.adminA.userId,
      },
    });
    customerA2Id = custA2.id;

    const custB = await prisma.customer.create({
      data: {
        organizationId: fixtures.orgB.id,
        customerCode: "CUST-93-B1",
        customerType: "BUSINESS",
        businessName: "Zephyr OrgB Corp",
        status: "ACTIVE",
        createdBy: fixtures.actors.adminB.userId,
      },
    });
    customerBId = custB.id;

    // 1. DRAFT invoice (INR 5000) - must NOT count as issued revenue
    const invDraft = await prisma.invoice.create({
      data: {
        organizationId: fixtures.orgA.id,
        customerId: customerA1Id,
        invoiceReference: "INV-REF-93-001",
        invoiceNumber: null,
        status: "DRAFT",
        currency: "INR",
        subtotal: new Decimal("5000.0000"),
        taxableAmount: new Decimal("5000.0000"),
        totalAmount: new Decimal("5000.0000"),
        amountPaid: new Decimal("0.0000"),
        balanceDue: new Decimal("5000.0000"),
      },
    });
    invDraftAId = invDraft.id;
    createdInvoiceIds.push(invDraftAId);

    // 2. ISSUED & OVERDUE invoice (INR 11800, dueDate in the past) with items, tax, discount & snapshots
    const invOverdue = await prisma.invoice.create({
      data: {
        organizationId: fixtures.orgA.id,
        customerId: customerA1Id,
        invoiceReference: "INV-REF-93-002",
        invoiceNumber: "INV-93-0001",
        status: "ISSUED",
        currency: "INR",
        issueDate: new Date("2025-01-01T00:00:00.000Z"),
        dueDate: new Date("2025-01-15T00:00:00.000Z"),
        subtotal: new Decimal("11000.0000"),
        discountTotal: new Decimal("1000.0000"),
        taxableAmount: new Decimal("10000.0000"),
        taxTotal: new Decimal("1800.0000"),
        totalAmount: new Decimal("11800.0000"),
        amountPaid: new Decimal("0.0000"),
        balanceDue: new Decimal("11800.0000"),
        notes: "Overdue test invoice",
        termsAndConditions: "Net 15",
        customerSnapshot: {
          customerId: customerA1Id,
          customerCode: "CUST-93-A1",
          displayName: "Orion Fintech Pvt Ltd",
        },
        billingAddressSnapshot: { city: "Bengaluru", country: "India" },
        shippingAddressSnapshot: { city: "Bengaluru", country: "India" },
      },
    });
    invIssuedOverdueAId = invOverdue.id;
    createdInvoiceIds.push(invIssuedOverdueAId);

    const item1 = await prisma.invoiceItem.create({
      data: {
        organizationId: fixtures.orgA.id,
        invoiceId: invIssuedOverdueAId,
        lineNumber: 1,
        itemType: "SERVICE",
        description: "Advisory Retainer",
        quantity: new Decimal("1.0000"),
        unitPrice: new Decimal("11000.0000"),
        grossAmount: new Decimal("11000.0000"),
        discountType: "FIXED_AMOUNT",
        discountValue: new Decimal("1000.0000"),
        discountAmount: new Decimal("1000.0000"),
        taxableAmount: new Decimal("10000.0000"),
        taxRate: new Decimal("18.0000"),
        taxAmount: new Decimal("1800.0000"),
        lineTotal: new Decimal("11800.0000"),
      },
    });

    await prisma.invoiceDiscount.create({
      data: {
        organizationId: fixtures.orgA.id,
        invoiceId: invIssuedOverdueAId,
        invoiceItemId: item1.id,
        discountName: "Partner Discount",
        discountType: "FIXED_AMOUNT",
        discountValue: new Decimal("1000.0000"),
        discountAmount: new Decimal("1000.0000"),
      },
    });

    await prisma.invoiceTax.create({
      data: {
        organizationId: fixtures.orgA.id,
        invoiceId: invIssuedOverdueAId,
        invoiceItemId: item1.id,
        taxName: "IGST 18%",
        taxCode: "IGST",
        taxType: "IGST",
        taxRate: new Decimal("18.0000"),
        taxableAmount: new Decimal("10000.0000"),
        taxAmount: new Decimal("1800.0000"),
      },
    });

    // 3. PARTIALLY_PAID invoice (USD 2000, paid 500, balance 1500, future dueDate)
    const invPartialUsd = await prisma.invoice.create({
      data: {
        organizationId: fixtures.orgA.id,
        customerId: customerA2Id,
        invoiceReference: "INV-REF-93-003",
        invoiceNumber: "INV-93-0002",
        status: "PARTIALLY_PAID",
        currency: "USD",
        issueDate: new Date("2026-12-20T00:00:00.000Z"),
        dueDate: new Date("2027-02-01T00:00:00.000Z"),
        subtotal: new Decimal("2000.0000"),
        taxableAmount: new Decimal("2000.0000"),
        totalAmount: new Decimal("2000.0000"),
        amountPaid: new Decimal("500.0000"),
        balanceDue: new Decimal("1500.0000"),
      },
    });
    invPartialUsdAId = invPartialUsd.id;
    createdInvoiceIds.push(invPartialUsdAId);

    // 4. PAID invoice (INR 3000, paid 3000, balance 0)
    const invPaid = await prisma.invoice.create({
      data: {
        organizationId: fixtures.orgA.id,
        customerId: customerA2Id,
        invoiceReference: "INV-REF-93-004",
        invoiceNumber: "INV-93-0003",
        status: "PAID",
        currency: "INR",
        issueDate: new Date("2026-12-01T00:00:00.000Z"),
        dueDate: new Date("2026-12-15T00:00:00.000Z"),
        subtotal: new Decimal("3000.0000"),
        taxableAmount: new Decimal("3000.0000"),
        totalAmount: new Decimal("3000.0000"),
        amountPaid: new Decimal("3000.0000"),
        balanceDue: new Decimal("0.0000"),
      },
    });
    invPaidAId = invPaid.id;
    createdInvoiceIds.push(invPaidAId);

    // 5. OrgB invoice (must remain completely isolated from OrgA)
    const invB = await prisma.invoice.create({
      data: {
        organizationId: fixtures.orgB.id,
        customerId: customerBId,
        invoiceReference: "INV-REF-93-B01",
        invoiceNumber: "INV-B-0001",
        status: "ISSUED",
        currency: "INR",
        subtotal: new Decimal("99999.0000"),
        taxableAmount: new Decimal("99999.0000"),
        totalAmount: new Decimal("99999.0000"),
        amountPaid: new Decimal("0.0000"),
        balanceDue: new Decimal("99999.0000"),
      },
    });
    invBId = invB.id;
    createdInvoiceIds.push(invBId);
  });

  after(async () => {
    if (createdInvoiceIds.length > 0) {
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

    await prisma.customer.deleteMany({
      where: { id: { in: [customerA1Id, customerA2Id, customerBId] } },
    });

    await closeServer();
    await fixtures.cleanup();
  });

  async function getJson(
    path: string,
    options?: { token?: string; orgId?: string },
  ) {
    const headers: Record<string, string> = {};
    if (options?.token) {
      headers.authorization = `Bearer ${options.token}`;
    }
    if (options?.orgId) {
      headers[ORGANIZATION_ID_HEADER] = options.orgId;
    }

    const res = await fetch(`${apiBase}${path}`, { headers });
    const json = (await res.json()) as Record<string, unknown>;
    return { status: res.status, json };
  }

  it("lists invoices with pagination, search, filters, overdue filter, and sorting", async () => {
    // 1. Default list for orgA (4 invoices, excludes orgB)
    const all = await getJson("/invoices?page=1&limit=2&sortBy=totalAmount&sortOrder=desc", {
      token: fixtures.actors.viewerA.accessToken,
      orgId: fixtures.orgA.id,
    });
    assert.equal(all.status, 200);
    const items = all.json.data as Array<Record<string, unknown>>;
    const pagination = all.json.pagination as Record<string, number>;
    assert.equal(items.length, 2);
    assert.equal(pagination.total, 4);
    assert.equal(pagination.totalPages, 2);
    assert.equal(items[0]!.id, invIssuedOverdueAId); // 11800 highest

    // 2. Search by invoiceNumber
    const byNum = await getJson("/invoices?search=INV-93-0002", {
      token: fixtures.actors.viewerA.accessToken,
      orgId: fixtures.orgA.id,
    });
    assert.equal(byNum.status, 200);
    assert.equal((byNum.json.data as Array<unknown>).length, 1);
    assert.equal((byNum.json.data as Array<Record<string, unknown>>)[0]!.id, invPartialUsdAId);

    // 3. Search by customer name & customerCode
    const byCustName = await getJson("/invoices?search=Orion", {
      token: fixtures.actors.viewerA.accessToken,
      orgId: fixtures.orgA.id,
    });
    assert.equal(byCustName.status, 200);
    assert.equal((byCustName.json.data as Array<unknown>).length, 2);

    const byCustCode = await getJson("/invoices?search=CUST-93-A2", {
      token: fixtures.actors.viewerA.accessToken,
      orgId: fixtures.orgA.id,
    });
    assert.equal(byCustCode.status, 200);
    assert.equal((byCustCode.json.data as Array<unknown>).length, 2);

    // 4. Filter by status, currency, customerId, date range, amount range, overdue
    const byOverdue = await getJson("/invoices?overdue=true", {
      token: fixtures.actors.viewerA.accessToken,
      orgId: fixtures.orgA.id,
    });
    assert.equal(byOverdue.status, 200);
    const overdueItems = byOverdue.json.data as Array<Record<string, unknown>>;
    assert.equal(overdueItems.length, 1);
    assert.equal(overdueItems[0]!.id, invIssuedOverdueAId);
    assert.equal(overdueItems[0]!.isOverdue, true);

    const byCurrencyAndRange = await getJson(
      "/invoices?currency=INR&minAmount=4000&maxAmount=12000",
      {
        token: fixtures.actors.viewerA.accessToken,
        orgId: fixtures.orgA.id,
      },
    );
    assert.equal(byCurrencyAndRange.status, 200);
    assert.equal((byCurrencyAndRange.json.data as Array<unknown>).length, 2);

    const byIssueDate = await getJson(
      "/invoices?issueDateFrom=2026-12-01&issueDateTo=2026-12-31",
      {
        token: fixtures.actors.viewerA.accessToken,
        orgId: fixtures.orgA.id,
      },
    );
    assert.equal(byIssueDate.status, 200);
    assert.equal((byIssueDate.json.data as Array<unknown>).length, 2);

    // 5. Empty result for unused currency
    const empty = await getJson("/invoices?currency=EUR", {
      token: fixtures.actors.viewerA.accessToken,
      orgId: fixtures.orgA.id,
    });
    assert.equal(empty.status, 200);
    assert.equal((empty.json.data as Array<unknown>).length, 0);
  });

  it("rejects invalid query parameters, excessive limit, and invalid sort fields", async () => {
    const overLimit = await getJson("/invoices?limit=101", {
      token: fixtures.actors.viewerA.accessToken,
      orgId: fixtures.orgA.id,
    });
    assert.equal(overLimit.status, 400);

    const badSort = await getJson("/invoices?sortBy=nonExistentField", {
      token: fixtures.actors.viewerA.accessToken,
      orgId: fixtures.orgA.id,
    });
    assert.equal(badSort.status, 400);

    const badDateRange = await getJson(
      "/invoices?issueDateFrom=2026-12-31&issueDateTo=2026-01-01",
      {
        token: fixtures.actors.viewerA.accessToken,
        orgId: fixtures.orgA.id,
      },
    );
    assert.equal(badDateRange.status, 400);

    const badAmountRange = await getJson("/invoices?minAmount=500&maxAmount=100", {
      token: fixtures.actors.viewerA.accessToken,
      orgId: fixtures.orgA.id,
    });
    assert.equal(badAmountRange.status, 400);
  });

  it("retrieves invoice details with items, taxes, discounts, and snapshots, and isolates tenants", async () => {
    const details = await getJson(`/invoices/${invIssuedOverdueAId}`, {
      token: fixtures.actors.viewerA.accessToken,
      orgId: fixtures.orgA.id,
    });
    assert.equal(details.status, 200);
    const data = details.json.data as Record<string, unknown>;
    assert.equal(data.id, invIssuedOverdueAId);
    assert.equal(data.invoiceNumber, "INV-93-0001");
    assert.equal(data.isOverdue, true);
    assert.equal(data.totalAmount, "11800.0000");
    assert.equal((data.items as Array<unknown>).length, 1);
    assert.equal((data.discounts as Array<unknown>).length, 1);
    assert.equal((data.customerSnapshot as Record<string, unknown>).displayName, "Orion Fintech Pvt Ltd");

    // Cross-tenant invoice -> 404
    const crossTenant = await getJson(`/invoices/${invBId}`, {
      token: fixtures.actors.viewerA.accessToken,
      orgId: fixtures.orgA.id,
    });
    assert.equal(crossTenant.status, 404);

    // Non-existent UUID -> 404
    const notFound = await getJson(`/invoices/${randomUUID()}`, {
      token: fixtures.actors.viewerA.accessToken,
      orgId: fixtures.orgA.id,
    });
    assert.equal(notFound.status, 404);
  });

  it("computes multi-currency invoice summary excluding drafts from revenue totals", async () => {
    const summary = await getJson("/invoices/summary", {
      token: fixtures.actors.viewerA.accessToken,
      orgId: fixtures.orgA.id,
    });
    assert.equal(summary.status, 200);

    const data = summary.json.data as {
      counts: Record<string, number>;
      totalsByCurrency: Array<Record<string, unknown>>;
    };

    assert.equal(data.counts.total, 4);
    assert.equal(data.counts.draft, 1);
    assert.equal(data.counts.issued, 1);
    assert.equal(data.counts.partiallyPaid, 1);
    assert.equal(data.counts.paid, 1);
    assert.equal(data.counts.overdue, 1);

    // INR: 11800 (ISSUED) + 3000 (PAID) = 14800 invoiced (excludes 5000 DRAFT!), 3000 paid, 11800 outstanding
    // USD: 2000 (PARTIALLY_PAID), 500 paid, 1500 outstanding
    assert.equal(data.totalsByCurrency.length, 2);
    const inr = data.totalsByCurrency.find((t) => t.currency === "INR");
    const usd = data.totalsByCurrency.find((t) => t.currency === "USD");

    assert.ok(inr);
    assert.equal(inr.invoiceCount, 2);
    assert.equal(inr.totalInvoicedAmount, "14800.0000");
    assert.equal(inr.totalPaidAmount, "3000.0000");
    assert.equal(inr.totalOutstandingAmount, "11800.0000");

    assert.ok(usd);
    assert.equal(usd.invoiceCount, 1);
    assert.equal(usd.totalInvoicedAmount, "2000.0000");
    assert.equal(usd.totalPaidAmount, "500.0000");
    assert.equal(usd.totalOutstandingAmount, "1500.0000");

    // Empty summary for unused currency
    const emptySummary = await getJson("/invoices/summary?currency=EUR", {
      token: fixtures.actors.viewerA.accessToken,
      orgId: fixtures.orgA.id,
    });
    assert.equal(emptySummary.status, 200);
    const emptyData = emptySummary.json.data as {
      counts: Record<string, number>;
      totalsByCurrency: Array<unknown>;
    };
    assert.equal(emptyData.counts.total, 0);
    assert.equal(emptyData.totalsByCurrency.length, 0);
  });

  it("enforces authentication and cross-organization isolation", async () => {
    const unauth = await getJson("/invoices", { orgId: fixtures.orgA.id });
    assert.equal(unauth.status, 401);

    const crossOrgList = await getJson("/invoices", {
      token: fixtures.actors.viewerA.accessToken,
      orgId: fixtures.orgB.id,
    });
    assert.equal(crossOrgList.status, 403);

    const crossOrgSummary = await getJson("/invoices/summary", {
      token: fixtures.actors.viewerA.accessToken,
      orgId: fixtures.orgB.id,
    });
    assert.equal(crossOrgSummary.status, 403);
  });
});
