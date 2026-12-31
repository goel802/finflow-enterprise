import { describe, it } from "node:test";
import assert from "node:assert/strict";
import {
  InvoiceCalculationError,
  calculateInvoiceDraft,
} from "./invoice-calculation.service.js";

describe("InvoiceCalculationService", () => {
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

  it("allocates invoice-level discount proportionally across multiple items and reconciles exactly", () => {
    const result = calculateInvoiceDraft(
      [
        {
          description: "Item A",
          itemType: "PRODUCT",
          quantity: "1",
          unitPrice: "100.00",
          taxes: [{ taxName: "VAT 10%", taxType: "VAT", taxRate: "10" }],
        },
        {
          description: "Item B",
          itemType: "PRODUCT",
          quantity: "1",
          unitPrice: "200.00",
          taxes: [{ taxName: "VAT 10%", taxType: "VAT", taxRate: "10" }],
        },
      ],
      [
        {
          discountName: "Promo Flat 30",
          discountType: "FIXED_AMOUNT",
          discountValue: "30.00",
        },
      ],
    );

    assert.equal(result.subtotal.toFixed(4), "300.0000");
    assert.equal(result.discountTotal.toFixed(4), "30.0000");
    assert.equal(result.taxableAmount.toFixed(4), "270.0000");
    assert.equal(result.taxTotal.toFixed(4), "27.0000");
    assert.equal(result.totalAmount.toFixed(4), "297.0000");

    const sumLineTaxable = result.items.reduce(
      (sum, i) => sum + Number(i.taxableAmount.toFixed(4)),
      0,
    );
    assert.equal(sumLineTaxable, 270);
  });

  it("handles fractional decimals with ROUND_HALF_UP at 4 decimal places", () => {
    const result = calculateInvoiceDraft([
      {
        description: "Fractional consulting",
        itemType: "SERVICE",
        quantity: "3.3333",
        unitPrice: "100.1234",
        taxes: [{ taxName: "GST 18%", taxType: "GST", taxRate: "18" }],
      },
    ]);

    assert.equal(result.subtotal.toFixed(4), "333.7413");
    assert.equal(result.taxableAmount.toFixed(4), "333.7413");
    assert.equal(result.taxTotal.toFixed(4), "60.0734");
    assert.equal(result.totalAmount.toFixed(4), "393.8147");
  });

  it("rejects discount exceeding applicable amount and duplicate tax types", () => {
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
