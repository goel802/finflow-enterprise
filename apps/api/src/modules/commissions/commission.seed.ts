import type { PrismaClient } from "../../generated/prisma/client.js";
import { prisma } from "../../infrastructure/database/prisma.js";

export interface SeedCommissionFixtureResult {
  plansSeeded: number;
  rulesSeeded: number;
}

/**
 * Idempotently seeds development-only CommissionPlan and CommissionRule fixtures.
 * Does not create fake approved/paid PartnerCommission ledger records and refuses to run in production.
 */
export async function seedDevelopmentCommissions(
  organizationId: string,
  actorUserId: string,
  db: PrismaClient = prisma,
): Promise<SeedCommissionFixtureResult> {
  if (process.env.NODE_ENV === "production") {
    throw new Error(
      "Refusing to seed development commission fixtures in production.",
    );
  }

  const effectiveFrom = new Date("2026-01-01T00:00:00.000Z");

  const standardPlan = await db.commissionPlan.upsert({
    where: {
      organizationId_planCode: {
        organizationId,
        planCode: "PLAN-STD-2026",
      },
    },
    update: {
      name: "Standard Partner Referral Plan 2026",
      description:
        "Default development commission plan with percentage and fixed-amount rules.",
      status: "ACTIVE",
      effectiveFrom,
      effectiveTo: null,
      updatedBy: actorUserId,
      deletedAt: null,
    },
    create: {
      organizationId,
      planCode: "PLAN-STD-2026",
      name: "Standard Partner Referral Plan 2026",
      description:
        "Default development commission plan with percentage and fixed-amount rules.",
      status: "ACTIVE",
      effectiveFrom,
      createdBy: actorUserId,
      updatedBy: actorUserId,
    },
  });

  const tieredPlan = await db.commissionPlan.upsert({
    where: {
      organizationId_planCode: {
        organizationId,
        planCode: "PLAN-TIER-2026",
      },
    },
    update: {
      name: "Enterprise Tiered Partner Plan 2026",
      description:
        "Development tiered volume commission plan (draft until activated).",
      status: "DRAFT",
      effectiveFrom,
      effectiveTo: null,
      updatedBy: actorUserId,
      deletedAt: null,
    },
    create: {
      organizationId,
      planCode: "PLAN-TIER-2026",
      name: "Enterprise Tiered Partner Plan 2026",
      description:
        "Development tiered volume commission plan (draft until activated).",
      status: "DRAFT",
      effectiveFrom,
      createdBy: actorUserId,
      updatedBy: actorUserId,
    },
  });

  const ruleSpecs = [
    {
      commissionPlanId: standardPlan.id,
      name: "Standard Invoice Percentage (10%)",
      description: "10% commission on eligible settled invoice base amount.",
      calculationType: "PERCENTAGE" as const,
      commissionValue: "10.0000",
      minimumAmount: "100.0000",
      maximumAmount: "50000.0000",
      priority: 10,
      conditions: {
        sourceTypes: ["INVOICE", "PAYMENT"],
        currency: "INR",
      },
      isActive: true,
    },
    {
      commissionPlanId: standardPlan.id,
      name: "Flat Referral Onboarding Bonus",
      description: "Fixed INR 2,500.0000 bonus for qualified referral.",
      calculationType: "FIXED_AMOUNT" as const,
      commissionValue: "2500.0000",
      minimumAmount: null,
      maximumAmount: null,
      priority: 20,
      conditions: {
        sourceTypes: ["REFERRAL"],
        currency: "INR",
      },
      isActive: true,
    },
    {
      commissionPlanId: tieredPlan.id,
      name: "Volume Tiered Enterprise Commission",
      description: "Progressive tiered percentage based on transaction baseAmount.",
      calculationType: "TIERED" as const,
      commissionValue: "0.0000",
      minimumAmount: "0.0000",
      maximumAmount: "250000.0000",
      priority: 10,
      conditions: {
        currency: "INR",
        tiers: [
          { minBaseAmount: "0.0000", maxBaseAmount: "100000.0000", ratePercent: "5.0000" },
          { minBaseAmount: "100000.0001", maxBaseAmount: "500000.0000", ratePercent: "8.0000" },
          { minBaseAmount: "500000.0001", maxBaseAmount: null, ratePercent: "12.0000" },
        ],
      },
      isActive: true,
    },
  ];

  let rulesSeeded = 0;
  for (const spec of ruleSpecs) {
    const existing = await db.commissionRule.findFirst({
      where: {
        organizationId,
        commissionPlanId: spec.commissionPlanId,
        name: spec.name,
      },
      select: { id: true },
    });

    if (existing) {
      await db.commissionRule.update({
        where: { id: existing.id },
        data: {
          description: spec.description,
          calculationType: spec.calculationType,
          commissionValue: spec.commissionValue,
          minimumAmount: spec.minimumAmount,
          maximumAmount: spec.maximumAmount,
          priority: spec.priority,
          conditions: spec.conditions,
          isActive: spec.isActive,
        },
      });
    } else {
      await db.commissionRule.create({
        data: {
          organizationId,
          ...spec,
        },
      });
    }
    rulesSeeded += 1;
  }

  return {
    plansSeeded: 2,
    rulesSeeded,
  };
}
