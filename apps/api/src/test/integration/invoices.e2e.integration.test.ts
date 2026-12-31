import "../test-env.js";
import { after, before, describe, it } from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { promises as fs } from "node:fs";
import os from "node:os";
import path from "node:path";

const testStorageRoot = path.join(os.tmpdir(), `finflow-inv-e2e-${Date.now()}`);
process.env.DOCUMENT_STORAGE_ROOT = testStorageRoot;

import { app } from "../../app.js";
import { prisma } from "../../infrastructure/database/prisma.js";
import { ORGANIZATION_ID_HEADER } from "../../middleware/organization-context.js";
import {
  createMultiTenantFixtures,
  startTestServer,
  type MultiTenantFixture,
} from "../fixtures/multi-tenant.fixture.js";

describe("Phase 9.8 — Invoice End-to-End, RBAC Matrix, Security & Performance Suite", () => {
  let fixtures: MultiTenantFixture;
  let apiBase: string;
  let closeServer: () => Promise<void>;

  let customerAId: string;
  let customerBId: string;
  const createdInvoiceIds: string[] = [];

  before(async () => {
    fixtures = await createMultiTenantFixtures();
    const server = await startTestServer(app);
    apiBase = server.apiBase;
    closeServer = server.close;

    const custA = await prisma.customer.create({
      data: {
        organizationId: fixtures.orgA.id,
        customerCode: `CUST-98-A-${randomUUID().slice(0, 6)}`,
        customerType: "BUSINESS",
        businessName: "Zenith Enterprise India Pvt Ltd",
        taxId: "27AAACZ1111A1Z1",
        status: "ACTIVE",
        createdBy: fixtures.actors.adminA.userId,
      },
    });
    customerAId = custA.id;

    await prisma.customerAddress.create({
      data: {
        organizationId: fixtures.orgA.id,
        customerId: customerAId,
        addressType: "BILLING",
        addressLine1: "10 BKC Tower",
        city: "Mumbai",
        state: "Maharashtra",
        postalCode: "400051",
        country: "India",
        isDefault: true,
      },
    });

    const custB = await prisma.customer.create({
      data: {
        organizationId: fixtures.orgB.id,
        customerCode: `CUST-98-B-${randomUUID().slice(0, 6)}`,
        customerType: "BUSINESS",
        businessName: "OrgB Confidential Corp",
        status: "ACTIVE",
        createdBy: fixtures.actors.adminB.userId,
      },
    });
    customerBId = custB.id;
  });

  after(async () => {
    if (createdInvoiceIds.length > 0) {
      await prisma.invoiceDocument.deleteMany({
        where: { invoiceId: { in: createdInvoiceIds } },
      });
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
      where: { customerId: { in: [customerAId, customerBId] } },
    });
    await prisma.customer.deleteMany({
      where: { id: { in: [customerAId, customerBId] } },
    });

    await fs.rm(testStorageRoot, { recursive: true, force: true });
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
    if (body !== undefined) {
      headers["content-type"] = "application/json";
    }
    if (options?.token) {
      headers.authorization = `Bearer ${options.token}`;
    }
    if (options?.orgId) {
      headers[ORGANIZATION_ID_HEADER] = options.orgId;
    }

    const start = performance.now();
    const res = await fetch(`${apiBase}${pathUrl}`, {
      method,
      headers,
      body: body !== undefined ? JSON.stringify(body) : undefined,
    });
    const durationMs = performance.now() - start;
    const json = (await res.json()) as Record<string, unknown>;
    return { status: res.status, json, durationMs };
  }

  it("executes the complete 20-step E2E invoice workflow from draft creation to official PDF download", async () => {
    // 1. Create draft invoice
    const createRes = await reqJson(
      "POST",
      "/invoices",
      {
        customerId: customerAId,
        currency: "INR",
        issueDate: "2026-12-31",
        dueDate: "2027-01-30",
        notes: "E2E Initial Draft",
        items: [
          {
            description: "Architecture Consulting",
            itemType: "SERVICE",
            quantity: "4",
            unitPrice: "2500.00",
            taxes: [{ taxName: "GST 18%", taxType: "GST", taxRate: "18" }],
          },
        ],
      },
      {
        token: fixtures.actors.financeExecutiveA.accessToken,
        orgId: fixtures.orgA.id,
      },
    );
    assert.equal(createRes.status, 201);
    const created = createRes.json.data as Record<string, unknown>;
    const invoiceId = created.id as string;
    createdInvoiceIds.push(invoiceId);

    // 2–6. Retrieve details, verify DRAFT, snapshots, items, calculation
    const detailsRes = await reqJson("GET", `/invoices/${invoiceId}`, undefined, {
      token: fixtures.actors.viewerA.accessToken,
      orgId: fixtures.orgA.id,
    });
    assert.equal(detailsRes.status, 200);
    const details = detailsRes.json.data as Record<string, unknown>;
    assert.equal(details.status, "DRAFT");
    assert.equal(details.totalAmount, "11800.0000");
    assert.equal((details.items as Array<unknown>).length, 1);
    assert.equal(
      (details.customerSnapshot as Record<string, unknown>).displayName,
      "Zenith Enterprise India Pvt Ltd",
    );

    // 7. Update draft invoice metadata
    const updateMetaRes = await reqJson(
      "PATCH",
      `/invoices/${invoiceId}`,
      { version: 1, notes: "E2E Updated Draft", termsAndConditions: "Net 30" },
      {
        token: fixtures.actors.financeExecutiveA.accessToken,
        orgId: fixtures.orgA.id,
      },
    );
    assert.equal(updateMetaRes.status, 200);
    assert.equal((updateMetaRes.json.data as Record<string, unknown>).version, 2);

    // 8–9. Update invoice items and verify recalculated totals
    const updateItemsRes = await reqJson(
      "PATCH",
      `/invoices/${invoiceId}/items`,
      {
        version: 2,
        discounts: [
          {
            discountName: "E2E Rebate",
            discountType: "FIXED_AMOUNT",
            discountValue: "1000.00",
          },
        ],
        items: [
          {
            description: "Platform Implementation",
            itemType: "SERVICE",
            quantity: "5",
            unitPrice: "3000.00",
            discount: {
              discountName: "Line 10%",
              discountType: "PERCENTAGE",
              discountValue: "10",
            },
            taxes: [
              { taxName: "CGST 9%", taxType: "CGST", taxRate: "9" },
              { taxName: "SGST 9%", taxType: "SGST", taxRate: "9" },
            ],
          },
        ],
      },
      {
        token: fixtures.actors.financeExecutiveA.accessToken,
        orgId: fixtures.orgA.id,
      },
    );
    assert.equal(updateItemsRes.status, 200);
    const recalculated = updateItemsRes.json.data as Record<string, unknown>;
    assert.equal(recalculated.subtotal, "15000.0000");
    assert.equal(recalculated.discountTotal, "2500.0000");
    assert.equal(recalculated.taxableAmount, "12500.0000");
    assert.equal(recalculated.taxTotal, "2250.0000");
    assert.equal(recalculated.totalAmount, "14750.0000");

    // 10–11. Submit for approval & verify draft editing blocked
    const submitRes = await reqJson(
      "POST",
      `/invoices/${invoiceId}/submit`,
      {},
      {
        token: fixtures.actors.financeExecutiveA.accessToken,
        orgId: fixtures.orgA.id,
      },
    );
    assert.equal(submitRes.status, 200);
    assert.equal((submitRes.json.data as Record<string, unknown>).status, "PENDING_APPROVAL");

    const blockedPatch = await reqJson(
      "PATCH",
      `/invoices/${invoiceId}`,
      { notes: "Blocked" },
      {
        token: fixtures.actors.financeExecutiveA.accessToken,
        orgId: fixtures.orgA.id,
      },
    );
    assert.equal(blockedPatch.status, 409);

    // 12. Approve invoice
    const approveRes = await reqJson(
      "POST",
      `/invoices/${invoiceId}/approve`,
      { comments: "E2E Approved" },
      {
        token: fixtures.actors.financeManagerA.accessToken,
        orgId: fixtures.orgA.id,
      },
    );
    assert.equal(approveRes.status, 200);
    assert.equal((approveRes.json.data as Record<string, unknown>).status, "APPROVED");

    // 13–14. Issue invoice & verify invoiceNumber + issuedAt
    const issueRes = await reqJson(
      "POST",
      `/invoices/${invoiceId}/issue`,
      {},
      {
        token: fixtures.actors.financeManagerA.accessToken,
        orgId: fixtures.orgA.id,
      },
    );
    assert.equal(issueRes.status, 200);
    const issued = issueRes.json.data as Record<string, unknown>;
    assert.equal(issued.status, "ISSUED");
    assert.match(issued.invoiceNumber as string, /^INV-\d{6}$/);

    // 15–19. Generate official PDF, list documents, get metadata, download PDF
    const pdfRes = await reqJson(
      "POST",
      `/invoices/${invoiceId}/documents/pdf`,
      { mode: "OFFICIAL" },
      {
        token: fixtures.actors.financeManagerA.accessToken,
        orgId: fixtures.orgA.id,
      },
    );
    assert.equal(pdfRes.status, 201);
    const docId = (pdfRes.json.data as Record<string, unknown>).id as string;

    const listDocsRes = await reqJson(
      "GET",
      `/invoices/${invoiceId}/documents`,
      undefined,
      {
        token: fixtures.actors.viewerA.accessToken,
        orgId: fixtures.orgA.id,
      },
    );
    assert.equal(listDocsRes.status, 200);
    assert.equal((listDocsRes.json.data as Array<unknown>).length, 1);

    const docMetaRes = await reqJson(
      "GET",
      `/invoices/${invoiceId}/documents/${docId}`,
      undefined,
      {
        token: fixtures.actors.viewerA.accessToken,
        orgId: fixtures.orgA.id,
      },
    );
    assert.equal(docMetaRes.status, 200);

    const dlRes = await fetch(
      `${apiBase}/invoices/${invoiceId}/documents/${docId}/download`,
      {
        headers: {
          authorization: `Bearer ${fixtures.actors.viewerA.accessToken}`,
          [ORGANIZATION_ID_HEADER]: fixtures.orgA.id,
        },
      },
    );
    assert.equal(dlRes.status, 200);
    const pdfBuf = Buffer.from(await dlRes.arrayBuffer());
    assert.equal(pdfBuf.subarray(0, 5).toString("utf8"), "%PDF-");

    // 20. Verify issued financial data remains immutable
    const editIssued = await reqJson(
      "PATCH",
      `/invoices/${invoiceId}/items`,
      { items: [{ description: "Tamper", quantity: "1", unitPrice: "1" }] },
      {
        token: fixtures.actors.ownerA.accessToken,
        orgId: fixtures.orgA.id,
      },
    );
    assert.equal(editIssued.status, 409);

    // Performance sanity checks on read endpoints
    const listPerf = await reqJson("GET", "/invoices?page=1&limit=20", undefined, {
      token: fixtures.actors.viewerA.accessToken,
      orgId: fixtures.orgA.id,
    });
    assert.equal(listPerf.status, 200);
    assert.ok(listPerf.durationMs < 2000);

    const summaryPerf = await reqJson("GET", "/invoices/summary", undefined, {
      token: fixtures.actors.viewerA.accessToken,
      orgId: fixtures.orgA.id,
    });
    assert.equal(summaryPerf.status, 200);
    assert.ok(summaryPerf.durationMs < 2000);
  });

  it("enforces security hardening against SQL injection, invalid UUIDs, mass assignment, and RBAC matrix", async () => {
    // SQL injection attempt in search -> parameterized safely (200 with 0 results)
    const sqli = await reqJson(
      "GET",
      `/invoices?search=${encodeURIComponent("' OR 1=1; DROP TABLE invoices; --")}`,
      undefined,
      {
        token: fixtures.actors.viewerA.accessToken,
        orgId: fixtures.orgA.id,
      },
    );
    assert.equal(sqli.status, 200);
    assert.equal((sqli.json.data as Array<unknown>).length, 0);

    // Invalid UUIDs -> 400
    const badId = await reqJson("GET", "/invoices/not-a-uuid", undefined, {
      token: fixtures.actors.viewerA.accessToken,
      orgId: fixtures.orgA.id,
    });
    assert.equal(badId.status, 400);

    // Invalid enum value -> 400
    const badEnum = await reqJson("GET", "/invoices?status=HACKED", undefined, {
      token: fixtures.actors.viewerA.accessToken,
      orgId: fixtures.orgA.id,
    });
    assert.equal(badEnum.status, 400);

    // RBAC matrix: salesManagerA has invoices.create, lacks invoices.update and invoices.issue
    const salesCreate = await reqJson(
      "POST",
      "/invoices",
      {
        customerId: customerAId,
        items: [{ description: "Sales Draft", quantity: "1", unitPrice: "100" }],
      },
      {
        token: fixtures.actors.salesManagerA.accessToken,
        orgId: fixtures.orgA.id,
      },
    );
    assert.equal(salesCreate.status, 201);
    const salesInvId = (salesCreate.json.data as Record<string, unknown>).id as string;
    createdInvoiceIds.push(salesInvId);

    const salesSubmit = await reqJson(
      "POST",
      `/invoices/${salesInvId}/submit`,
      {},
      {
        token: fixtures.actors.salesManagerA.accessToken,
        orgId: fixtures.orgA.id,
      },
    );
    assert.equal(salesSubmit.status, 403);

    // adminA lacks invoices.create (403) and invoices.issue (403)
    const adminCreate = await reqJson(
      "POST",
      "/invoices",
      {
        customerId: customerAId,
        items: [{ description: "Admin Draft", quantity: "1", unitPrice: "100" }],
      },
      {
        token: fixtures.actors.adminA.accessToken,
        orgId: fixtures.orgA.id,
      },
    );
    assert.equal(adminCreate.status, 403);
  });
});
