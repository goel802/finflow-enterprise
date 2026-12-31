import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { Prisma } from "../../generated/prisma/client.js";
import {
  InvoiceCalculationError,
  calculateInvoiceDraft,
  getCurrencyDisplayScale,
} from "./invoice-calculation.service.js";

const Decimal = Prisma.Decimal;

describe("InvoiceCalculationService (Phase 9.5 Financial Engine)", () => {
  it("calculates single item with percentage discount and CGST+SGST taxes", () => {
    const result = calculateInvoiceDraft([
      {
        description: "Frontend development",
        itemType: "SERVICE",
        quantity: "10",
        unitPrice: "1500.00",
        discount: {
          discountName: "Loyalty 10%",
          discountType: "PERCENTAGE",
          discountValue: "10",
        },
        taxes: [
          { taxName: "CGST 9%", taxCode: "CGST", taxType: "CGST", taxRate: "9" },
          { taxName: "SGST 9%", taxCode: "SGST", taxType: "SGST", taxRate: "9" },
        ],
      },
    ]);

    assert.equal(result.subtotal.toFixed(4), "15000.0000");
    assert.equal(result.discountTotal.toFixed(4), "1500.0000");
    assert.equal(result.taxableAmount.toFixed(4), "13500.0000");
    assert.equal(result.taxTotal.toFixed(4), "2430.0000");
    assert.equal(result.totalAmount.toFixed(4), "15930.0000");
    assert.equal(result.amountPaid.toFixed(4), "0.0000");
    assert.equal(result.balanceDue.toFixed(4), "15930.0000");
  });

  it("allocates invoice-level discount proportionally across recurring-decimal lines with exact remainder", () => {
    // 3 equal lines of 100.00 -> invoice discount 100.00 -> 33.3333, 33.3333, 33.3334
    const result = calculateInvoiceDraft(
      [
        { description: "A", itemType: "PRODUCT", quantity: "1", unitPrice: "100", taxes: [] },
        { description: "B", itemType: "PRODUCT", quantity: "1", unitPrice: "100", taxes: [] },
        { description: "C", itemType: "PRODUCT", quantity: "1", unitPrice: "100", taxes: [] },
      ],
      [
        {
          discountName: "Flat 100",
          discountType: "FIXED_AMOUNT",
          discountValue: "100",
        },
      ],
    );

    assert.equal(result.items[0]!.allocatedInvoiceDiscount.toFixed(4), "33.3333");
    assert.equal(result.items[1]!.allocatedInvoiceDiscount.toFixed(4), "33.3333");
    assert.equal(result.items[2]!.allocatedInvoiceDiscount.toFixed(4), "33.3334");
    assert.equal(result.discountTotal.toFixed(4), "100.0000");
    assert.equal(result.taxableAmount.toFixed(4), "200.0000");
  });

  it("handles fractional decimals, halfway rounding (ROUND_HALF_UP), zero-price, and tax-exempt items", () => {
    const result = calculateInvoiceDraft([
      {
        description: "Fractional consulting",
        itemType: "SERVICE",
        quantity: "3.3333",
        unitPrice: "100.1234",
        taxes: [{ taxName: "GST 18%", taxType: "GST", taxRate: "18" }],
      },
      {
        description: "Free onboarding (tax-exempt)",
        itemType: "SERVICE",
        quantity: "1",
        unitPrice: "0.0000",
        taxes: [],
      },
    ]);

    assert.equal(result.subtotal.toFixed(4), "333.7413");
    assert.equal(result.taxableAmount.toFixed(4), "333.7413");
    assert.equal(result.taxTotal.toFixed(4), "60.0734");
    assert.equal(result.totalAmount.toFixed(4), "393.8147");

    // Halfway rounding: 0.0001 * 0.5 -> 0.00005 -> rounds HALF_UP to 0.0001
    const halfway = calculateInvoiceDraft([
      {
        description: "Halfway",
        itemType: "FEE",
        quantity: "0.0001",
        unitPrice: "0.5000",
        taxes: [],
      },
    ]);
    assert.equal(halfway.subtotal.toFixed(4), "0.0001");
  });

  it("supports large valid amounts, existing amountPaid, and deterministic repeated execution", () => {
    const items = [
      {
        description: "Enterprise License",
        itemType: "SERVICE" as const,
        quantity: "1000",
        unitPrice: "99999.9999",
        taxes: [{ taxName: "VAT 5%", taxType: "VAT" as const, taxRate: "5" }],
      },
    ];

    const run1 = calculateInvoiceDraft(items, [], new Decimal("1000000.0000"));
    const run2 = calculateInvoiceDraft(items, [], new Decimal("1000000.0000"));

    assert.equal(run1.totalAmount.toFixed(4), run2.totalAmount.toFixed(4));
    assert.equal(run1.balanceDue.toFixed(4), run2.balanceDue.toFixed(4));
    assert.ok(run1.totalAmount.sub(run1.amountPaid).eq(run1.balanceDue));
  });

  it("exposes currency display scales", () => {
    assert.equal(getCurrencyDisplayScale("INR"), 2);
    assert.equal(getCurrencyDisplayScale("USD"), 2);
    assert.equal(getCurrencyDisplayScale("JPY"), 0);
    assert.equal(getCurrencyDisplayScale("KWD"), 3);
  });

  it("rejects invalid quantities, negative prices, excessive discounts, invalid tax rates, and duplicate tax types", () => {
    assert.throws(
      () =>
        calculateInvoiceDraft([
          { description: "Zero", itemType: "SERVICE", quantity: "0", unitPrice: "10", taxes: [] },
        ]),
      (err: unknown) =>
        err instanceof InvoiceCalculationError && err.code === "INVALID_QUANTITY",
    );

    assert.throws(
      () =>
        calculateInvoiceDraft([
          { description: "Neg", itemType: "SERVICE", quantity: "-1", unitPrice: "10", taxes: [] },
        ]),
      (err: unknown) =>
        err instanceof InvoiceCalculationError && err.code === "INVALID_QUANTITY",
    );

    assert.throws(
      () =>
        calculateInvoiceDraft([
          { description: "NegPrice", itemType: "SERVICE", quantity: "1", unitPrice: "-5", taxes: [] },
        ]),
      (err: unknown) =>
        err instanceof InvoiceCalculationError && err.code === "INVALID_UNIT_PRICE",
    );

    assert.throws(
      () =>
        calculateInvoiceDraft([
          {
            description: "Item",
            itemType: "SERVICE",
            quantity: "1",
            unitPrice: "100",
            discount: {
              discountName: "Too big",
              discountType: "FIXED_AMOUNT",
              discountValue: "150",
            },
            taxes: [],
          },
        ]),
      (err: unknown) =>
        err instanceof InvoiceCalculationError &&
        err.code === "DISCOUNT_EXCEEDS_AMOUNT",
    );

    assert.throws(
      () =>
        calculateInvoiceDraft([
          {
            description: "Item",
            itemType: "SERVICE",
            quantity: "1",
            unitPrice: "100",
            taxes: [{ taxName: "Bad Tax", taxType: "GST", taxRate: "105" }],
          },
        ]),
      (err: unknown) =>
        err instanceof InvoiceCalculationError && err.code === "INVALID_TAX_RATE",
    );

    assert.throws(
      () =>
        calculateInvoiceDraft([
          {
            description: "Item",
            itemType: "SERVICE",
            quantity: "1",
            unitPrice: "100",
            taxes: [
              { taxName: "CGST 9%", taxType: "CGST", taxRate: "9" },
              { taxName: "CGST 5%", taxType: "CGST", taxRate: "5" },
            ],
          },
        ]),
      (err: unknown) =>
        err instanceof InvoiceCalculationError &&
        err.code === "DUPLICATE_TAX_TYPE",
    );
  });
});
