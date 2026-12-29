import type { PrismaClient } from "../../generated/prisma/client.js";
import { prisma } from "../../infrastructure/database/prisma.js";

export interface SeedCustomerFixtureResult {
  customersSeeded: number;
  addressesSeeded: number;
  contactsSeeded: number;
  activitiesSeeded: number;
}

/**
 * Idempotently seeds realistic development customer records, addresses,
 * contacts, and activity history for a single organization.
 * Refuses to run when NODE_ENV === "production".
 */
export async function seedDevelopmentCustomers(
  organizationId: string,
  actorUserId: string,
  db: PrismaClient = prisma,
): Promise<SeedCustomerFixtureResult> {
  if (process.env.NODE_ENV === "production") {
    throw new Error(
      "Refusing to seed development customer fixtures in production.",
    );
  }

  const archivedAt = new Date("2026-12-01T10:00:00.000Z");

  const individualActive = await db.customer.upsert({
    where: {
      organizationId_customerCode: {
        organizationId,
        customerCode: "CUST-IND-001",
      },
    },
    update: {
      customerType: "INDIVIDUAL",
      firstName: "Aarav",
      lastName: "Mehta",
      businessName: null,
      email: "aarav.mehta@example.test",
      phone: "+91-98200-11223",
      taxId: "IND-PAN-1001",
      status: "ACTIVE",
      notes: "Preferred individual advisory client.",
      updatedBy: actorUserId,
      deletedAt: null,
    },
    create: {
      organizationId,
      customerCode: "CUST-IND-001",
      customerType: "INDIVIDUAL",
      firstName: "Aarav",
      lastName: "Mehta",
      email: "aarav.mehta@example.test",
      phone: "+91-98200-11223",
      taxId: "IND-PAN-1001",
      status: "ACTIVE",
      notes: "Preferred individual advisory client.",
      createdBy: actorUserId,
      updatedBy: actorUserId,
    },
  });

  const individualInactive = await db.customer.upsert({
    where: {
      organizationId_customerCode: {
        organizationId,
        customerCode: "CUST-IND-002",
      },
    },
    update: {
      customerType: "INDIVIDUAL",
      firstName: "Priya",
      lastName: "Nair",
      businessName: null,
      email: "priya.nair@example.test",
      phone: "+91-98200-44556",
      status: "INACTIVE",
      notes: "Temporarily paused seasonal account.",
      updatedBy: actorUserId,
      deletedAt: null,
    },
    create: {
      organizationId,
      customerCode: "CUST-IND-002",
      customerType: "INDIVIDUAL",
      firstName: "Priya",
      lastName: "Nair",
      email: "priya.nair@example.test",
      phone: "+91-98200-44556",
      status: "INACTIVE",
      notes: "Temporarily paused seasonal account.",
      createdBy: actorUserId,
      updatedBy: actorUserId,
    },
  });

  const businessActive = await db.customer.upsert({
    where: {
      organizationId_customerCode: {
        organizationId,
        customerCode: "CUST-BUS-001",
      },
    },
    update: {
      customerType: "BUSINESS",
      firstName: null,
      lastName: null,
      businessName: "Apex Logistics Pvt Ltd",
      email: "billing@apexlogistics.example.test",
      phone: "+91-22-4001-9000",
      taxId: "27AABCA1234F1Z5",
      status: "ACTIVE",
      notes: "Enterprise freight partner with monthly consolidated invoicing.",
      updatedBy: actorUserId,
      deletedAt: null,
    },
    create: {
      organizationId,
      customerCode: "CUST-BUS-001",
      customerType: "BUSINESS",
      businessName: "Apex Logistics Pvt Ltd",
      email: "billing@apexlogistics.example.test",
      phone: "+91-22-4001-9000",
      taxId: "27AABCA1234F1Z5",
      status: "ACTIVE",
      notes: "Enterprise freight partner with monthly consolidated invoicing.",
      createdBy: actorUserId,
      updatedBy: actorUserId,
    },
  });

  const businessArchived = await db.customer.upsert({
    where: {
      organizationId_customerCode: {
        organizationId,
        customerCode: "CUST-BUS-002",
      },
    },
    update: {
      customerType: "BUSINESS",
      firstName: null,
      lastName: null,
      businessName: "Legacy Retail Corp",
      email: "accounts@legacyretail.example.test",
      phone: "+91-80-3300-1100",
      taxId: "29AABCL9876K1Z2",
      status: "ARCHIVED",
      notes: "Archived after contract wind-down; retain historical ledger.",
      updatedBy: actorUserId,
      deletedAt: archivedAt,
    },
    create: {
      organizationId,
      customerCode: "CUST-BUS-002",
      customerType: "BUSINESS",
      businessName: "Legacy Retail Corp",
      email: "accounts@legacyretail.example.test",
      phone: "+91-80-3300-1100",
      taxId: "29AABCL9876K1Z2",
      status: "ARCHIVED",
      notes: "Archived after contract wind-down; retain historical ledger.",
      createdBy: actorUserId,
      updatedBy: actorUserId,
      deletedAt: archivedAt,
    },
  });

  const addressSeeds = [
    {
      id: "11111111-1111-4111-8111-111111111001",
      customerId: individualActive.id,
      addressType: "BILLING" as const,
      addressLine1: "402 Seaface Residency, Worli",
      addressLine2: "Near Worli Sea Link",
      city: "Mumbai",
      state: "Maharashtra",
      postalCode: "400018",
      country: "India",
      isDefault: true,
    },
    {
      id: "11111111-1111-4111-8111-111111111002",
      customerId: businessActive.id,
      addressType: "BUSINESS" as const,
      addressLine1: "Tower B, 9th Floor, Bandra Kurla Complex",
      addressLine2: "G Block",
      city: "Mumbai",
      state: "Maharashtra",
      postalCode: "400051",
      country: "India",
      isDefault: true,
    },
    {
      id: "11111111-1111-4111-8111-111111111003",
      customerId: businessActive.id,
      addressType: "BILLING" as const,
      addressLine1: "Accounts Payable Wing, Plot 14, MIDC",
      addressLine2: "Andheri East",
      city: "Mumbai",
      state: "Maharashtra",
      postalCode: "400093",
      country: "India",
      isDefault: true,
    },
    {
      id: "11111111-1111-4111-8111-111111111004",
      customerId: businessActive.id,
      addressType: "SHIPPING" as const,
      addressLine1: "Warehouse 7, Bhiwandi Logistics Park",
      addressLine2: null,
      city: "Thane",
      state: "Maharashtra",
      postalCode: "421302",
      country: "India",
      isDefault: false,
    },
  ];

  for (const addr of addressSeeds) {
    await db.customerAddress.upsert({
      where: { id: addr.id },
      update: {
        addressType: addr.addressType,
        addressLine1: addr.addressLine1,
        addressLine2: addr.addressLine2,
        city: addr.city,
        state: addr.state,
        postalCode: addr.postalCode,
        country: addr.country,
        isDefault: addr.isDefault,
      },
      create: {
        ...addr,
        organizationId,
      },
    });
  }

  const contactSeeds = [
    {
      id: "22222222-2222-4222-8222-222222222001",
      customerId: businessActive.id,
      firstName: "Rohan",
      lastName: "Kulkarni",
      email: "rohan.kulkarni@apexlogistics.example.test",
      phone: "+91-98201-55001",
      designation: "VP Finance",
      isPrimary: true,
    },
    {
      id: "22222222-2222-4222-8222-222222222002",
      customerId: businessActive.id,
      firstName: "Neha",
      lastName: "Desai",
      email: "neha.desai@apexlogistics.example.test",
      phone: "+91-98201-55002",
      designation: "Accounts Payable Lead",
      isPrimary: false,
    },
    {
      id: "22222222-2222-4222-8222-222222222003",
      customerId: businessArchived.id,
      firstName: "Vikram",
      lastName: "Rao",
      email: "vikram.rao@legacyretail.example.test",
      phone: "+91-98450-11220",
      designation: "Finance Controller",
      isPrimary: true,
    },
  ];

  for (const contact of contactSeeds) {
    await db.customerContact.upsert({
      where: { id: contact.id },
      update: {
        firstName: contact.firstName,
        lastName: contact.lastName,
        email: contact.email,
        phone: contact.phone,
        designation: contact.designation,
        isPrimary: contact.isPrimary,
      },
      create: {
        ...contact,
        organizationId,
      },
    });
  }

  const activitySeeds = [
    {
      id: "33333333-3333-4333-8333-333333333001",
      customerId: individualActive.id,
      activityType: "CUSTOMER_CREATED" as const,
      description: "Created individual customer CUST-IND-001 (Aarav Mehta).",
      metadata: { customerCode: "CUST-IND-001", customerType: "INDIVIDUAL" },
    },
    {
      id: "33333333-3333-4333-8333-333333333002",
      customerId: individualInactive.id,
      activityType: "CUSTOMER_STATUS_CHANGED" as const,
      description: "Updated customer status from ACTIVE to INACTIVE.",
      metadata: { previousStatus: "ACTIVE", nextStatus: "INACTIVE" },
    },
    {
      id: "33333333-3333-4333-8333-333333333003",
      customerId: businessActive.id,
      activityType: "CUSTOMER_CREATED" as const,
      description:
        "Created business customer CUST-BUS-001 (Apex Logistics Pvt Ltd).",
      metadata: { customerCode: "CUST-BUS-001", customerType: "BUSINESS" },
    },
    {
      id: "33333333-3333-4333-8333-333333333004",
      customerId: businessActive.id,
      activityType: "CUSTOMER_ADDRESS_ADDED" as const,
      description: "Added default BILLING and BUSINESS addresses.",
      metadata: { addressCount: 3 },
    },
    {
      id: "33333333-3333-4333-8333-333333333005",
      customerId: businessActive.id,
      activityType: "CUSTOMER_CONTACT_ADDED" as const,
      description: "Added primary finance contact Rohan Kulkarni.",
      metadata: { primaryContactEmail: "rohan.kulkarni@apexlogistics.example.test" },
    },
    {
      id: "33333333-3333-4333-8333-333333333006",
      customerId: businessArchived.id,
      activityType: "CUSTOMER_ARCHIVED" as const,
      description: "Archived customer CUST-BUS-002; financial history retained.",
      metadata: { previousStatus: "ACTIVE", nextStatus: "ARCHIVED" },
    },
  ];

  for (const activity of activitySeeds) {
    await db.customerActivity.upsert({
      where: { id: activity.id },
      update: {
        activityType: activity.activityType,
        description: activity.description,
        metadata: activity.metadata,
      },
      create: {
        ...activity,
        organizationId,
        actorUserId,
      },
    });
  }

  return {
    customersSeeded: 4,
    addressesSeeded: addressSeeds.length,
    contactsSeeded: contactSeeds.length,
    activitiesSeeded: activitySeeds.length,
  };
}
