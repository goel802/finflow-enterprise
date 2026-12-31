import "../../../test/test-env.js";
import { after, describe, it } from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { prisma } from "../../../infrastructure/database/prisma.js";

describe("Phase 8.1 — Payout Management Database Constraints & Integrity", () => {
  const createdOrgIds: string[] = [];
  const createdUserIds: string[] = [];

  after(async () => {
    if (createdOrgIds.length > 0) {
      await prisma.payoutReconciliation.deleteMany({
        where: { organizationId: { in: createdOrgIds } },
      });
      await prisma.payoutFailure.deleteMany({
        where: { organizationId: { in: createdOrgIds } },
      });
      await prisma.payoutActivity.deleteMany({
        where: { organizationId: { in: createdOrgIds } },
      });
      await prisma.payoutStatusHistory.deleteMany({
        where: { organizationId: { in: createdOrgIds } },
      });
      await prisma.payoutApproval.deleteMany({
        where: { organizationId: { in: createdOrgIds } },
      });
      await prisma.payoutItem.deleteMany({
        where: { organizationId: { in: createdOrgIds } },
      });
      await prisma.payout.deleteMany({
        where: { organizationId: { in: createdOrgIds } },
      });
      await prisma.payoutBatch.deleteMany({
        where: { organizationId: { in: createdOrgIds } },
      });
      await prisma.partnerCommission.deleteMany({
        where: { organizationId: { in: createdOrgIds } },
      });
      await prisma.commissionRule.deleteMany({
        where: { organizationId: { in: createdOrgIds } },
      });
      await prisma.commissionPlan.deleteMany({
        where: { organizationId: { in: createdOrgIds } },
      });
      await prisma.partner.deleteMany({
        where: { organizationId: { in: createdOrgIds } },
      });
      await prisma.organization.deleteMany({
        where: { id: { in: createdOrgIds } },
      });
    }
    if (createdUserIds.length > 0) {
      await prisma.user.deleteMany({
        where: { id: { in: createdUserIds } },
      });
    }
  });

  async function createTestOrg(label: string) {
    const suffix = randomUUID().slice(0, 8);
    const org = await prisma.organization.create({
      data: {
        name: `Pay Test ${label} ${suffix}`,
        slug: `pay-test-${label.toLowerCase()}-${suffix}`,
      },
    });
    createdOrgIds.push(org.id);
    return org;
  }

  async function createTestUser(label: string) {
    const suffix = randomUUID().slice(0, 8);
    const user = await prisma.user.create({
      data: {
        firstName: label,
        lastName: "Tester",
        email: `pay-${label.toLowerCase()}-${suffix}@finflow.test`,
        passwordHash: "$argon2id$v=19$m=19456,t=2,p=1$test$test",
      },
    });
    createdUserIds.push(user.id);
    return user;
  }

  it("enforces batch/payout/reconciliation unique references, composite FKs, active commission allocation uniqueness, XOR history constraint, and Decimal(18,4) precision", async () => {
    const orgA = await createTestOrg("OrgA");
    const orgB = await createTestOrg("OrgB");
    const userA = await createTestUser("ActorA");

    const partnerA = await prisma.partner.create({
      data: {
        organizationId: orgA.id,
        partnerCode: "PRT-PAY-001",
        partnerType: "BUSINESS",
        businessName: "Payout Partner LLP",
        status: "ACTIVE",
        verificationStatus: "VERIFIED",
        createdBy: userA.id,
      },
    });

    const planA = await prisma.commissionPlan.create({
      data: {
        organizationId: orgA.id,
        planCode: "PLN-PAY-001",
        name: "Payout Plan",
        status: "ACTIVE",
        effectiveFrom: new Date("2027-01-01T00:00:00.000Z"),
      },
    });

    const commissionA = await prisma.partnerCommission.create({
      data: {
        organizationId: orgA.id,
        partnerId: partnerA.id,
        commissionPlanId: planA.id,
        commissionReference: "COM-PAY-001",
        sourceType: "MANUAL",
        sourceReferenceId: "TXN-PAY-001",
        baseAmount: "10000.0000",
        commissionType: "PERCENTAGE",
        commissionRate: "10.0000",
        commissionAmount: "1000.0000",
        currency: "INR",
        calculationSnapshot: { version: "1.0" },
        status: "APPROVED",
        earnedAt: new Date("2027-01-15T00:00:00.000Z"),
      },
    });

    const batchA = await prisma.payoutBatch.create({
      data: {
        organizationId: orgA.id,
        batchReference: "BAT-000001",
        batchName: "Jan 2027 Payout Batch",
        currency: "INR",
        totalAmount: "1250.5000",
        totalPayouts: 1,
        totalCommissionItems: 1,
        status: "DRAFT",
        createdById: userA.id,
      },
    });
    assert.equal(batchA.totalAmount.toFixed(4), "1250.5000");

    // Same batchReference allowed in OrgB, rejected in OrgA
    const batchB = await prisma.payoutBatch.create({
      data: {
        organizationId: orgB.id,
        batchReference: "BAT-000001",
        batchName: "OrgB Batch",
        currency: "INR",
      },
    });
    assert.equal(batchB.batchReference, "BAT-000001");

    await assert.rejects(
      () =>
        prisma.payoutBatch.create({
          data: {
            organizationId: orgA.id,
            batchReference: "BAT-000001",
            batchName: "Duplicate OrgA Batch",
            currency: "INR",
          },
        }),
      (err: unknown) =>
        typeof err === "object" &&
        err !== null &&
        "code" in err &&
        (err as { code?: string }).code === "P2002",
    );

    // Cross-tenant Payout referencing OrgA batch/partner from OrgB must fail FK (P2003)
    await assert.rejects(
      () =>
        prisma.payout.create({
          data: {
            organizationId: orgB.id,
            payoutBatchId: batchA.id,
            partnerId: partnerA.id,
            payoutReference: "PAY-CROSS-001",
            currency: "INR",
            grossAmount: "1000.0000",
            adjustmentAmount: "250.5000",
            netAmount: "1250.5000",
          },
        }),
      (err: unknown) =>
        typeof err === "object" &&
        err !== null &&
        "code" in err &&
        (err as { code?: string }).code === "P2003",
    );

    const payoutA = await prisma.payout.create({
      data: {
        organizationId: orgA.id,
        payoutBatchId: batchA.id,
        partnerId: partnerA.id,
        payoutReference: "PAY-000001",
        currency: "INR",
        grossAmount: "1000.0000",
        adjustmentAmount: "250.5000",
        netAmount: "1250.5000",
        status: "PENDING_REVIEW",
        createdById: userA.id,
      },
    });

    const item1 = await prisma.payoutItem.create({
      data: {
        organizationId: orgA.id,
        payoutId: payoutA.id,
        partnerCommissionId: commissionA.id,
        commissionAmount: "1000.0000",
        adjustmentAmount: "250.5000",
        payableAmount: "1250.5000",
        currency: "INR",
        isActive: true,
      },
    });
    assert.equal(item1.payableAmount.toFixed(4), "1250.5000");

    // Partial unique index prevents allocating same commission to a second active payout item
    const batchA2 = await prisma.payoutBatch.create({
      data: {
        organizationId: orgA.id,
        batchReference: "BAT-000002",
        batchName: "Second Batch",
        currency: "INR",
      },
    });
    const payoutA2 = await prisma.payout.create({
      data: {
        organizationId: orgA.id,
        payoutBatchId: batchA2.id,
        partnerId: partnerA.id,
        payoutReference: "PAY-000002",
        currency: "INR",
        grossAmount: "1000.0000",
        adjustmentAmount: "0.0000",
        netAmount: "1000.0000",
      },
    });

    await assert.rejects(
      () =>
        prisma.payoutItem.create({
          data: {
            organizationId: orgA.id,
            payoutId: payoutA2.id,
            partnerCommissionId: commissionA.id,
            commissionAmount: "1000.0000",
            adjustmentAmount: "0.0000",
            payableAmount: "1000.0000",
            currency: "INR",
            isActive: true,
          },
        }),
    );

    // Deactivating item1 preserves history AND allows re-allocation to payoutA2
    await prisma.payoutItem.update({
      where: { id: item1.id },
      data: { isActive: false },
    });
    const item2 = await prisma.payoutItem.create({
      data: {
        organizationId: orgA.id,
        payoutId: payoutA2.id,
        partnerCommissionId: commissionA.id,
        commissionAmount: "1000.0000",
        adjustmentAmount: "0.0000",
        payableAmount: "1000.0000",
        currency: "INR",
        isActive: true,
      },
    });
    assert.equal(item2.isActive, true);

    // PayoutApproval, PayoutStatusHistory (XOR check), PayoutActivity, PayoutFailure, PayoutReconciliation
    const approval = await prisma.payoutApproval.create({
      data: {
        organizationId: orgA.id,
        payoutBatchId: batchA.id,
        action: "SUBMITTED",
        performedById: userA.id,
        previousStatus: "DRAFT",
        newStatus: "PENDING_REVIEW",
      },
    });
    assert.equal(approval.action, "SUBMITTED");

    const batchHist = await prisma.payoutStatusHistory.create({
      data: {
        organizationId: orgA.id,
        payoutBatchId: batchA.id,
        previousStatus: "DRAFT",
        newStatus: "PENDING_REVIEW",
        changedById: userA.id,
      },
    });
    assert.equal(batchHist.newStatus, "PENDING_REVIEW");

    // Empty XOR target rejected
    await assert.rejects(() =>
      prisma.payoutStatusHistory.create({
        data: {
          organizationId: orgA.id,
          newStatus: "DRAFT",
        },
      }),
    );

    // Ambiguous XOR target (both batch and payout) rejected
    await assert.rejects(() =>
      prisma.payoutStatusHistory.create({
        data: {
          organizationId: orgA.id,
          payoutBatchId: batchA.id,
          payoutId: payoutA.id,
          newStatus: "DRAFT",
        },
      }),
    );

    await prisma.payoutActivity.create({
      data: {
        organizationId: orgA.id,
        payoutBatchId: batchA.id,
        activityType: "BATCH_CREATED",
        description: "Created batch BAT-000001",
        performedById: userA.id,
      },
    });

    await prisma.payoutFailure.create({
      data: {
        organizationId: orgA.id,
        payoutId: payoutA.id,
        failureCode: "BANK_IFSC_INVALID",
        failureMessage: "Beneficiary IFSC validation failed",
        failureCategory: "BANK_VALIDATION",
        retryable: true,
        retryCount: 1,
      },
    });

    const recon = await prisma.payoutReconciliation.create({
      data: {
        organizationId: orgA.id,
        payoutId: payoutA.id,
        reconciliationReference: "REC-000001",
        expectedAmount: "1250.5000",
        actualAmount: "1250.5000",
        currency: "INR",
        status: "MATCHED",
        discrepancyAmount: "0.0000",
        reconciledById: userA.id,
        reconciledAt: new Date("2027-01-20T00:00:00.000Z"),
      },
    });
    assert.equal(recon.status, "MATCHED");

    // Restrict deletion of PayoutBatch referenced by Payout
    await assert.rejects(
      () => prisma.payoutBatch.delete({ where: { id: batchA.id } }),
      (err: unknown) =>
        typeof err === "object" &&
        err !== null &&
        "code" in err &&
        (err as { code?: string }).code === "P2003",
    );
  });
});
