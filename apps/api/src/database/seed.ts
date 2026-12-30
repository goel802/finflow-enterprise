import "dotenv/config";
import { normalizeEmail } from "../common/utils/auth-crypto.js";
import { disconnectDatabase, prisma } from "../infrastructure/database/prisma.js";
import { hashPassword } from "../modules/auth/password.service.js";
import { seedDevelopmentCustomers } from "../modules/customers/customer.seed.js";
import { seedDevelopmentPartners } from "../modules/partners/partner.seed.js";
import { seedDevelopmentCommissions } from "../modules/commissions/commission.seed.js";

async function seed(): Promise<void> {
  const adminEmail = normalizeEmail(
    process.env.SEED_ADMIN_EMAIL ?? "admin@finflow.local",
  );
  const adminPassword =
    process.env.SEED_ADMIN_PASSWORD ?? "FinFlowAdmin!2026";
  const adminFirstName = (process.env.SEED_ADMIN_FIRST_NAME ?? "FinFlow").trim();
  const adminLastName = (process.env.SEED_ADMIN_LAST_NAME ?? "Admin").trim();

  const orgName = (process.env.SEED_ORG_NAME ?? "FinFlow Enterprise").trim();
  const orgSlug = (process.env.SEED_ORG_SLUG ?? "finflow-enterprise")
    .trim()
    .toLowerCase();

  if (adminPassword.length < 12) {
    throw new Error("SEED_ADMIN_PASSWORD must be at least 12 characters long.");
  }

  const passwordHash = await hashPassword(adminPassword);
  const now = new Date();

  const organization = await prisma.organization.upsert({
    where: { slug: orgSlug },
    update: {
      name: orgName,
      status: "ACTIVE",
    },
    create: {
      name: orgName,
      slug: orgSlug,
      status: "ACTIVE",
    },
  });

  const user = await prisma.user.upsert({
    where: { email: adminEmail },
    update: {
      firstName: adminFirstName,
      lastName: adminLastName,
      passwordHash,
      status: "ACTIVE",
      emailVerifiedAt: now,
    },
    create: {
      firstName: adminFirstName,
      lastName: adminLastName,
      email: adminEmail,
      passwordHash,
      status: "ACTIVE",
      emailVerifiedAt: now,
    },
  });

  await prisma.organizationMembership.upsert({
    where: {
      userId_organizationId: {
        userId: user.id,
        organizationId: organization.id,
      },
    },
    update: {
      status: "ACTIVE",
      joinedAt: now,
    },
    create: {
      userId: user.id,
      organizationId: organization.id,
      status: "ACTIVE",
      joinedAt: now,
    },
  });

  if (process.env.NODE_ENV !== "production") {
    const customerSeed = await seedDevelopmentCustomers(
      organization.id,
      user.id,
      prisma,
    );
    console.log(
      `- Dev Customers: ${customerSeed.customersSeeded} customers, ${customerSeed.addressesSeeded} addresses, ${customerSeed.contactsSeeded} contacts, ${customerSeed.activitiesSeeded} activities`,
    );

    const partnerSeed = await seedDevelopmentPartners(
      organization.id,
      user.id,
      prisma,
    );
    console.log(
      `- Dev Partners:  ${partnerSeed.partnersSeeded} partners, ${partnerSeed.addressesSeeded} addresses, ${partnerSeed.contactsSeeded} contacts, ${partnerSeed.documentsSeeded} docs, ${partnerSeed.bankAccountsSeeded} bank accounts`,
    );

    const commissionSeed = await seedDevelopmentCommissions(
      organization.id,
      user.id,
      prisma,
    );
    console.log(
      `- Dev Commissions: ${commissionSeed.plansSeeded} plans, ${commissionSeed.rulesSeeded} rules`,
    );
  }

  console.log("Database seed completed successfully:");
  console.log(`- Organization: ${organization.name} (${organization.slug})`);
  console.log(`- Admin User:   ${user.email} (${user.id})`);
}

seed()
  .catch((error) => {
    console.error("Database seed failed:", error);
    process.exitCode = 1;
  })
  .finally(async () => {
    await disconnectDatabase();
  });
