import "../../../test/test-env.js";
import { after, before, describe, it } from "node:test";
import assert from "node:assert/strict";
import { randomBytes } from "node:crypto";
import { app } from "../../../app.js";
import {
  BankEncryptionNotConfiguredError,
  decryptBankAccountNumber,
  encryptBankAccountNumber,
} from "../../../infrastructure/crypto/bank-encryption.service.js";
import { prisma } from "../../../infrastructure/database/prisma.js";
import { ORGANIZATION_ID_HEADER } from "../../../middleware/organization-context.js";
import {
  createMultiTenantFixtures,
  startTestServer,
  type MultiTenantFixture,
} from "../../../test/fixtures/multi-tenant.fixture.js";
import { PartnerConflictError } from "../partners.service.js";
import { deactivatePartnerBankAccount } from "../partner-bank.service.js";

describe("Phase 6.8 — Partner Banking Information Management API Tests", () => {
  let fixtures: MultiTenantFixture;
  let apiBase: string;
  let closeServer: () => Promise<void>;
  let ephemeralTestKey: string;
  let originalEnvKey: string | undefined;

  let partnerA1Id: string;
  let orgBPartnerId: string;

  before(async () => {
    originalEnvKey = process.env.BANK_ACCOUNT_ENCRYPTION_KEY;
    ephemeralTestKey = randomBytes(32).toString("hex");
    process.env.BANK_ACCOUNT_ENCRYPTION_KEY = ephemeralTestKey;

    fixtures = await createMultiTenantFixtures();
    const server = await startTestServer(app);
    apiBase = server.apiBase;
    closeServer = server.close;

    const p1 = await prisma.partner.create({
      data: {
        organizationId: fixtures.orgA.id,
        partnerCode: "PTR-000501",
        partnerType: "BUSINESS",
        businessName: "Banking Partner Corp",
        status: "ACTIVE",
        verificationStatus: "VERIFIED",
      },
    });
    partnerA1Id = p1.id;

    const orgB = await prisma.partner.create({
      data: {
        organizationId: fixtures.orgB.id,
        partnerCode: "PTR-000501",
        partnerType: "BUSINESS",
        businessName: "Org B Banking Partner",
        status: "ACTIVE",
        verificationStatus: "VERIFIED",
      },
    });
    orgBPartnerId = orgB.id;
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

  it("encrypts with AES-256-GCM using unique random nonces, binds AAD to tenant+partner, and fails closed without a key", () => {
    const aad = { organizationId: fixtures.orgA.id, partnerId: partnerA1Id };
    const enc1 = encryptBankAccountNumber("123456789012", aad);
    const enc2 = encryptBankAccountNumber("123456789012", aad);

    assert.notEqual(enc1, enc2);
    assert.equal(enc1.startsWith("v1:"), true);
    assert.equal(enc1.split(":").length, 4);
    assert.equal(enc1.includes("123456789012"), false);

    assert.equal(decryptBankAccountNumber(enc1, aad), "123456789012");

    // Cross-tenant AAD mismatch fails authentication tag verification
    assert.throws(() =>
      decryptBankAccountNumber(enc1, {
        organizationId: fixtures.orgB.id,
        partnerId: partnerA1Id,
      }),
    );

    // Missing key fails closed
    assert.throws(
      () =>
        encryptBankAccountNumber("123456789012", aad, {
          keyVersion: "v1",
          keyMaterial: "",
        }),
      (err: unknown) => err instanceof BankEncryptionNotConfiguredError,
    );
  });

  it("adds bank accounts with encryption at rest, masks responses, rejects invalid payloads, and fails closed if key missing", async () => {
    const updateHeaders = {
      "Content-Type": "application/json",
      Authorization: `Bearer ${fixtures.actors.salesManagerA.accessToken}`,
      [ORGANIZATION_ID_HEADER]: fixtures.orgA.id,
    };
    const readHeaders = {
      Authorization: `Bearer ${fixtures.actors.viewerA.accessToken}`,
      [ORGANIZATION_ID_HEADER]: fixtures.orgA.id,
    };

    // Add first bank account
    const res1 = await fetch(`${apiBase}/partners/${partnerA1Id}/bank-accounts`, {
      method: "POST",
      headers: updateHeaders,
      body: JSON.stringify({
        accountHolderName: "Demo Partner",
        accountNumber: "123456789012",
        ifscCode: "hdfc0001234",
        branchName: "Demo Branch",
        accountType: "CURRENT",
        isPrimary: true,
      }),
    });
    assert.equal(res1.status, 201);
    const body1 = (await res1.json()) as {
      data: Record<string, unknown> & {
        id: string;
        accountNumberLast4: string;
        ifscCode: string;
        verificationStatus: string;
      };
    };
    assert.equal(body1.data.accountNumberLast4, "9012");
    assert.equal(body1.data.ifscCode, "HDFC0001234");
    assert.equal(body1.data.verificationStatus, "PENDING");
    assert.equal("accountNumber" in body1.data, false);
    assert.equal("accountNumberEncrypted" in body1.data, false);

    // Verify DB row stores encrypted value, not plaintext
    const dbRow = await prisma.partnerBankAccount.findUniqueOrThrow({
      where: { id: body1.data.id },
    });
    assert.notEqual(dbRow.accountNumberEncrypted, "123456789012");
    assert.equal(dbRow.accountNumberEncrypted.startsWith("v1:"), true);
    assert.equal(
      decryptBankAccountNumber(dbRow.accountNumberEncrypted, {
        organizationId: fixtures.orgA.id,
        partnerId: partnerA1Id,
      }),
      "123456789012",
    );

    // List & get details omit encrypted payload
    const listRes = await fetch(
      `${apiBase}/partners/${partnerA1Id}/bank-accounts`,
      { headers: readHeaders },
    );
    assert.equal(listRes.status, 200);
    const listBody = (await listRes.json()) as {
      data: { items: Array<Record<string, unknown>> };
    };
    assert.equal(listBody.data.items.length, 1);
    assert.equal("accountNumberEncrypted" in listBody.data.items[0], false);

    const getRes = await fetch(
      `${apiBase}/partners/${partnerA1Id}/bank-accounts/${body1.data.id}`,
      { headers: readHeaders },
    );
    assert.equal(getRes.status, 200);
    assert.equal(
      "accountNumberEncrypted" in
        ((await getRes.json()) as { data: Record<string, unknown> }).data,
      false,
    );

    // Invalid accountNumber and IFSC rejected -> 400
    assert.equal(
      (
        await fetch(`${apiBase}/partners/${partnerA1Id}/bank-accounts`, {
          method: "POST",
          headers: updateHeaders,
          body: JSON.stringify({
            accountHolderName: "Bad",
            accountNumber: "123",
            ifscCode: "HDFC0001234",
          }),
        })
      ).status,
      400,
    );
    assert.equal(
      (
        await fetch(`${apiBase}/partners/${partnerA1Id}/bank-accounts`, {
          method: "POST",
          headers: updateHeaders,
          body: JSON.stringify({
            accountHolderName: "Bad",
            accountNumber: "123456789012",
            ifscCode: "INVALID",
          }),
        })
      ).status,
      400,
    );

    // Encryption failure (missing key) returns 503 and creates no partial DB record
    const countBefore = await prisma.partnerBankAccount.count({
      where: { partnerId: partnerA1Id },
    });
    delete process.env.BANK_ACCOUNT_ENCRYPTION_KEY;
    const failRes = await fetch(
      `${apiBase}/partners/${partnerA1Id}/bank-accounts`,
      {
        method: "POST",
        headers: updateHeaders,
        body: JSON.stringify({
          accountHolderName: "No Key",
          accountNumber: "987654321098",
          ifscCode: "SBIN0001234",
        }),
      },
    );
    process.env.BANK_ACCOUNT_ENCRYPTION_KEY = ephemeralTestKey;
    assert.equal(failRes.status, 503);
    const countAfter = await prisma.partnerBankAccount.count({
      where: { partnerId: partnerA1Id },
    });
    assert.equal(countAfter, countBefore);
  });

  it("verifies bank accounts, resets verification on update, enforces verified primary selection, and handles concurrent primary switches", async () => {
    const updateHeaders = {
      "Content-Type": "application/json",
      Authorization: `Bearer ${fixtures.actors.salesManagerA.accessToken}`,
      [ORGANIZATION_ID_HEADER]: fixtures.orgA.id,
    };
    const verifyHeaders = {
      "Content-Type": "application/json",
      Authorization: `Bearer ${fixtures.actors.financeManagerA.accessToken}`,
      [ORGANIZATION_ID_HEADER]: fixtures.orgA.id,
    };

    const existing = await prisma.partnerBankAccount.findFirstOrThrow({
      where: { partnerId: partnerA1Id, deletedAt: null },
    });

    // Add second bank account
    const res2 = await fetch(`${apiBase}/partners/${partnerA1Id}/bank-accounts`, {
      method: "POST",
      headers: updateHeaders,
      body: JSON.stringify({
        accountHolderName: "Demo Partner Two",
        accountNumber: "555566667777",
        ifscCode: "ICIC0004321",
        accountType: "SAVINGS",
        isPrimary: false,
      }),
    });
    assert.equal(res2.status, 201);
    const bank2Id = ((await res2.json()) as { data: { id: string } }).data.id;

    // Cannot set unverified bank2 as primary via /primary -> 409
    assert.equal(
      (
        await fetch(
          `${apiBase}/partners/${partnerA1Id}/bank-accounts/${bank2Id}/primary`,
          { method: "PATCH", headers: updateHeaders },
        )
      ).status,
      409,
    );

    // Unauthorized reviewer (VIEWER) cannot verify -> 403
    assert.equal(
      (
        await fetch(
          `${apiBase}/partners/${partnerA1Id}/bank-accounts/${bank2Id}/verify`,
          {
            method: "POST",
            headers: {
              "Content-Type": "application/json",
              Authorization: `Bearer ${fixtures.actors.viewerA.accessToken}`,
              [ORGANIZATION_ID_HEADER]: fixtures.orgA.id,
            },
            body: JSON.stringify({ decision: "VERIFIED" }),
          },
        )
      ).status,
      403,
    );

    // Verify both accounts via authorized reviewer
    for (const id of [existing.id, bank2Id]) {
      const vRes = await fetch(
        `${apiBase}/partners/${partnerA1Id}/bank-accounts/${id}/verify`,
        {
          method: "POST",
          headers: verifyHeaders,
          body: JSON.stringify({ decision: "VERIFIED" }),
        },
      );
      assert.equal(vRes.status, 200);
    }

    // Re-verifying an already VERIFIED account -> 409
    assert.equal(
      (
        await fetch(
          `${apiBase}/partners/${partnerA1Id}/bank-accounts/${bank2Id}/verify`,
          {
            method: "POST",
            headers: verifyHeaders,
            body: JSON.stringify({ decision: "VERIFIED" }),
          },
        )
      ).status,
      409,
    );

    // Concurrent /primary switches leave exactly 1 primary
    await Promise.all([
      fetch(
        `${apiBase}/partners/${partnerA1Id}/bank-accounts/${existing.id}/primary`,
        { method: "PATCH", headers: updateHeaders },
      ),
      fetch(
        `${apiBase}/partners/${partnerA1Id}/bank-accounts/${bank2Id}/primary`,
        { method: "PATCH", headers: updateHeaders },
      ),
    ]);
    const primaries = await prisma.partnerBankAccount.findMany({
      where: { partnerId: partnerA1Id, isPrimary: true, deletedAt: null },
    });
    assert.equal(primaries.length, 1);

    // Updating bank account number re-encrypts, recalculates last4, and resets verificationStatus to PENDING
    const updRes = await fetch(
      `${apiBase}/partners/${partnerA1Id}/bank-accounts/${bank2Id}`,
      {
        method: "PATCH",
        headers: updateHeaders,
        body: JSON.stringify({ accountNumber: "999988887777" }),
      },
    );
    assert.equal(updRes.status, 200);
    const updBody = (await updRes.json()) as {
      data: { accountNumberLast4: string; verificationStatus: string };
    };
    assert.equal(updBody.data.accountNumberLast4, "7777");
    assert.equal(updBody.data.verificationStatus, "PENDING");

    // Reject direct verificationStatus or isPrimary in PATCH -> 400
    assert.equal(
      (
        await fetch(
          `${apiBase}/partners/${partnerA1Id}/bank-accounts/${bank2Id}`,
          {
            method: "PATCH",
            headers: updateHeaders,
            body: JSON.stringify({ isPrimary: true }),
          },
        )
      ).status,
      400,
    );
  });

  it("deactivates bank accounts safely, protects financial payout dependencies, and enforces tenant isolation", async () => {
    const updateHeaders = {
      "Content-Type": "application/json",
      Authorization: `Bearer ${fixtures.actors.salesManagerA.accessToken}`,
      [ORGANIZATION_ID_HEADER]: fixtures.orgA.id,
    };

    const accounts = await prisma.partnerBankAccount.findMany({
      where: { partnerId: partnerA1Id, deletedAt: null },
    });
    const target = accounts[0];

    // Protected when active payout dependencies exist -> 409
    const ctx = {
      userId: fixtures.actors.ownerA.userId,
      organizationId: fixtures.orgA.id,
      membershipId: fixtures.actors.ownerA.membershipId ?? "",
      organizationStatus: "ACTIVE" as const,
      membershipStatus: "ACTIVE" as const,
    };
    await assert.rejects(
      () =>
        deactivatePartnerBankAccount(ctx, partnerA1Id, target.id, {
          hasActivePayoutDependencies: async () => true,
        }),
      (err: unknown) => err instanceof PartnerConflictError,
    );

    // Safe deactivation preserves row with deletedAt
    const delRes = await fetch(
      `${apiBase}/partners/${partnerA1Id}/bank-accounts/${target.id}`,
      { method: "DELETE", headers: updateHeaders },
    );
    assert.equal(delRes.status, 200);
    const deactivatedRow = await prisma.partnerBankAccount.findUniqueOrThrow({
      where: { id: target.id },
    });
    assert.ok(deactivatedRow.deletedAt);
    assert.equal(deactivatedRow.isPrimary, false);

    // Cross-tenant & unauthenticated rejections
    assert.equal(
      (
        await fetch(`${apiBase}/partners/${partnerA1Id}/bank-accounts`, {
          headers: { [ORGANIZATION_ID_HEADER]: fixtures.orgA.id },
        })
      ).status,
      401,
    );
    assert.equal(
      (
        await fetch(`${apiBase}/partners/${orgBPartnerId}/bank-accounts`, {
          headers: updateHeaders,
        })
      ).status,
      404,
    );
  });
});
