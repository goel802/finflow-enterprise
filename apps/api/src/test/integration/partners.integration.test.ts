import "../test-env.js";
import { after, before, describe, it } from "node:test";
import assert from "node:assert/strict";
import { randomBytes } from "node:crypto";
import { app } from "../../app.js";
import { prisma } from "../../infrastructure/database/prisma.js";
import { ORGANIZATION_ID_HEADER } from "../../middleware/organization-context.js";
import {
  createMultiTenantFixtures,
  startTestServer,
  type MultiTenantFixture,
} from "../fixtures/multi-tenant.fixture.js";

describe("Phase 6.10 — Partner End-to-End Integration, RBAC Matrix & Tenant Isolation", () => {
  let fixtures: MultiTenantFixture;
  let apiBase: string;
  let closeServer: () => Promise<void>;
  let originalEnvKey: string | undefined;

  let partnerA1Id: string;
  let partnerB1Id: string;
  let partnerB1AddrId: string;
  let partnerB1ContactId: string;
  let partnerB1DocId: string;
  let partnerB1BankId: string;
  let partnerB1ActivityId: string;

  before(async () => {
    originalEnvKey = process.env.BANK_ACCOUNT_ENCRYPTION_KEY;
    process.env.BANK_ACCOUNT_ENCRYPTION_KEY = randomBytes(32).toString("hex");

    fixtures = await createMultiTenantFixtures();
    const server = await startTestServer(app);
    apiBase = server.apiBase;
    closeServer = server.close;

    const createARes = await fetch(`${apiBase}/partners`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${fixtures.actors.ownerA.accessToken}`,
        [ORGANIZATION_ID_HEADER]: fixtures.orgA.id,
      },
      body: JSON.stringify({
        partnerType: "BUSINESS",
        businessName: "OrgA Partner 1",
        email: "p1@orga.test",
      }),
    });
    assert.equal(createARes.status, 201);
    partnerA1Id = ((await createARes.json()) as { data: { id: string } }).data
      .id;

    // Create Org B partner with address, contact, document, bank account, and activity
    const createBRes = await fetch(`${apiBase}/partners`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${fixtures.actors.ownerB.accessToken}`,
        [ORGANIZATION_ID_HEADER]: fixtures.orgB.id,
      },
      body: JSON.stringify({
        partnerType: "BUSINESS",
        businessName: "OrgB Isolated Partner",
        email: "p1@orgb.test",
        addresses: [
          {
            addressType: "REGISTERED",
            addressLine1: "1 OrgB Rd",
            city: "Bengaluru",
            country: "India",
            isDefault: true,
          },
        ],
        contacts: [
          {
            firstName: "Nisha",
            lastName: "Menon",
            email: "nisha@orgb.test",
            isPrimary: true,
          },
        ],
      }),
    });
    assert.equal(createBRes.status, 201);
    const bData = (
      (await createBRes.json()) as {
        data: {
          id: string;
          addresses: Array<{ id: string }>;
          contacts: Array<{ id: string }>;
        };
      }
    ).data;
    partnerB1Id = bData.id;
    partnerB1AddrId = bData.addresses[0].id;
    partnerB1ContactId = bData.contacts[0].id;

    const orgBHeaders = {
      "Content-Type": "application/json",
      Authorization: `Bearer ${fixtures.actors.ownerB.accessToken}`,
      [ORGANIZATION_ID_HEADER]: fixtures.orgB.id,
    };
    const docBRes = await fetch(`${apiBase}/partners/${partnerB1Id}/documents`, {
      method: "POST",
      headers: orgBHeaders,
      body: JSON.stringify({
        documentType: "BUSINESS_REGISTRATION",
        name: "orgb-reg.pdf",
        mimeType: "application/pdf",
        fileSize: 4096,
      }),
    });
    partnerB1DocId = ((await docBRes.json()) as { data: { id: string } }).data
      .id;

    const bankBRes = await fetch(
      `${apiBase}/partners/${partnerB1Id}/bank-accounts`,
      {
        method: "POST",
        headers: orgBHeaders,
        body: JSON.stringify({
          accountHolderName: "OrgB Partner",
          accountNumber: "111122223333",
          ifscCode: "HDFC0001234",
        }),
      },
    );
    partnerB1BankId = ((await bankBRes.json()) as { data: { id: string } }).data
      .id;

    const actB = await prisma.partnerActivity.findFirstOrThrow({
      where: { partnerId: partnerB1Id, organizationId: fixtures.orgB.id },
      select: { id: true },
    });
    partnerB1ActivityId = actB.id;
  });

  after(async () => {
    if (originalEnvKey === undefined) {
      delete process.env.BANK_ACCOUNT_ENCRYPTION_KEY;
    } else {
      process.env.BANK_ACCOUNT_ENCRYPTION_KEY = originalEnvKey;
    }
    await closeServer();
    const orgIds = [fixtures.orgA.id, fixtures.orgB.id];
    await prisma.partnerActivity.deleteMany({
      where: { organizationId: { in: orgIds } },
    });
    await prisma.partnerVerification.deleteMany({
      where: { organizationId: { in: orgIds } },
    });
    await prisma.partnerBankAccount.deleteMany({
      where: { organizationId: { in: orgIds } },
    });
    await prisma.partnerDocument.deleteMany({
      where: { organizationId: { in: orgIds } },
    });
    await prisma.partnerContact.deleteMany({
      where: { organizationId: { in: orgIds } },
    });
    await prisma.partnerAddress.deleteMany({
      where: { organizationId: { in: orgIds } },
    });
    await prisma.partner.deleteMany({
      where: { organizationId: { in: orgIds } },
    });
    await fixtures.cleanup();
  });

  it("blocks all cross-tenant access and cross-organization resource ID mixing", async () => {
    const orgAHeaders = {
      "Content-Type": "application/json",
      Authorization: `Bearer ${fixtures.actors.ownerA.accessToken}`,
      [ORGANIZATION_ID_HEADER]: fixtures.orgA.id,
    };

    // Scenarios 1-9: Org A targeting Partner B1 endpoints -> 404
    const crossReads = [
      `${apiBase}/partners/${partnerB1Id}`,
      `${apiBase}/partners/${partnerB1Id}/addresses`,
      `${apiBase}/partners/${partnerB1Id}/contacts`,
      `${apiBase}/partners/${partnerB1Id}/documents`,
      `${apiBase}/partners/${partnerB1Id}/documents/${partnerB1DocId}`,
      `${apiBase}/partners/${partnerB1Id}/bank-accounts`,
      `${apiBase}/partners/${partnerB1Id}/bank-accounts/${partnerB1BankId}`,
      `${apiBase}/partners/${partnerB1Id}/verification`,
      `${apiBase}/partners/${partnerB1Id}/activities`,
      `${apiBase}/partners/${partnerB1Id}/activities/${partnerB1ActivityId}`,
      `${apiBase}/partners/${partnerB1Id}/audit-logs`,
    ];
    for (const url of crossReads) {
      assert.equal(
        (await fetch(url, { headers: orgAHeaders })).status,
        404,
        `Expected 404 for GET ${url}`,
      );
    }

    const crossMutations = [
      {
        method: "PATCH",
        url: `${apiBase}/partners/${partnerB1Id}`,
        body: { businessName: "Hijack" },
      },
      {
        method: "DELETE",
        url: `${apiBase}/partners/${partnerB1Id}`,
      },
      // Scenario 10: Partner A1 with Org B's child resource IDs -> 404
      {
        method: "PATCH",
        url: `${apiBase}/partners/${partnerA1Id}/addresses/${partnerB1AddrId}`,
        body: { city: "Hijack" },
      },
      {
        method: "DELETE",
        url: `${apiBase}/partners/${partnerA1Id}/contacts/${partnerB1ContactId}`,
      },
      {
        method: "PATCH",
        url: `${apiBase}/partners/${partnerA1Id}/documents/${partnerB1DocId}`,
        body: { name: "Hijack.pdf" },
      },
      {
        method: "PATCH",
        url: `${apiBase}/partners/${partnerA1Id}/bank-accounts/${partnerB1BankId}`,
        body: { branchName: "Hijack" },
      },
    ];
    for (const req of crossMutations) {
      assert.equal(
        (
          await fetch(req.url, {
            method: req.method,
            headers: orgAHeaders,
            body: req.body ? JSON.stringify(req.body) : undefined,
          })
        ).status,
        404,
        `Expected 404 for ${req.method} ${req.url}`,
      );
    }
  });

  it("enforces the RBAC permission matrix across Owner, Admin, Finance Manager, Finance Executive, Viewer, and Dual-Org User", async () => {
    const authHeaders = (token: string, orgId = fixtures.orgA.id) => ({
      "Content-Type": "application/json",
      Authorization: `Bearer ${token}`,
      [ORGANIZATION_ID_HEADER]: orgId,
    });

    // FINANCE_MANAGER: can read and verify, cannot create or delete
    assert.equal(
      (
        await fetch(`${apiBase}/partners`, {
          headers: authHeaders(fixtures.actors.financeManagerA.accessToken),
        })
      ).status,
      200,
    );
    assert.equal(
      (
        await fetch(`${apiBase}/partners`, {
          method: "POST",
          headers: authHeaders(fixtures.actors.financeManagerA.accessToken),
          body: JSON.stringify({
            partnerType: "INDIVIDUAL",
            firstName: "Blocked",
            lastName: "Create",
          }),
        })
      ).status,
      403,
    );

    // FINANCE_EXECUTIVE: read-only on partners, cannot verify or create
    assert.equal(
      (
        await fetch(`${apiBase}/partners/${partnerA1Id}`, {
          headers: authHeaders(fixtures.actors.financeExecutiveA.accessToken),
        })
      ).status,
      200,
    );
    assert.equal(
      (
        await fetch(`${apiBase}/partners/${partnerA1Id}/verification/review`, {
          method: "POST",
          headers: authHeaders(fixtures.actors.financeExecutiveA.accessToken),
          body: JSON.stringify({ decision: "VERIFIED" }),
        })
      ).status,
      403,
    );

    // ADMIN: can create/update, cannot delete partner (lacks partners.delete)
    assert.equal(
      (
        await fetch(`${apiBase}/partners/${partnerA1Id}`, {
          method: "DELETE",
          headers: authHeaders(fixtures.actors.adminA.accessToken),
        })
      ).status,
      403,
    );

    // Dual-org switching: ADMIN in Org A (can create), VIEWER in Org B (cannot create)
    assert.equal(
      (
        await fetch(`${apiBase}/partners`, {
          method: "POST",
          headers: authHeaders(
            fixtures.actors.dualOrgUser.accessToken,
            fixtures.orgA.id,
          ),
          body: JSON.stringify({
            partnerType: "INDIVIDUAL",
            firstName: "Dual",
            lastName: "OrgA",
          }),
        })
      ).status,
      201,
    );
    assert.equal(
      (
        await fetch(`${apiBase}/partners`, {
          method: "POST",
          headers: authHeaders(
            fixtures.actors.dualOrgUser.accessToken,
            fixtures.orgB.id,
          ),
          body: JSON.stringify({
            partnerType: "INDIVIDUAL",
            firstName: "Blocked",
            lastName: "OrgB",
          }),
        })
      ).status,
      403,
    );
  });

  it("executes full end-to-end partner onboarding, KYC verification, activation, banking, and archival lifecycle", async () => {
    const ownerHeaders = {
      "Content-Type": "application/json",
      Authorization: `Bearer ${fixtures.actors.ownerA.accessToken}`,
      [ORGANIZATION_ID_HEADER]: fixtures.orgA.id,
    };

    // 1. Register & verify mandatory KYC doc for partnerA1Id
    const docRes = await fetch(`${apiBase}/partners/${partnerA1Id}/documents`, {
      method: "POST",
      headers: ownerHeaders,
      body: JSON.stringify({
        documentType: "BUSINESS_REGISTRATION",
        name: "e2e-cert.pdf",
        mimeType: "application/pdf",
        fileSize: 8192,
      }),
    });
    assert.equal(docRes.status, 201);
    const docId = ((await docRes.json()) as { data: { id: string } }).data.id;

    assert.equal(
      (
        await fetch(
          `${apiBase}/partners/${partnerA1Id}/documents/${docId}/review`,
          {
            method: "POST",
            headers: ownerHeaders,
            body: JSON.stringify({ status: "IN_REVIEW" }),
          },
        )
      ).status,
      200,
    );
    assert.equal(
      (
        await fetch(
          `${apiBase}/partners/${partnerA1Id}/documents/${docId}/review`,
          {
            method: "POST",
            headers: ownerHeaders,
            body: JSON.stringify({ status: "VERIFIED" }),
          },
        )
      ).status,
      200,
    );

    // 2. Submit & approve partner verification
    assert.equal(
      (
        await fetch(`${apiBase}/partners/${partnerA1Id}/verification/submit`, {
          method: "POST",
          headers: ownerHeaders,
          body: JSON.stringify({ remarks: "E2E submit" }),
        })
      ).status,
      200,
    );
    assert.equal(
      (
        await fetch(`${apiBase}/partners/${partnerA1Id}/verification/review`, {
          method: "POST",
          headers: ownerHeaders,
          body: JSON.stringify({ decision: "VERIFIED", remarks: "E2E approved" }),
        })
      ).status,
      200,
    );

    // 3. Activate partner
    assert.equal(
      (
        await fetch(`${apiBase}/partners/${partnerA1Id}/status`, {
          method: "PATCH",
          headers: ownerHeaders,
          body: JSON.stringify({ status: "ACTIVE" }),
        })
      ).status,
      200,
    );

    // 4. Add & verify bank account, set primary
    const bankRes = await fetch(
      `${apiBase}/partners/${partnerA1Id}/bank-accounts`,
      {
        method: "POST",
        headers: ownerHeaders,
        body: JSON.stringify({
          accountHolderName: "OrgA Partner 1",
          accountNumber: "444455556666",
          ifscCode: "HDFC0001234",
        }),
      },
    );
    assert.equal(bankRes.status, 201);
    const bankId = ((await bankRes.json()) as { data: { id: string } }).data
      .id;

    assert.equal(
      (
        await fetch(
          `${apiBase}/partners/${partnerA1Id}/bank-accounts/${bankId}/verify`,
          {
            method: "POST",
            headers: ownerHeaders,
            body: JSON.stringify({ decision: "VERIFIED" }),
          },
        )
      ).status,
      200,
    );
    assert.equal(
      (
        await fetch(
          `${apiBase}/partners/${partnerA1Id}/bank-accounts/${bankId}/primary`,
          { method: "PATCH", headers: ownerHeaders },
        )
      ).status,
      200,
    );

    // 5. Archive partner & verify historical records are preserved
    assert.equal(
      (
        await fetch(`${apiBase}/partners/${partnerA1Id}`, {
          method: "DELETE",
          headers: ownerHeaders,
        })
      ).status,
      200,
    );

    const activitiesCount = await prisma.partnerActivity.count({
      where: { partnerId: partnerA1Id },
    });
    assert.ok(activitiesCount >= 7);
  });
});
