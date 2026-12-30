import "../../../test/test-env.js";
import { after, describe, it } from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { prisma } from "../../../infrastructure/database/prisma.js";
import { seedDevelopmentCommissions } from "../commission.seed.js";

describe("Phase 7.1 — Commission Management Database Constraints & Integrity", () => {
  const createdOrgIds: string[] = [];
  const createdUserIds: string[] = [];

  after(async () => {
    if (createdOrgIds.length > 0) {
      await prisma.commissionActivity.deleteMany({
        where: { organizationId: { in: createdOrgIds } },
      });
      await prisma.commissionStatusHistory.deleteMany({
        where: { organizationId: { in: createdOrgIds } },
      });
      await prisma.commissionAdjustment.deleteMany({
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
        name: `Com Test ${label} ${suffix}`,
        slug: `com-test-${label.toLowerCase()}-${suffix}`,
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
        email: `com-${label.toLowerCase()}-${suffix}@finflow.test`,
        passwordHash: "$argon2id$v=19$m=19456,t=2,p=1$test$test",
      },
    });
    createdUserIds.push(user.id);
    return user;
  }

  it("enforces planCode uniqueness per organization and allows the same code across organizations", async () => {
    const orgA = await createTestOrg("OrgA");
    const orgB = await createTestOrg("OrgB");

    const planA = await prisma.commissionPlan.create({
      data: {
        organizationId: orgA.id,
        planCode: "PLAN-001",
        name: "Org A Plan",
        effectiveFrom: new Date("2026-01-01T00:00:00.000Z"),
      },
    });

    const planB = await prisma.commissionPlan.create({
      data: {
        organizationId: orgB.id,
        planCode: "PLAN-001",
        name: "Org B Plan",
        effectiveFrom: new Date("2026-01-01T00:00:00.000Z"),
      },
    });

    assert.equal(planA.planCode, planB.planCode);

    await assert.rejects(
      () =>
        prisma.commissionPlan.create({
          data: {
            organizationId: orgA.id,
            planCode: "PLAN-001",
            name: "Duplicate Plan",
            effectiveFrom: new Date("2026-01-01T00:00:00.000Z"),
          },
        }),
      (err: unknown) =>
        typeof err === "object" &&
        err !== null &&
        "code" in err &&
        (err as { code?: string }).code === "P2002",
    );
  });

  it("prevents cross-organization references via composite foreign keys and preserves Decimal(18,4) precision", async () => {
    const orgA = await createTestOrg("IsoA");
    const orgB = await createTestOrg("IsoB");
    const userA = await createTestUser("UserA");

    const partnerA = await prisma.partner.create({
      data: {
        organizationId: orgA.id,
        partnerCode: "PRT-COM-001",
        partnerType: "INDIVIDUAL",
        firstName: "Aarav",
        lastName: "Mehta",
        status: "ACTIVE",
        verificationStatus: "VERIFIED",
        createdBy: userA.id,
      },
    });

    const planA = await prisma.commissionPlan.create({
      data: {
        organizationId: orgA.id,
        planCode: "PLAN-ISO-A",
        name: "Plan Iso A",
        status: "ACTIVE",
        effectiveFrom: new Date("2026-01-01T00:00:00.000Z"),
        createdBy: userA.id,
      },
    });

    const ruleA = await prisma.commissionRule.create({
      data: {
        organizationId: orgA.id,
        commissionPlanId: planA.id,
        name: "10% Rule",
        calculationType: "PERCENTAGE",
        commissionValue: "10.0000",
        priority: 10,
      },
    });

    // Cross-tenant PartnerCommission referencing OrgA partner from OrgB must fail FK constraint (P2003)
    await assert.rejects(
      () =>
        prisma.partnerCommission.create({
          data: {
            organizationId: orgB.id,
            partnerId: partnerA.id,
            commissionPlanId: planA.id,
            commissionRuleId: ruleA.id,
            commissionReference: "COM-CROSS-001",
            sourceType: "INVOICE",
            sourceReferenceId: "INV-CROSS-001",
            baseAmount: "1000.0000",
            commissionType: "PERCENTAGE",
            commissionRate: "10.0000",
            commissionAmount: "100.0000",
            calculationSnapshot: { source: "test" },
            earnedAt: new Date("2026-06-01T00:00:00.000Z"),
          },
        }),
      (err: unknown) =>
        typeof err === "object" &&
        err !== null &&
        "code" in err &&
        (err as { code?: string }).code === "P2003",
    );

    // Valid OrgA PartnerCommission with exact 4-decimal precision
    const commission = await prisma.partnerCommission.create({
      data: {
        organizationId: orgA.id,
        partnerId: partnerA.id,
        commissionPlanId: planA.id,
        commissionRuleId: ruleA.id,
        commissionReference: "COM-000001",
        sourceType: "INVOICE",
        sourceReferenceId: "INV-000001",
        sourceReferenceCode: "INV-2026-001",
        baseAmount: "12345.6789",
        commissionType: "PERCENTAGE",
        commissionRate: "10.0000",
        commissionAmount: "1234.5679",
        calculationSnapshot: {
          planCode: planA.planCode,
          ruleName: ruleA.name,
          roundingMode: "ROUND_HALF_EVEN",
        },
        earnedAt: new Date("2026-06-01T00:00:00.000Z"),
        createdBy: userA.id,
      },
    });

    assert.equal(commission.baseAmount.toFixed(4), "12345.6789");
    assert.equal(commission.commissionAmount.toFixed(4), "1234.5679");

    // Duplicate (organizationId, partnerId, sourceType, sourceReferenceId, commissionRuleId) must fail (P2002)
    await assert.rejects(
      () =>
        prisma.partnerCommission.create({
          data: {
            organizationId: orgA.id,
            partnerId: partnerA.id,
            commissionPlanId: planA.id,
            commissionRuleId: ruleA.id,
            commissionReference: "COM-000002",
            sourceType: "INVOICE",
            sourceReferenceId: "INV-000001",
            baseAmount: "12345.6789",
            commissionType: "PERCENTAGE",
            commissionRate: "10.0000",
            commissionAmount: "1234.5679",
            calculationSnapshot: { duplicate: true },
            earnedAt: new Date("2026-06-01T00:00:00.000Z"),
          },
        }),
      (err: unknown) =>
        typeof err === "object" &&
        err !== null &&
        "code" in err &&
        (err as { code?: string }).code === "P2002",
    );

    // Restrict deletion of plan referenced by PartnerCommission (P2003)
    await assert.rejects(
      () => prisma.commissionPlan.delete({ where: { id: planA.id } }),
      (err: unknown) =>
        typeof err === "object" &&
        err !== null &&
        "code" in err &&
        (err as { code?: string }).code === "P2003",
    );

    // Create adjustment, status history, and activity records
    const adjustment = await prisma.commissionAdjustment.create({
      data: {
        organizationId: orgA.id,
        partnerCommissionId: commission.id,
        adjustmentReference: "ADJ-000001",
        adjustmentType: "ADDITION",
        amount: "250.0000",
        reason: "Partner tier bonus",
        requestedBy: userA.id,
      },
    });
    assert.equal(adjustment.amount.toFixed(4), "250.0000");

    const history = await prisma.commissionStatusHistory.create({
      data: {
        organizationId: orgA.id,
        partnerCommissionId: commission.id,
        previousStatus: null,
        newStatus: "DRAFT",
        changedBy: userA.id,
        reason: "Initial commission generation",
      },
    });
    assert.equal(history.newStatus, "DRAFT");

    const activity = await prisma.commissionActivity.create({
      data: {
        organizationId: orgA.id,
        partnerCommissionId: commission.id,
        actorUserId: userA.id,
        activityType: "COMMISSION_CREATED",
        description: "Created commission COM-000001",
      },
    });
    assert.equal(activity.activityType, "COMMISSION_CREATED");
  });

  it("runs seedDevelopmentCommissions idempotently", async () => {
    const org = await createTestOrg("Seed");
    const user = await createTestUser("SeedUser");

    const first = await seedDevelopmentCommissions(org.id, user.id, prisma);
    const second = await seedDevelopmentCommissions(org.id, user.id, prisma);

    assert.equal(first.plansSeeded, 2);
    assert.equal(first.rulesSeeded, 3);
    assert.equal(second.plansSeeded, 2);
    assert.equal(second.rulesSeeded, 3);

    const planCount = await prisma.commissionPlan.count({
      where: { organizationId: org.id },
    });
    const ruleCount = await prisma.commissionRule.count({
      where: { organizationId: org.id },
    });
    assert.equal(planCount, 2);
    assert.equal(ruleCount, 3);
  });
});
