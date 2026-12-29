import "../../../test/test-env.js";
import { after, describe, it } from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { prisma } from "../../../infrastructure/database/prisma.js";
import {
  buildCustomerArchivePayload,
  isCustomerEligibleForNewFinancialRecords,
  validateCustomerProfile,
} from "../customer.validation.js";

describe("Phase 5.1 — Customer Management Database Constraints & Integrity", () => {
  const createdOrgIds: string[] = [];
  const createdUserIds: string[] = [];

  after(async () => {
    if (createdOrgIds.length > 0) {
      await prisma.customerActivity.deleteMany({
        where: { organizationId: { in: createdOrgIds } },
      });
      await prisma.customerContact.deleteMany({
        where: { organizationId: { in: createdOrgIds } },
      });
      await prisma.customerAddress.deleteMany({
        where: { organizationId: { in: createdOrgIds } },
      });
      await prisma.customer.deleteMany({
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
        name: `Cust Test ${label} ${suffix}`,
        slug: `cust-test-${label.toLowerCase()}-${suffix}`,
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
        email: `cust-${label.toLowerCase()}-${suffix}@finflow.test`,
        passwordHash: "$argon2id$v=19$m=19456,t=2,p=1$test$test",
      },
    });
    createdUserIds.push(user.id);
    return user;
  }

  it("enforces customerCode uniqueness within an organization and allows the same code across separate organizations", async () => {
    const orgA = await createTestOrg("OrgA");
    const orgB = await createTestOrg("OrgB");

    const custA = await prisma.customer.create({
      data: {
        organizationId: orgA.id,
        customerCode: "CUST-001",
        customerType: "INDIVIDUAL",
        firstName: "Alice",
        lastName: "Shah",
      },
    });
    assert.equal(custA.customerCode, "CUST-001");

    // Duplicate customerCode in same org must fail (P2002)
    await assert.rejects(
      () =>
        prisma.customer.create({
          data: {
            organizationId: orgA.id,
            customerCode: "CUST-001",
            customerType: "INDIVIDUAL",
            firstName: "Duplicate",
            lastName: "Shah",
          },
        }),
      (err: { code?: string }) => err.code === "P2002",
    );

    // Same customerCode in Org B must succeed
    const custB = await prisma.customer.create({
      data: {
        organizationId: orgB.id,
        customerCode: "CUST-001",
        customerType: "BUSINESS",
        businessName: "Org B Corp",
      },
    });
    assert.equal(custB.customerCode, "CUST-001");
    assert.equal(custB.organizationId, orgB.id);
  });

  it("validates INDIVIDUAL and BUSINESS customer structures at the application layer and allows non-unique emails across customers", async () => {
    const org = await createTestOrg("Validation");

    const validIndividual = validateCustomerProfile({
      customerCode: "IND-100",
      customerType: "INDIVIDUAL",
      firstName: "Kiran",
      lastName: "Patel",
      email: "shared@example.test",
    });
    assert.equal(validIndividual.customerType, "INDIVIDUAL");

    const validBusiness = validateCustomerProfile({
      customerCode: "BUS-100",
      customerType: "BUSINESS",
      businessName: "FinFlow Partner Ltd",
      email: "shared@example.test",
    });
    assert.equal(validBusiness.customerType, "BUSINESS");

    assert.throws(() =>
      validateCustomerProfile({
        customerCode: "IND-BAD",
        customerType: "INDIVIDUAL",
        firstName: "OnlyFirst",
      }),
    );

    assert.throws(() =>
      validateCustomerProfile({
        customerCode: "BUS-BAD",
        customerType: "BUSINESS",
        firstName: "NotABusinessName",
      }),
    );

    // Non-unique email across customers in the same org is allowed
    const c1 = await prisma.customer.create({
      data: {
        organizationId: org.id,
        customerCode: validIndividual.customerCode,
        customerType: validIndividual.customerType,
        firstName: validIndividual.firstName,
        lastName: validIndividual.lastName,
        email: validIndividual.email,
      },
    });
    const c2 = await prisma.customer.create({
      data: {
        organizationId: org.id,
        customerCode: validBusiness.customerCode,
        customerType: validBusiness.customerType,
        businessName: validBusiness.businessName,
        email: validBusiness.email,
      },
    });
    assert.equal(c1.email, c2.email);
  });

  it("rejects cross-organization CustomerAddress, CustomerContact, and CustomerActivity records at the database FK level", async () => {
    const orgA = await createTestOrg("CrossA");
    const orgB = await createTestOrg("CrossB");
    const user = await createTestUser("CrossActor");

    const customerA = await prisma.customer.create({
      data: {
        organizationId: orgA.id,
        customerCode: "CROSS-001",
        customerType: "BUSINESS",
        businessName: "Org A Customer",
        createdBy: user.id,
      },
    });

    // Same-org address, contact, and activity succeed
    const address = await prisma.customerAddress.create({
      data: {
        organizationId: orgA.id,
        customerId: customerA.id,
        addressType: "BILLING",
        addressLine1: "100 Main St",
        city: "Mumbai",
        country: "India",
        isDefault: true,
      },
    });
    assert.equal(address.organizationId, orgA.id);

    const contact = await prisma.customerContact.create({
      data: {
        organizationId: orgA.id,
        customerId: customerA.id,
        firstName: "Maya",
        lastName: "Verma",
        isPrimary: true,
      },
    });
    assert.equal(contact.organizationId, orgA.id);

    const activity = await prisma.customerActivity.create({
      data: {
        organizationId: orgA.id,
        customerId: customerA.id,
        actorUserId: user.id,
        activityType: "CUSTOMER_CREATED",
        description: "Customer created",
      },
    });
    assert.equal(activity.organizationId, orgA.id);

    // Cross-org address must fail (P2003)
    await assert.rejects(
      () =>
        prisma.customerAddress.create({
          data: {
            organizationId: orgB.id,
            customerId: customerA.id,
            addressType: "SHIPPING",
            addressLine1: "Cross Org St",
            city: "Delhi",
            country: "India",
          },
        }),
      (err: { code?: string }) => err.code === "P2003",
    );

    // Cross-org contact must fail (P2003)
    await assert.rejects(
      () =>
        prisma.customerContact.create({
          data: {
            organizationId: orgB.id,
            customerId: customerA.id,
            firstName: "Cross",
            lastName: "Contact",
          },
        }),
      (err: { code?: string }) => err.code === "P2003",
    );

    // Cross-org activity must fail (P2003)
    await assert.rejects(
      () =>
        prisma.customerActivity.create({
          data: {
            organizationId: orgB.id,
            customerId: customerA.id,
            actorUserId: user.id,
            activityType: "CUSTOMER_UPDATED",
            description: "Cross-org tampering attempt",
          },
        }),
      (err: { code?: string }) => err.code === "P2003",
    );
  });

  it("enforces Restrict foreign-key behavior on customer deletion and supports safe archival", async () => {
    const org = await createTestOrg("Archive");
    const user = await createTestUser("Archiver");

    const customer = await prisma.customer.create({
      data: {
        organizationId: org.id,
        customerCode: "ARCH-001",
        customerType: "BUSINESS",
        businessName: "Archivable Corp",
        createdBy: user.id,
      },
    });

    await prisma.customerAddress.create({
      data: {
        organizationId: org.id,
        customerId: customer.id,
        addressType: "BUSINESS",
        addressLine1: "1 Archive Way",
        city: "Pune",
        country: "India",
        isDefault: true,
      },
    });

    await prisma.customerActivity.create({
      data: {
        organizationId: org.id,
        customerId: customer.id,
        actorUserId: user.id,
        activityType: "CUSTOMER_CREATED",
        description: "Created before archival",
      },
    });

    // Hard deleting customer with child records is blocked by ON DELETE RESTRICT (P2003)
    await assert.rejects(
      () => prisma.customer.delete({ where: { id: customer.id } }),
      (err: { code?: string }) => err.code === "P2003",
    );

    // Safe archival updates status + deletedAt while preserving child records
    const archivePayload = buildCustomerArchivePayload(user.id);
    const archived = await prisma.customer.update({
      where: { id: customer.id },
      data: archivePayload,
      include: {
        addresses: true,
        activities: true,
      },
    });

    assert.equal(archived.status, "ARCHIVED");
    assert.ok(archived.deletedAt instanceof Date);
    assert.equal(
      isCustomerEligibleForNewFinancialRecords(
        archived.status,
        archived.deletedAt,
      ),
      false,
    );
    assert.equal(archived.addresses.length, 1);
    assert.equal(archived.activities.length, 1);
  });
});
