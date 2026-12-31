import "../test-env.js";
import { after, before, describe, it } from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { Prisma } from "../../generated/prisma/client.js";
import { prisma } from "../../infrastructure/database/prisma.js";
import {
  createMultiTenantFixtures,
  type MultiTenantFixture,
} from "../fixtures/multi-tenant.fixture.js";

const Decimal = Prisma.Decimal;

describe("Phase 9.1 — Invoice Database Schema, Constraints & Multi-Tenant Isolation", () => {
  let fixtures: MultiTenantFixture;
  let customerAId: string;
  let customerBId: string;
  const createdInvoiceIds: string[] = [];
  const createdSequenceIds: string[] = [];

  before(async () => {
    fixtures = await createMultiTenantFixtures();

    const customerA = await prisma.customer.create({
      data: {
        organizationId: fixtures.orgA.id,
        customerCode: `CUST-INV-A-${randomUUID().slice(0, 6)}`,
        customerType: "BUSINESS",
        businessName: "Acme Corp India Pvt Ltd",
        email: "billing@acmecorp.example",
        taxId: "27AABCU9603R1ZM",
        status: "ACTIVE",
        createdBy: fixtures.actors.adminA.userId,
      },
    });
    customerAId = customerA.id;

    const customerB = await prisma.customer.create({
      data: {
        organizationId: fixtures.orgB.id,
        customerCode: `CUST-INV-B-${randomUUID().slice(0, 6)}`,
        customerType: "BUSINESS",
        businessName: "Beta Enterprise Ltd",
        email: "accounts@beta.example",
        status: "ACTIVE",
        createdBy: fixtures.actors.adminB.userId,
      },
    });
    customerBId = customerB.id;
  });

  after(async () => {
    // Clean up in reverse dependency order (since financial tables use ON DELETE RESTRICT)
    if (createdInvoiceIds.length > 0) {
      await prisma.invoiceActivity.deleteMany({
        where: { invoiceId: { in: createdInvoiceIds } },
      });
      await prisma.invoiceStatusHistory.deleteMany({
        where: { invoiceId: { in: createdInvoiceIds } },
      });
      await prisma.invoiceApproval.deleteMany({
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

    if (createdSequenceIds.length > 0) {
      await prisma.invoiceNumberSequence.deleteMany({
        where: { id: { in: createdSequenceIds } },
      });
    }

    await prisma.customer.deleteMany({
      where: { id: { in: [customerAId, customerBId] } },
    });

    await fixtures.cleanup();
  });

  it("creates an invoice with items, taxes, discounts, approvals, history, activities, and exact Decimal(18,4) values", async () => {
    const seq = await prisma.invoiceNumberSequence.create({
      data: {
        organizationId: fixtures.orgA.id,
        seriesKey: `DEFAULT-${randomUUID().slice(0, 6)}`,
        prefix: "INV-",
        padding: 6,
        currentValue: 1,
        financialYear: "2026-27",
      },
    });
    createdSequenceIds.push(seq.id);

    const invoice = await prisma.invoice.create({
      data: {
        organizationId: fixtures.orgA.id,
        customerId: customerAId,
        invoiceReference: `INV-REF-${randomUUID().slice(0, 8)}`,
        invoiceNumber: `INV-${randomUUID().slice(0, 8)}`,
        status: "ISSUED",
        currency: "INR",
        issueDate: new Date("2026-12-31T00:00:00.000Z"),
        dueDate: new Date("2027-01-30T00:00:00.000Z"),
        placeOfSupply: "27-Maharashtra",
        subtotal: new Decimal("12345.6789"),
        discountTotal: new Decimal("345.6789"),
        taxableAmount: new Decimal("12000.0000"),
        taxTotal: new Decimal("2160.0000"),
        totalAmount: new Decimal("14160.0000"),
        amountPaid: new Decimal("0.0000"),
        balanceDue: new Decimal("14160.0000"),
        customerSnapshot: {
          businessName: "Acme Corp India Pvt Ltd",
          taxId: "27AABCU9603R1ZM",
        },
        billingAddressSnapshot: {
          city: "Mumbai",
          state: "Maharashtra",
          country: "India",
        },
        createdById: fixtures.actors.adminA.userId,
        approvedById: fixtures.actors.adminA.userId,
        approvedAt: new Date(),
        issuedById: fixtures.actors.adminA.userId,
        issuedAt: new Date(),
      },
    });
    createdInvoiceIds.push(invoice.id);

    assert.equal(invoice.subtotal.toFixed(4), "12345.6789");
    assert.equal(invoice.totalAmount.toFixed(4), "14160.0000");

    const item1 = await prisma.invoiceItem.create({
      data: {
        organizationId: fixtures.orgA.id,
        invoiceId: invoice.id,
        lineNumber: 1,
        itemType: "SERVICE",
        itemCode: "SAC-998314",
        description: "Enterprise Platform Subscription",
        quantity: new Decimal("1.0000"),
        unitOfMeasure: "MONTH",
        unitPrice: new Decimal("10345.6789"),
        grossAmount: new Decimal("10345.6789"),
        discountType: "FIXED_AMOUNT",
        discountValue: new Decimal("345.6789"),
        discountAmount: new Decimal("345.6789"),
        taxableAmount: new Decimal("10000.0000"),
        taxRate: new Decimal("18.0000"),
        taxAmount: new Decimal("1800.0000"),
        lineTotal: new Decimal("11800.0000"),
      },
    });

    const item2 = await prisma.invoiceItem.create({
      data: {
        organizationId: fixtures.orgA.id,
        invoiceId: invoice.id,
        lineNumber: 2,
        itemType: "FEE",
        description: "Onboarding Fee",
        quantity: new Decimal("2.0000"),
        unitPrice: new Decimal("1000.0000"),
        grossAmount: new Decimal("2000.0000"),
        discountAmount: new Decimal("0.0000"),
        taxableAmount: new Decimal("2000.0000"),
        taxRate: new Decimal("18.0000"),
        taxAmount: new Decimal("360.0000"),
        lineTotal: new Decimal("2360.0000"),
      },
    });

    await prisma.invoiceDiscount.create({
      data: {
        organizationId: fixtures.orgA.id,
        invoiceId: invoice.id,
        invoiceItemId: item1.id,
        discountName: "Launch Rebate",
        discountType: "FIXED_AMOUNT",
        discountValue: new Decimal("345.6789"),
        discountAmount: new Decimal("345.6789"),
      },
    });

    await prisma.invoiceTax.createMany({
      data: [
        {
          organizationId: fixtures.orgA.id,
          invoiceId: invoice.id,
          invoiceItemId: item1.id,
          taxName: "CGST 9%",
          taxCode: "CGST",
          taxType: "CGST",
          taxRate: new Decimal("9.0000"),
          taxableAmount: new Decimal("10000.0000"),
          taxAmount: new Decimal("900.0000"),
        },
        {
          organizationId: fixtures.orgA.id,
          invoiceId: invoice.id,
          invoiceItemId: item1.id,
          taxName: "SGST 9%",
          taxCode: "SGST",
          taxType: "SGST",
          taxRate: new Decimal("9.0000"),
          taxableAmount: new Decimal("10000.0000"),
          taxAmount: new Decimal("900.0000"),
        },
        {
          organizationId: fixtures.orgA.id,
          invoiceId: invoice.id,
          invoiceItemId: item2.id,
          taxName: "IGST 18%",
          taxCode: "IGST",
          taxType: "IGST",
          taxRate: new Decimal("18.0000"),
          taxableAmount: new Decimal("2000.0000"),
          taxAmount: new Decimal("360.0000"),
        },
      ],
    });

    await prisma.invoiceApproval.create({
      data: {
        organizationId: fixtures.orgA.id,
        invoiceId: invoice.id,
        action: "APPROVED",
        previousStatus: "PENDING_APPROVAL",
        newStatus: "APPROVED",
        actorId: fixtures.actors.adminA.userId,
        comments: "Verified line items and tax breakdown",
      },
    });

    await prisma.invoiceStatusHistory.create({
      data: {
        organizationId: fixtures.orgA.id,
        invoiceId: invoice.id,
        previousStatus: "APPROVED",
        newStatus: "ISSUED",
        changedById: fixtures.actors.adminA.userId,
        reason: "Issued to customer",
      },
    });

    await prisma.invoiceActivity.create({
      data: {
        organizationId: fixtures.orgA.id,
        invoiceId: invoice.id,
        activityType: "INVOICE_ISSUED",
        description: "Invoice issued to customer",
        actorId: fixtures.actors.adminA.userId,
        metadata: { invoiceNumber: invoice.invoiceNumber },
      },
    });

    const loaded = await prisma.invoice.findUniqueOrThrow({
      where: { id: invoice.id },
      include: {
        items: true,
        taxes: true,
        discounts: true,
        approvals: true,
        statusHistory: true,
        activities: true,
      },
    });

    assert.equal(loaded.items.length, 2);
    assert.equal(loaded.taxes.length, 3);
    assert.equal(loaded.discounts.length, 1);
    assert.equal(loaded.approvals.length, 1);
    assert.equal(loaded.statusHistory.length, 1);
    assert.equal(loaded.activities.length, 1);
  });

  it("allows multiple NULL invoiceNumber drafts in one org but rejects duplicate non-null invoiceNumber", async () => {
    const draft1 = await prisma.invoice.create({
      data: {
        organizationId: fixtures.orgA.id,
        customerId: customerAId,
        invoiceReference: `INV-REF-D1-${randomUUID().slice(0, 6)}`,
        invoiceNumber: null,
        status: "DRAFT",
      },
    });
    createdInvoiceIds.push(draft1.id);

    const draft2 = await prisma.invoice.create({
      data: {
        organizationId: fixtures.orgA.id,
        customerId: customerAId,
        invoiceReference: `INV-REF-D2-${randomUUID().slice(0, 6)}`,
        invoiceNumber: null,
        status: "DRAFT",
      },
    });
    createdInvoiceIds.push(draft2.id);

    const sharedNumber = `INV-DUP-${randomUUID().slice(0, 6)}`;
    const issuedA = await prisma.invoice.create({
      data: {
        organizationId: fixtures.orgA.id,
        customerId: customerAId,
        invoiceReference: `INV-REF-I1-${randomUUID().slice(0, 6)}`,
        invoiceNumber: sharedNumber,
        status: "ISSUED",
      },
    });
    createdInvoiceIds.push(issuedA.id);

    // Same invoiceNumber in orgA must fail with P2002
    await assert.rejects(
      () =>
        prisma.invoice.create({
          data: {
            organizationId: fixtures.orgA.id,
            customerId: customerAId,
            invoiceReference: `INV-REF-I2-${randomUUID().slice(0, 6)}`,
            invoiceNumber: sharedNumber,
            status: "ISSUED",
          },
        }),
      (err: unknown) =>
        err instanceof Prisma.PrismaClientKnownRequestError && err.code === "P2002",
    );

    // Same invoiceNumber in orgB must succeed
    const issuedB = await prisma.invoice.create({
      data: {
        organizationId: fixtures.orgB.id,
        customerId: customerBId,
        invoiceReference: `INV-REF-B1-${randomUUID().slice(0, 6)}`,
        invoiceNumber: sharedNumber,
        status: "ISSUED",
      },
    });
    createdInvoiceIds.push(issuedB.id);
  });

  it("rejects duplicate lineNumber within the same invoice", async () => {
    const inv = await prisma.invoice.create({
      data: {
        organizationId: fixtures.orgA.id,
        customerId: customerAId,
        invoiceReference: `INV-REF-LN-${randomUUID().slice(0, 6)}`,
        status: "DRAFT",
      },
    });
    createdInvoiceIds.push(inv.id);

    await prisma.invoiceItem.create({
      data: {
        organizationId: fixtures.orgA.id,
        invoiceId: inv.id,
        lineNumber: 1,
        description: "Line 1",
        quantity: new Decimal("1"),
        unitPrice: new Decimal("100"),
        grossAmount: new Decimal("100"),
        taxableAmount: new Decimal("100"),
        lineTotal: new Decimal("100"),
      },
    });

    await assert.rejects(
      () =>
        prisma.invoiceItem.create({
          data: {
            organizationId: fixtures.orgA.id,
            invoiceId: inv.id,
            lineNumber: 1,
            description: "Duplicate Line 1",
            quantity: new Decimal("1"),
            unitPrice: new Decimal("200"),
            grossAmount: new Decimal("200"),
            taxableAmount: new Decimal("200"),
            lineTotal: new Decimal("200"),
          },
        }),
      (err: unknown) =>
        err instanceof Prisma.PrismaClientKnownRequestError && err.code === "P2002",
    );
  });

  it("prevents cross-tenant Customer and InvoiceItem references via composite foreign keys", async () => {
    // Attempt to create orgA invoice pointing to orgB customer
    await assert.rejects(
      () =>
        prisma.invoice.create({
          data: {
            organizationId: fixtures.orgA.id,
            customerId: customerBId,
            invoiceReference: `INV-REF-XT-${randomUUID().slice(0, 6)}`,
            status: "DRAFT",
          },
        }),
      (err: unknown) =>
        err instanceof Prisma.PrismaClientKnownRequestError && err.code === "P2003",
    );

    const invA = await prisma.invoice.create({
      data: {
        organizationId: fixtures.orgA.id,
        customerId: customerAId,
        invoiceReference: `INV-REF-XTI-${randomUUID().slice(0, 6)}`,
        status: "DRAFT",
      },
    });
    createdInvoiceIds.push(invA.id);

    // Attempt to create orgB invoiceItem pointing to orgA invoice
    await assert.rejects(
      () =>
        prisma.invoiceItem.create({
          data: {
            organizationId: fixtures.orgB.id,
            invoiceId: invA.id,
            lineNumber: 1,
            description: "Cross-tenant item",
            quantity: new Decimal("1"),
            unitPrice: new Decimal("100"),
            grossAmount: new Decimal("100"),
            taxableAmount: new Decimal("100"),
            lineTotal: new Decimal("100"),
          },
        }),
      (err: unknown) =>
        err instanceof Prisma.PrismaClientKnownRequestError && err.code === "P2003",
    );
  });

  it("prevents cascade deletion of financial history (ON DELETE RESTRICT)", async () => {
    const inv = await prisma.invoice.create({
      data: {
        organizationId: fixtures.orgA.id,
        customerId: customerAId,
        invoiceReference: `INV-REF-DEL-${randomUUID().slice(0, 6)}`,
        status: "DRAFT",
      },
    });
    createdInvoiceIds.push(inv.id);

    await prisma.invoiceStatusHistory.create({
      data: {
        organizationId: fixtures.orgA.id,
        invoiceId: inv.id,
        previousStatus: null,
        newStatus: "DRAFT",
        changedById: fixtures.actors.adminA.userId,
      },
    });

    await assert.rejects(
      () =>
        prisma.invoice.delete({
          where: { id: inv.id },
        }),
      (err: unknown) =>
        err instanceof Prisma.PrismaClientKnownRequestError && err.code === "P2003",
    );
  });
});
