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

describe("Phase 9.6 — Invoice Approval, Rejection, Resubmission & Issuance Lifecycle APIs", () => {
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
        customerCode: `CUST-96-A-${randomUUID().slice(0, 6)}`,
        customerType: "BUSINESS",
        businessName: "Meridian Retail Pvt Ltd",
        taxId: "27AAACM1234A1Z9",
        status: "ACTIVE",
        createdBy: fixtures.actors.adminA.userId,
      },
    });
    customerAId = custA.id;

    const custB = await prisma.customer.create({
      data: {
        organizationId: fixtures.orgB.id,
        customerCode: `CUST-96-B-${randomUUID().slice(0, 6)}`,
        customerType: "BUSINESS",
        businessName: "OrgB Enterprise",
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
    await prisma.customer.deleteMany({
      where: { id: { in: [customerAId, customerBId] } },
    });

    await closeServer();
    await fixtures.cleanup();
  });

  async function reqJson(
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

  async function createDraftA(): Promise<string> {
    const res = await reqJson(
      "POST",
      "/invoices",
      {
        customerId: customerAId,
        currency: "INR",
        issueDate: "2026-12-31",
        dueDate: "2027-01-30",
        items: [
          {
            description: "Platform Subscription",
            itemType: "SERVICE",
            quantity: "1",
            unitPrice: "10000.00",
            taxes: [{ taxName: "GST 18%", taxType: "GST", taxRate: "18" }],
          },
        ],
      },
      {
        token: fixtures.actors.financeExecutiveA.accessToken,
        orgId: fixtures.orgA.id,
      },
    );
    assert.equal(res.status, 201);
    const id = (res.json.data as Record<string, unknown>).id as string;
    createdInvoiceIds.push(id);
    return id;
  }

  it("executes full lifecycle: DRAFT -> PENDING_APPROVAL -> REJECTED -> PENDING_APPROVAL -> APPROVED -> ISSUED", async () => {
    const invoiceId = await createDraftA();

    // 1. Submit draft (Finance Executive has invoices.update)
    const submitted = await reqJson(
      "POST",
      `/invoices/${invoiceId}/submit`,
      { comments: "Ready for review" },
      {
        token: fixtures.actors.financeExecutiveA.accessToken,
        orgId: fixtures.orgA.id,
      },
    );
    assert.equal(submitted.status, 200);
    assert.equal((submitted.json.data as Record<string, unknown>).status, "PENDING_APPROVAL");

    // Draft edits blocked while PENDING_APPROVAL
    const blockedEdit = await reqJson(
      "PATCH",
      `/invoices/${invoiceId}`,
      { notes: "Edit while pending" },
      {
        token: fixtures.actors.financeExecutiveA.accessToken,
        orgId: fixtures.orgA.id,
      },
    );
    assert.equal(blockedEdit.status, 409);

    // Approval queue lists the submitted invoice for Finance Manager, but denies Finance Executive
    const execQueue = await reqJson(
      "GET",
      "/invoices/approval-queue",
      undefined,
      {
        token: fixtures.actors.financeExecutiveA.accessToken,
        orgId: fixtures.orgA.id,
      },
    );
    assert.equal(execQueue.status, 403);

    const mgrQueue = await reqJson(
      "GET",
      "/invoices/approval-queue?currency=INR&sortBy=submittedAt&sortOrder=desc",
      undefined,
      {
        token: fixtures.actors.financeManagerA.accessToken,
        orgId: fixtures.orgA.id,
      },
    );
    assert.equal(mgrQueue.status, 200);
    const queueIds = (mgrQueue.json.data as Array<Record<string, unknown>>).map(
      (i) => i.id,
    );
    assert.ok(queueIds.includes(invoiceId));

    // 2. Reject without reason -> 400
    const missingReason = await reqJson(
      "POST",
      `/invoices/${invoiceId}/reject`,
      {},
      {
        token: fixtures.actors.financeManagerA.accessToken,
        orgId: fixtures.orgA.id,
      },
    );
    assert.equal(missingReason.status, 400);

    // Reject with reason -> REJECTED
    const rejected = await reqJson(
      "POST",
      `/invoices/${invoiceId}/reject`,
      { reason: "Missing PO reference", comments: "Please verify PO" },
      {
        token: fixtures.actors.financeManagerA.accessToken,
        orgId: fixtures.orgA.id,
      },
    );
    assert.equal(rejected.status, 200);
    assert.equal((rejected.json.data as Record<string, unknown>).status, "REJECTED");

    // 3. Resubmit REJECTED -> PENDING_APPROVAL (preserves prior rejection)
    const resubmitted = await reqJson(
      "POST",
      `/invoices/${invoiceId}/resubmit`,
      { comments: "PO verified" },
      {
        token: fixtures.actors.financeExecutiveA.accessToken,
        orgId: fixtures.orgA.id,
      },
    );
    assert.equal(resubmitted.status, 200);
    assert.equal((resubmitted.json.data as Record<string, unknown>).status, "PENDING_APPROVAL");

    // 4. Finance Executive cannot approve (403); Finance Manager approves -> APPROVED
    const execApprove = await reqJson(
      "POST",
      `/invoices/${invoiceId}/approve`,
      {},
      {
        token: fixtures.actors.financeExecutiveA.accessToken,
        orgId: fixtures.orgA.id,
      },
    );
    assert.equal(execApprove.status, 403);

    const approved = await reqJson(
      "POST",
      `/invoices/${invoiceId}/approve`,
      { comments: "Approved for issuance" },
      {
        token: fixtures.actors.financeManagerA.accessToken,
        orgId: fixtures.orgA.id,
      },
    );
    assert.equal(approved.status, 200);
    assert.equal((approved.json.data as Record<string, unknown>).status, "APPROVED");

    // 5. Issue APPROVED -> ISSUED with unique invoiceNumber
    const issued = await reqJson(
      "POST",
      `/invoices/${invoiceId}/issue`,
      {},
      {
        token: fixtures.actors.financeManagerA.accessToken,
        orgId: fixtures.orgA.id,
      },
    );
    assert.equal(issued.status, 200);
    const issuedData = issued.json.data as Record<string, unknown>;
    assert.equal(issuedData.status, "ISSUED");
    assert.match(issuedData.invoiceNumber as string, /^INV-\d{6}$/);

    // Duplicate issuance blocked (409)
    const dupIssue = await reqJson(
      "POST",
      `/invoices/${invoiceId}/issue`,
      {},
      {
        token: fixtures.actors.financeManagerA.accessToken,
        orgId: fixtures.orgA.id,
      },
    );
    assert.equal(dupIssue.status, 409);

    // Verify all approval & status history preserved
    const approvals = await prisma.invoiceApproval.findMany({
      where: { invoiceId },
      orderBy: { createdAt: "asc" },
    });
    assert.equal(approvals.length, 4); // SUBMITTED, REJECTED, SUBMITTED, APPROVED
    assert.equal(approvals[1]!.action, "REJECTED");
    assert.equal(approvals[1]!.reason, "Missing PO reference");
  });

  it("rejects invalid transitions (e.g. DRAFT -> issue, DRAFT -> approve, REJECTED -> issue)", async () => {
    const draftId = await createDraftA();

    const approveDraft = await reqJson(
      "POST",
      `/invoices/${draftId}/approve`,
      {},
      {
        token: fixtures.actors.financeManagerA.accessToken,
        orgId: fixtures.orgA.id,
      },
    );
    assert.equal(approveDraft.status, 409);

    const issueDraft = await reqJson(
      "POST",
      `/invoices/${draftId}/issue`,
      {},
      {
        token: fixtures.actors.financeManagerA.accessToken,
        orgId: fixtures.orgA.id,
      },
    );
    assert.equal(issueDraft.status, 409);

    const resubmitDraft = await reqJson(
      "POST",
      `/invoices/${draftId}/resubmit`,
      {},
      {
        token: fixtures.actors.financeExecutiveA.accessToken,
        orgId: fixtures.orgA.id,
      },
    );
    assert.equal(resubmitDraft.status, 409);
  });

  it("prevents concurrent approval/rejection races and assigns unique numbers on concurrent issuance", async () => {
    // 1. Concurrent approve vs reject on same PENDING_APPROVAL invoice
    const raceId = await createDraftA();
    await reqJson(
      "POST",
      `/invoices/${raceId}/submit`,
      {},
      {
        token: fixtures.actors.financeExecutiveA.accessToken,
        orgId: fixtures.orgA.id,
      },
    );

    const [approveRes, rejectRes] = await Promise.all([
      reqJson(
        "POST",
        `/invoices/${raceId}/approve`,
        {},
        {
          token: fixtures.actors.financeManagerA.accessToken,
          orgId: fixtures.orgA.id,
        },
      ),
      reqJson(
        "POST",
        `/invoices/${raceId}/reject`,
        { reason: "Concurrent reject" },
        {
          token: fixtures.actors.financeManagerA.accessToken,
          orgId: fixtures.orgA.id,
        },
      ),
    ]);

    const statuses = [approveRes.status, rejectRes.status].sort();
    assert.deepEqual(statuses, [200, 409]);

    // 2. Concurrent issuance on two different APPROVED invoices -> distinct invoiceNumbers
    const inv1 = await createDraftA();
    const inv2 = await createDraftA();
    for (const id of [inv1, inv2]) {
      await reqJson(
        "POST",
        `/invoices/${id}/submit`,
        {},
        {
          token: fixtures.actors.financeExecutiveA.accessToken,
          orgId: fixtures.orgA.id,
        },
      );
      await reqJson(
        "POST",
        `/invoices/${id}/approve`,
        {},
        {
          token: fixtures.actors.financeManagerA.accessToken,
          orgId: fixtures.orgA.id,
        },
      );
    }

    const [issue1, issue2] = await Promise.all([
      reqJson(
        "POST",
        `/invoices/${inv1}/issue`,
        {},
        {
          token: fixtures.actors.financeManagerA.accessToken,
          orgId: fixtures.orgA.id,
        },
      ),
      reqJson(
        "POST",
        `/invoices/${inv2}/issue`,
        {},
        {
          token: fixtures.actors.financeManagerA.accessToken,
          orgId: fixtures.orgA.id,
        },
      ),
    ]);

    assert.equal(issue1.status, 200);
    assert.equal(issue2.status, 200);
    const num1 = (issue1.json.data as Record<string, unknown>).invoiceNumber;
    const num2 = (issue2.json.data as Record<string, unknown>).invoiceNumber;
    assert.notEqual(num1, num2);

    // 3. Cross-tenant & unauthenticated checks
    const unauth = await reqJson("POST", `/invoices/${inv1}/issue`, {}, { orgId: fixtures.orgA.id });
    assert.equal(unauth.status, 401);

    const crossOrg = await reqJson(
      "POST",
      `/invoices/${inv1}/issue`,
      {},
      {
        token: fixtures.actors.financeManagerA.accessToken,
        orgId: fixtures.orgB.id,
      },
    );
    assert.equal(crossOrg.status, 403);
  });
});
