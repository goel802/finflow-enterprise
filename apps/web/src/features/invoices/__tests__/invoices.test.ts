import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { invoiceFormSchema } from "../schemas/invoice.schema";
import { MockInvoiceService } from "../services/invoice.service";
import {
  calculateInvoiceTotals,
  deriveEffectiveInvoiceStatus,
  roundCurrency,
} from "../utils/invoice.utils";

const SAMPLE_DRAFT_VALUES = {
  customerId: "CUS-1001",
  customerName: "Northstar Logistics Inc.",
  customerEmail: "c.montgomery@northstarlogistics.com",
  contactPerson: "Claire Montgomery",
  billingAddress: "400 N Michigan Ave, Chicago, IL 60611",
  invoiceDate: "2026-12-01",
  dueDate: "2026-12-31",
  paymentTerms: "Net 30",
  purchaseOrderNumber: "PO-991",
  currency: "USD" as const,
  notes: "Test draft",
  paymentInstructions: "ACH",
  templateId: "",
  lineItems: [
    {
      description: "Platform License",
      quantity: 2,
      unitPrice: 1000,
      discountType: "percentage" as const,
      discountValue: 10,
      taxRatePercent: 8,
    },
    {
      description: "Support Add-on",
      quantity: 1,
      unitPrice: 500,
      discountType: "fixed" as const,
      discountValue: 100,
      taxRatePercent: 5,
    },
  ],
};

describe("Invoice calculations, rounding, and overdue derivation", () => {
  it("computes multi-line subtotals, discounts, tax, and rounded totals", () => {
    // Line 1: 2000 - 200 = 1800 + 8% (144) = 1944
    // Line 2: 500 - 100 = 400 + 5% (20) = 420
    const totals = calculateInvoiceTotals(SAMPLE_DRAFT_VALUES.lineItems);
    assert.equal(totals.subtotal, 2500);
    assert.equal(totals.discountTotal, 300);
    assert.equal(totals.taxTotal, 164);
    assert.equal(totals.invoiceTotal, 2364);
    assert.equal(roundCurrency(10.1 + 0.2), 10.3);
  });

  it("validates due date >= invoice date in Zod schema", () => {
    const valid = invoiceFormSchema.safeParse(SAMPLE_DRAFT_VALUES);
    assert.equal(valid.success, true);

    const invalid = invoiceFormSchema.safeParse({
      ...SAMPLE_DRAFT_VALUES,
      invoiceDate: "2026-12-20",
      dueDate: "2026-12-10",
    });
    assert.equal(invalid.success, false);
  });

  it("derives overdue only when unpaid/partially paid past due date, never when paid", () => {
    assert.equal(
      deriveEffectiveInvoiceStatus(
        { status: "issued", dueDate: "2026-12-01", outstandingAmount: 500 },
        "2026-12-18"
      ),
      "overdue"
    );
    assert.equal(
      deriveEffectiveInvoiceStatus(
        { status: "issued", dueDate: "2026-12-01", outstandingAmount: 0 },
        "2026-12-18"
      ),
      "paid"
    );
  });
});

describe("MockInvoiceService lifecycle, approvals, payments, and immutability", () => {
  it("enforces draft-only edits, approval, self-approval block, and issuance", async () => {
    const service = new MockInvoiceService();
    const draft = await service.createDraftInvoice(SAMPLE_DRAFT_VALUES);
    assert.equal(draft.status, "draft");
    assert.equal(draft.invoiceNumber, undefined);

    await service.submitForApproval(draft.id, draft.createdBy);

    // Self-approval prevented
    await assert.rejects(
      () =>
        service.approveInvoice(
          draft.id,
          draft.createdBy,
          "finance_manager"
        ),
      /Self-approval prevented/i
    );

    const approved = await service.approveInvoice(
      draft.id,
      "Elena Vance (Finance Manager)",
      "finance_manager"
    );
    assert.equal(approved.status, "approved");

    const issued = await service.issueInvoice(
      draft.id,
      "Elena Vance (Finance Manager)"
    );
    assert.equal(issued.status, "issued");
    assert.ok(issued.invoiceNumber?.startsWith("INV-2026-"));

    // Issued invoice cannot be edited
    await assert.rejects(
      () => service.updateDraftInvoice(draft.id, SAMPLE_DRAFT_VALUES),
      /Only Draft invoices can be edited/i
    );
  });

  it("handles partial payment, full payment, overpayment prevention, and voiding", async () => {
    const service = new MockInvoiceService();
    const draft = await service.createDraftInvoice(SAMPLE_DRAFT_VALUES);
    await service.submitForApproval(draft.id, draft.createdBy);
    await service.approveInvoice(
      draft.id,
      "Elena Vance (Finance Manager)",
      "finance_manager"
    );
    await service.issueInvoice(draft.id, "Elena Vance (Finance Manager)");

    // Partial payment (1000 of 2364)
    await service.recordPayment(
      draft.id,
      {
        amount: 1000,
        paymentDate: "2026-12-18",
        paymentMethod: "ach",
        transactionReference: "SIM-PART-1",
      },
      "Elena Vance",
      true
    );

    let detail = await service.getInvoiceById(draft.id);
    assert.equal(detail.invoice.status, "partially_paid");
    assert.equal(detail.invoice.outstandingAmount, 1364);

    // Overpayment prevented
    await assert.rejects(
      () =>
        service.recordPayment(
          draft.id,
          {
            amount: 2000,
            paymentDate: "2026-12-18",
            paymentMethod: "ach",
            transactionReference: "SIM-OVER-1",
          },
          "Elena Vance",
          true
        ),
      /Overpayment prevented/i
    );

    // Remaining payment completes invoice
    await service.recordPayment(
      draft.id,
      {
        amount: 1364,
        paymentDate: "2026-12-18",
        paymentMethod: "ach",
        transactionReference: "SIM-FULL-2",
      },
      "Elena Vance",
      true
    );

    detail = await service.getInvoiceById(draft.id);
    assert.equal(detail.invoice.status, "paid");
    assert.equal(detail.invoice.outstandingAmount, 0);

    // Paid invoice cannot be cancelled
    await assert.rejects(
      () => service.cancelInvoice(draft.id, "Elena Vance", "Test cancel"),
      /Paid invoices cannot be cancelled/i
    );

    // Voiding preserves original record
    const voided = await service.voidInvoice(
      draft.id,
      "Elena Vance",
      "Billing adjustment required"
    );
    assert.equal(voided.status, "void");
  });
});
