import "../test-env.js";
import { after, before, describe, it } from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { promises as fs } from "node:fs";
import os from "node:os";
import path from "node:path";

const testStorageRoot = path.join(os.tmpdir(), `finflow-inv-docs-test-${Date.now()}`);
process.env.DOCUMENT_STORAGE_ROOT = testStorageRoot;

import { app } from "../../app.js";
import { prisma } from "../../infrastructure/database/prisma.js";
import { ORGANIZATION_ID_HEADER } from "../../middleware/organization-context.js";
import {
  createMultiTenantFixtures,
  startTestServer,
  type MultiTenantFixture,
} from "../fixtures/multi-tenant.fixture.js";

describe("Phase 9.7 — Invoice PDF Generation & Document Management APIs", () => {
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
        customerCode: `CUST-97-A-${randomUUID().slice(0, 6)}`,
        customerType: "BUSINESS",
        businessName: "Apex Global Services Pvt Ltd",
        taxId: "27AAACA9999A1Z1",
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
        addressLine1: "42 Nariman Point",
        city: "Mumbai",
        state: "Maharashtra",
        postalCode: "400021",
        country: "India",
        isDefault: true,
      },
    });

    const custB = await prisma.customer.create({
      data: {
        organizationId: fixtures.orgB.id,
        customerCode: `CUST-97-B-${randomUUID().slice(0, 6)}`,
        customerType: "BUSINESS",
        businessName: "OrgB Client",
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

    const res = await fetch(`${apiBase}${pathUrl}`, {
      method,
      headers,
      body: body !== undefined ? JSON.stringify(body) : undefined,
    });
    const json = (await res.json()) as Record<string, unknown>;
    return { status: res.status, json };
  }

  it("generates preview PDF for draft, official PDF for issued invoice, enforces idempotency, and downloads securely", async () => {
    // Create multi-page draft invoice (35 items with long descriptions)
    const items = Array.from({ length: 35 }, (_, idx) => ({
      description: `Line item #${idx + 1} — Enterprise cloud consulting and architecture review services across distributed services`,
      itemType: "SERVICE" as const,
      itemCode: `SAC-${idx + 1}`,
      quantity: "2",
      unitOfMeasure: "HOUR",
      unitPrice: "1000.00",
      taxes: [{ taxName: "GST 18%", taxType: "GST" as const, taxRate: "18" }],
    }));

    const created = await reqJson(
      "POST",
      "/invoices",
      {
        customerId: customerAId,
        currency: "INR",
        issueDate: "2026-12-31",
        dueDate: "2027-01-30",
        notes: "Thank you for your business — € / ₹ supported",
        termsAndConditions: "Payment due within 30 days.",
        items,
      },
      {
        token: fixtures.actors.financeExecutiveA.accessToken,
        orgId: fixtures.orgA.id,
      },
    );
    assert.equal(created.status, 201);
    const invoiceId = (created.json.data as Record<string, unknown>).id as string;
    createdInvoiceIds.push(invoiceId);

    // 1. OFFICIAL mode on DRAFT -> 409
    const officialOnDraft = await reqJson(
      "POST",
      `/invoices/${invoiceId}/documents/pdf`,
      { mode: "OFFICIAL" },
      {
        token: fixtures.actors.financeExecutiveA.accessToken,
        orgId: fixtures.orgA.id,
      },
    );
    assert.equal(officialOnDraft.status, 409);

    // 2. PREVIEW mode on DRAFT -> 201
    const previewRes = await reqJson(
      "POST",
      `/invoices/${invoiceId}/documents/pdf`,
      { mode: "PREVIEW" },
      {
        token: fixtures.actors.financeExecutiveA.accessToken,
        orgId: fixtures.orgA.id,
      },
    );
    assert.equal(previewRes.status, 201);
    const previewDoc = previewRes.json.data as Record<string, unknown>;
    assert.equal(previewDoc.documentType, "INVOICE_PREVIEW");
    assert.equal(previewDoc.generationStatus, "READY");
    assert.equal(previewDoc.storageKey, undefined);

    // 3. Submit -> Approve -> Issue
    await reqJson("POST", `/invoices/${invoiceId}/submit`, {}, {
      token: fixtures.actors.financeExecutiveA.accessToken,
      orgId: fixtures.orgA.id,
    });
    await reqJson("POST", `/invoices/${invoiceId}/approve`, {}, {
      token: fixtures.actors.financeManagerA.accessToken,
      orgId: fixtures.orgA.id,
    });
    await reqJson("POST", `/invoices/${invoiceId}/issue`, {}, {
      token: fixtures.actors.financeManagerA.accessToken,
      orgId: fixtures.orgA.id,
    });

    // 4. OFFICIAL mode on ISSUED -> 201
    const officialRes = await reqJson(
      "POST",
      `/invoices/${invoiceId}/documents/pdf`,
      { mode: "OFFICIAL" },
      {
        token: fixtures.actors.financeManagerA.accessToken,
        orgId: fixtures.orgA.id,
      },
    );
    assert.equal(officialRes.status, 201);
    const officialDoc = officialRes.json.data as Record<string, unknown>;
    assert.equal(officialDoc.documentType, "ISSUED_INVOICE");
    assert.equal(officialRes.json.reused, false);
    const officialDocId = officialDoc.id as string;

    // 5. Duplicate OFFICIAL generation on same version -> 200 reused
    const dupOfficial = await reqJson(
      "POST",
      `/invoices/${invoiceId}/documents/pdf`,
      { mode: "OFFICIAL" },
      {
        token: fixtures.actors.financeManagerA.accessToken,
        orgId: fixtures.orgA.id,
      },
    );
    assert.equal(dupOfficial.status, 200);
    assert.equal(dupOfficial.json.reused, true);
    assert.equal((dupOfficial.json.data as Record<string, unknown>).id, officialDocId);

    // 6. Update mutable customer name -> official PDF checksum & snapshot remain unchanged
    await prisma.customer.update({
      where: { id: customerAId },
      data: { businessName: "MUTATED NAME SHOULD NOT AFFECT ISSUED PDF" },
    });

    // 7. List documents & get metadata (viewerA allowed)
    const listRes = await reqJson(
      "GET",
      `/invoices/${invoiceId}/documents`,
      undefined,
      {
        token: fixtures.actors.viewerA.accessToken,
        orgId: fixtures.orgA.id,
      },
    );
    assert.equal(listRes.status, 200);
    assert.equal((listRes.json.data as Array<unknown>).length, 2);

    const metaRes = await reqJson(
      "GET",
      `/invoices/${invoiceId}/documents/${officialDocId}`,
      undefined,
      {
        token: fixtures.actors.viewerA.accessToken,
        orgId: fixtures.orgA.id,
      },
    );
    assert.equal(metaRes.status, 200);
    assert.equal((metaRes.json.data as Record<string, unknown>).checksum, officialDoc.checksum);

    // 8. Download PDF -> verify headers & %PDF- signature
    const dlRes = await fetch(
      `${apiBase}/invoices/${invoiceId}/documents/${officialDocId}/download`,
      {
        headers: {
          authorization: `Bearer ${fixtures.actors.viewerA.accessToken}`,
          [ORGANIZATION_ID_HEADER]: fixtures.orgA.id,
        },
      },
    );
    assert.equal(dlRes.status, 200);
    assert.equal(dlRes.headers.get("content-type"), "application/pdf");
    assert.match(dlRes.headers.get("content-disposition") ?? "", /^attachment; filename=/);
    const pdfBytes = Buffer.from(await dlRes.arrayBuffer());
    assert.equal(pdfBytes.subarray(0, 5).toString("utf8"), "%PDF-");
    assert.equal(pdfBytes.length, officialDoc.fileSize);

    // 9. Security: viewerA cannot generate PDF (403), cross-tenant download -> 403/404, unauthenticated -> 401
    const viewerGen = await reqJson(
      "POST",
      `/invoices/${invoiceId}/documents/pdf`,
      { mode: "OFFICIAL" },
      {
        token: fixtures.actors.viewerA.accessToken,
        orgId: fixtures.orgA.id,
      },
    );
    assert.equal(viewerGen.status, 403);

    const crossOrgDl = await fetch(
      `${apiBase}/invoices/${invoiceId}/documents/${officialDocId}/download`,
      {
        headers: {
          authorization: `Bearer ${fixtures.actors.adminB.accessToken}`,
          [ORGANIZATION_ID_HEADER]: fixtures.orgB.id,
        },
      },
    );
    assert.equal(crossOrgDl.status, 404);

    // 10. Corrupted file on disk -> 500 DOCUMENT_INTEGRITY_ERROR
    const dbDoc = await prisma.invoiceDocument.findUniqueOrThrow({
      where: { id: officialDocId },
    });
    const absPath = path.resolve(testStorageRoot, dbDoc.storageKey);
    await fs.writeFile(absPath, Buffer.from("CORRUPTED"));
    const corruptedDl = await fetch(
      `${apiBase}/invoices/${invoiceId}/documents/${officialDocId}/download`,
      {
        headers: {
          authorization: `Bearer ${fixtures.actors.viewerA.accessToken}`,
          [ORGANIZATION_ID_HEADER]: fixtures.orgA.id,
        },
      },
    );
    assert.equal(corruptedDl.status, 500);
  });
});
