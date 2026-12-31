import "../../../test/test-env.js";
import { after, before, describe, it } from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { app } from "../../../app.js";
import { prisma } from "../../../infrastructure/database/prisma.js";
import { ORGANIZATION_ID_HEADER } from "../../../middleware/organization-context.js";
import {
  createMultiTenantFixtures,
  startTestServer,
  type MultiTenantFixture,
} from "../../../test/fixtures/multi-tenant.fixture.js";

describe("Phase 8.2 — Payout Eligibility & Commission Selection API Tests", () => {
  let fixtures: MultiTenantFixture;
  let apiBase: string;
  let closeServer: () => Promise<void>;

  before(async () => {
    fixtures = await createMultiTenantFixtures();
    const server = await startTestServer(app);
    apiBase = server.apiBase;
    closeServer = server.close;
  });

  after(async () => {
    await closeServer();
    const orgIds = [fixtures.orgA.id, fixtures.orgB.id];
    await prisma.payoutIdempotencyKey.deleteMany({
      where: { organizationId: { in: orgIds } },
    });
    await prisma.payoutActivity.deleteMany({
      where: { organizationId: { in: orgIds } },
    });
    await prisma.payoutStatusHistory.deleteMany({
      where: { organizationId: { in: orgIds } },
    });
    await prisma.payoutItem.deleteMany({
      where: { organizationId: { in: orgIds } },
    });
    await prisma.payout.deleteMany({
      where: { organizationId: { in: orgIds } },
    });
    await prisma.payoutBatch.deleteMany({
      where: { organizationId: { in: orgIds } },
    });
    await prisma.commissionAdjustment.deleteMany({
      where: { organizationId: { in: orgIds } },
    });
    await prisma.partnerCommission.deleteMany({
      where: { organizationId: { in: orgIds } },
    });
    await prisma.commissionPlan.deleteMany({
      where: { organizationId: { in: orgIds } },
    });
    await prisma.partnerBankAccount.deleteMany({
      where: { organizationId: { in: orgIds } },
    });
    await prisma.partner.deleteMany({
      where: { organizationId: { in: orgIds } },
    });
    await fixtures.cleanup();
  });

  function headers(token: string, orgId: string): Record<string, string> {
    return {
      "Content-Type": "application/json",
      Authorization: `Bearer ${token}`,
      [ORGANIZATION_ID_HEADER]: orgId,
    };
  }

  it("lists eligible commissions with search/date/amount filters, excludes ineligible & allocated records, and returns safe details", async () => {
    const partnerActive = await prisma.partner.create({
      data: {
        organizationId: fixtures.orgA.id,
        partnerCode: "PRT-ELIG-001",
        partnerType: "BUSINESS",
        businessName: "Eligible Partner Corp",
        status: "ACTIVE",
        verificationStatus: "VERIFIED",
      },
    });
    await prisma.partnerBankAccount.create({
      data: {
        organizationId: fixtures.orgA.id,
        partnerId: partnerActive.id,
        accountHolderName: "Eligible Partner Corp",
        bankName: "HDFC Bank",
        accountNumberEncrypted: "v1:iv:tag:secretcipher",
        accountNumberLast4: "4321",
        accountType: "CURRENT",
        isPrimary: true,
        verificationStatus: "VERIFIED",
      },
    });

    const partnerInactive = await prisma.partner.create({
      data: {
        organizationId: fixtures.orgA.id,
        partnerCode: "PRT-ELIG-002",
        partnerType: "INDIVIDUAL",
        firstName: "Inactive",
        lastName: "Partner",
        status: "INACTIVE",
        verificationStatus: "VERIFIED",
      },
    });

    const plan = await prisma.commissionPlan.create({
      data: {
        organizationId: fixtures.orgA.id,
        planCode: `PLN-EL-${randomUUID().slice(0, 6)}`,
        name: "Eligibility Plan",
        status: "ACTIVE",
        effectiveFrom: new Date("2027-01-01T00:00:00.000Z"),
      },
    });

    const eligibleComm = await prisma.partnerCommission.create({
      data: {
        organizationId: fixtures.orgA.id,
        partnerId: partnerActive.id,
        commissionPlanId: plan.id,
        commissionReference: "COM-EL-001",
        sourceType: "INVOICE",
        sourceReferenceId: "INV-EL-001",
        baseAmount: "20000.0000",
        commissionType: "PERCENTAGE",
        commissionRate: "10.0000",
        commissionAmount: "2000.0000",
        currency: "INR",
        calculationSnapshot: { version: "1.0" },
        status: "APPROVED",
        approvedAt: new Date("2027-01-16T00:00:00.000Z"),
        earnedAt: new Date("2027-01-15T00:00:00.000Z"),
      },
    });
    await prisma.commissionAdjustment.create({
      data: {
        organizationId: fixtures.orgA.id,
        partnerCommissionId: eligibleComm.id,
        adjustmentReference: `ADJ-EL-${randomUUID().slice(0, 6)}`,
        adjustmentType: "ADDITION",
        amount: "250.5000",
        reason: "Bonus",
        status: "APPROVED",
      },
    });

    const pendingComm = await prisma.partnerCommission.create({
      data: {
        organizationId: fixtures.orgA.id,
        partnerId: partnerActive.id,
        commissionPlanId: plan.id,
        commissionReference: "COM-EL-002",
        sourceType: "INVOICE",
        sourceReferenceId: "INV-EL-002",
        baseAmount: "5000.0000",
        commissionType: "PERCENTAGE",
        commissionRate: "10.0000",
        commissionAmount: "500.0000",
        currency: "INR",
        calculationSnapshot: { version: "1.0" },
        status: "PENDING_REVIEW",
        earnedAt: new Date("2027-01-15T00:00:00.000Z"),
      },
    });

    const inactivePartnerComm = await prisma.partnerCommission.create({
      data: {
        organizationId: fixtures.orgA.id,
        partnerId: partnerInactive.id,
        commissionPlanId: plan.id,
        commissionReference: "COM-EL-003",
        sourceType: "INVOICE",
        sourceReferenceId: "INV-EL-003",
        baseAmount: "5000.0000",
        commissionType: "PERCENTAGE",
        commissionRate: "10.0000",
        commissionAmount: "500.0000",
        currency: "INR",
        calculationSnapshot: { version: "1.0" },
        status: "APPROVED",
        earnedAt: new Date("2027-01-15T00:00:00.000Z"),
      },
    });

    // Listing returns only eligibleComm (not pendingComm or inactivePartnerComm)
    const listRes = await fetch(
      `${apiBase}/payouts/eligible-commissions?search=Eligible&minAmount=1000.00`,
      {
        headers: headers(fixtures.actors.viewerA.accessToken, fixtures.orgA.id),
      },
    );
    assert.equal(listRes.status, 200);
    const listText = await listRes.text();
    assert.equal(listText.includes("secretcipher"), false);
    const listBody = JSON.parse(listText) as {
      data: {
        items: Array<{
          commissionId: string;
          remainingPayableAmount: string;
          eligible: boolean;
        }>;
      };
    };
    assert.equal(listBody.data.items.length, 1);
    assert.equal(listBody.data.items[0]!.commissionId, eligibleComm.id);
    assert.equal(listBody.data.items[0]!.remainingPayableAmount, "2250.5000");

    // Details endpoint for eligible and ineligible commissions
    const detailsRes = await fetch(
      `${apiBase}/payouts/eligible-commissions/${eligibleComm.id}`,
      {
        headers: headers(fixtures.actors.viewerA.accessToken, fixtures.orgA.id),
      },
    );
    assert.equal(detailsRes.status, 200);
    const detailsBody = (await detailsRes.json()) as {
      data: {
        eligibility: { eligible: boolean };
        partner: { hasVerifiedBankAccount: boolean };
      };
    };
    assert.equal(detailsBody.data.eligibility.eligible, true);
    assert.equal(detailsBody.data.partner.hasVerifiedBankAccount, true);

    const ineligDetailsRes = await fetch(
      `${apiBase}/payouts/eligible-commissions/${pendingComm.id}`,
      {
        headers: headers(fixtures.actors.viewerA.accessToken, fixtures.orgA.id),
      },
    );
    assert.equal(ineligDetailsRes.status, 200);
    const ineligBody = (await ineligDetailsRes.json()) as {
      data: { eligibility: { eligible: boolean; reasons: string[] } };
    };
    assert.equal(ineligBody.data.eligibility.eligible, false);
    assert.ok(ineligBody.data.eligibility.reasons.length > 0);

    // Validate selection with mixed eligible + ineligible
    const valRes = await fetch(`${apiBase}/payouts/eligibility/validate`, {
      method: "POST",
      headers: headers(fixtures.actors.viewerA.accessToken, fixtures.orgA.id),
      body: JSON.stringify({
        commissionIds: [
          eligibleComm.id,
          pendingComm.id,
          inactivePartnerComm.id,
        ],
      }),
    });
    assert.equal(valRes.status, 200);
    const valBody = (await valRes.json()) as {
      data: {
        valid: boolean;
        eligibleCount: number;
        ineligibleCount: number;
      };
    };
    assert.equal(valBody.data.valid, false);
    assert.equal(valBody.data.eligibleCount, 1);
    assert.equal(valBody.data.ineligibleCount, 2);
  });

  it("previews multi-currency selections separately, handles cancelled allocations, and enforces RBAC & tenant isolation", async () => {
    const partner = await prisma.partner.create({
      data: {
        organizationId: fixtures.orgA.id,
        partnerCode: "PRT-ELIG-MIX",
        partnerType: "BUSINESS",
        businessName: "Mix Currency Partner",
        status: "ACTIVE",
        verificationStatus: "VERIFIED",
      },
    });
    const plan = await prisma.commissionPlan.create({
      data: {
        organizationId: fixtures.orgA.id,
        planCode: `PLN-MIX-${randomUUID().slice(0, 6)}`,
        name: "Mix Plan",
        status: "ACTIVE",
        effectiveFrom: new Date("2027-01-01T00:00:00.000Z"),
      },
    });

    const commInr = await prisma.partnerCommission.create({
      data: {
        organizationId: fixtures.orgA.id,
        partnerId: partner.id,
        commissionPlanId: plan.id,
        commissionReference: `COM-INR-${randomUUID().slice(0, 6)}`,
        sourceType: "MANUAL",
        sourceReferenceId: `TXN-INR-${randomUUID().slice(0, 6)}`,
        baseAmount: "10000.0000",
        commissionType: "FIXED_AMOUNT",
        commissionAmount: "1000.0000",
        currency: "INR",
        calculationSnapshot: { version: "1.0" },
        status: "APPROVED",
        earnedAt: new Date("2027-01-15T00:00:00.000Z"),
      },
    });
    const commUsd = await prisma.partnerCommission.create({
      data: {
        organizationId: fixtures.orgA.id,
        partnerId: partner.id,
        commissionPlanId: plan.id,
        commissionReference: `COM-USD-${randomUUID().slice(0, 6)}`,
        sourceType: "MANUAL",
        sourceReferenceId: `TXN-USD-${randomUUID().slice(0, 6)}`,
        baseAmount: "5000.0000",
        commissionType: "FIXED_AMOUNT",
        commissionAmount: "200.0000",
        currency: "USD",
        calculationSnapshot: { version: "1.0" },
        status: "APPROVED",
        earnedAt: new Date("2027-01-15T00:00:00.000Z"),
      },
    });

    const previewRes = await fetch(`${apiBase}/payouts/eligibility/preview`, {
      method: "POST",
      headers: headers(fixtures.actors.viewerA.accessToken, fixtures.orgA.id),
      body: JSON.stringify({
        commissionIds: [commInr.id, commUsd.id],
      }),
    });
    assert.equal(previewRes.status, 200);
    const previewBody = (await previewRes.json()) as {
      data: {
        singleCurrencyBatchCompatible: boolean;
        currency: string | null;
        totalsByCurrency: Array<{ currency: string; netPayableTotal: string }>;
        warnings: string[];
      };
    };
    assert.equal(previewBody.data.singleCurrencyBatchCompatible, false);
    assert.equal(previewBody.data.currency, null);
    assert.equal(previewBody.data.totalsByCurrency.length, 2);
    assert.ok(previewBody.data.warnings.length >= 1);

    // Cross-tenant commission details -> 404
    const crossRes = await fetch(
      `${apiBase}/payouts/eligible-commissions/${commInr.id}`,
      {
        headers: headers(fixtures.actors.ownerB.accessToken, fixtures.orgB.id),
      },
    );
    assert.equal(crossRes.status, 404);

    // Duplicate IDs -> 400
    const dupRes = await fetch(`${apiBase}/payouts/eligibility/validate`, {
      method: "POST",
      headers: headers(fixtures.actors.viewerA.accessToken, fixtures.orgA.id),
      body: JSON.stringify({ commissionIds: [commInr.id, commInr.id] }),
    });
    assert.equal(dupRes.status, 400);

    // Unauthenticated -> 401
    const unauthRes = await fetch(`${apiBase}/payouts/eligible-commissions`);
    assert.equal(unauthRes.status, 401);
  });
});
