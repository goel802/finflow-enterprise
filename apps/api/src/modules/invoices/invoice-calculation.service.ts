import { Prisma } from "../../generated/prisma/client.js";
import type {
  InvoiceDiscountInput,
  InvoiceItemInput,
} from "./invoices.schemas.js";

const Decimal = Prisma.Decimal;
type DecimalValue = Prisma.Decimal;

const ZERO = new Decimal(0);
const HUNDRED = new Decimal(100);
const SCALE = 4;
const ROUNDING_MODE = Decimal.ROUND_HALF_UP;

function round4(value: DecimalValue): DecimalValue {
  return value.toDecimalPlaces(SCALE, ROUNDING_MODE);
}

export class InvoiceCalculationError extends Error {
  public readonly statusCode = 400;
  public readonly code: string;

  constructor(code: string, message: string) {
    super(message);
    this.name = "InvoiceCalculationError";
    this.code = code;
  }
}

export interface CalculatedTaxLine {
  taxName: string;
  taxCode: string | null;
  taxType:
    | "GST"
    | "CGST"
    | "SGST"
    | "IGST"
    | "UTGST"
    | "CESS"
    | "VAT"
    | "SALES_TAX"
    | "OTHER";
  taxRate: DecimalValue;
  taxableAmount: DecimalValue;
  taxAmount: DecimalValue;
}

export interface CalculatedDiscountLine {
  discountName: string;
  discountType: "FIXED_AMOUNT" | "PERCENTAGE";
  discountValue: DecimalValue;
  discountAmount: DecimalValue;
}

export interface CalculatedInvoiceItem {
  lineNumber: number;
  itemType: "PRODUCT" | "SERVICE" | "FEE" | "EXPENSE" | "OTHER";
  itemCode: string | null;
  description: string;
  quantity: DecimalValue;
  unitOfMeasure: string | null;
  unitPrice: DecimalValue;
  grossAmount: DecimalValue;
  discountType: "FIXED_AMOUNT" | "PERCENTAGE" | null;
  discountValue: DecimalValue | null;
  discountAmount: DecimalValue;
  lineDiscountRecord: CalculatedDiscountLine | null;
  taxableAmount: DecimalValue;
  taxRate: DecimalValue;
  taxAmount: DecimalValue;
  lineTotal: DecimalValue;
  taxes: CalculatedTaxLine[];
  metadata: Record<string, unknown> | null;
}

export interface CalculatedInvoiceTotals {
  subtotal: DecimalValue;
  discountTotal: DecimalValue;
  taxableAmount: DecimalValue;
  taxTotal: DecimalValue;
  totalAmount: DecimalValue;
  amountPaid: DecimalValue;
  balanceDue: DecimalValue;
  items: CalculatedInvoiceItem[];
  invoiceDiscounts: CalculatedDiscountLine[];
}

function computeDiscountAmount(
  baseAmount: DecimalValue,
  discount: InvoiceDiscountInput,
  contextLabel: string,
): DecimalValue {
  const val = new Decimal(discount.discountValue);
  if (val.lt(0)) {
    throw new InvoiceCalculationError(
      "INVALID_DISCOUNT",
      `${contextLabel}: discount value cannot be negative`,
    );
  }

  let amount: DecimalValue;
  if (discount.discountType === "PERCENTAGE") {
    if (val.gt(HUNDRED)) {
      throw new InvoiceCalculationError(
        "INVALID_DISCOUNT",
        `${contextLabel}: percentage discount cannot exceed 100%`,
      );
    }
    amount = round4(baseAmount.mul(val).div(HUNDRED));
  } else {
    amount = round4(val);
  }

  if (amount.gt(baseAmount)) {
    throw new InvoiceCalculationError(
      "DISCOUNT_EXCEEDS_AMOUNT",
      `${contextLabel}: discount amount (${amount.toFixed(4)}) exceeds applicable amount (${baseAmount.toFixed(4)})`,
    );
  }

  return amount;
}

/**
 * Deterministic, Decimal-safe invoice calculation engine.
 * Sequence:
 * 1. Line grossAmount = quantity * unitPrice
 * 2. Line-level discount -> netAfterLineDiscount
 * 3. Invoice-level pre-tax discounts allocated proportionally across items
 * 4. Item taxableAmount = netAfterLineDiscount - allocatedInvoiceDiscount
 * 5. Item taxes computed on item taxableAmount
 * 6. Invoice totals aggregated and reconciled
 */
export function calculateInvoiceDraft(
  itemsInput: InvoiceItemInput[],
  invoiceDiscountsInput: InvoiceDiscountInput[] = [],
): CalculatedInvoiceTotals {
  if (itemsInput.length === 0) {
    throw new InvoiceCalculationError(
      "EMPTY_ITEMS",
      "At least one invoice item is required",
    );
  }

  let subtotal = ZERO;
  let totalLineDiscounts = ZERO;

  const intermediate = itemsInput.map((item, idx) => {
    const lineNumber = idx + 1;
    const quantity = round4(new Decimal(item.quantity));
    const unitPrice = round4(new Decimal(item.unitPrice));

    if (quantity.lte(0)) {
      throw new InvoiceCalculationError(
        "INVALID_QUANTITY",
        `Line ${lineNumber}: quantity must be greater than 0`,
      );
    }
    if (unitPrice.lt(0)) {
      throw new InvoiceCalculationError(
        "INVALID_UNIT_PRICE",
        `Line ${lineNumber}: unit price cannot be negative`,
      );
    }

    const grossAmount = round4(quantity.mul(unitPrice));
    subtotal = subtotal.add(grossAmount);

    let lineDiscountAmount = ZERO;
    let lineDiscountRecord: CalculatedDiscountLine | null = null;

    if (item.discount) {
      lineDiscountAmount = computeDiscountAmount(
        grossAmount,
        item.discount,
        `Line ${lineNumber}`,
      );
      lineDiscountRecord = {
        discountName: item.discount.discountName,
        discountType: item.discount.discountType,
        discountValue: round4(new Decimal(item.discount.discountValue)),
        discountAmount: lineDiscountAmount,
      };
      totalLineDiscounts = totalLineDiscounts.add(lineDiscountAmount);
    }

    const netAfterLineDiscount = grossAmount.sub(lineDiscountAmount);

    return {
      lineNumber,
      item,
      quantity,
      unitPrice,
      grossAmount,
      lineDiscountAmount,
      lineDiscountRecord,
      netAfterLineDiscount,
    };
  });

  const netAfterAllLineDiscounts = subtotal.sub(totalLineDiscounts);

  // Compute invoice-level discounts against netAfterAllLineDiscounts
  let totalInvoiceLevelDiscount = ZERO;
  const invoiceDiscounts: CalculatedDiscountLine[] = [];

  for (let i = 0; i < invoiceDiscountsInput.length; i++) {
    const d = invoiceDiscountsInput[i]!;
    const remaining = netAfterAllLineDiscounts.sub(totalInvoiceLevelDiscount);
    const amount = computeDiscountAmount(
      remaining,
      d,
      `Invoice discount #${i + 1}`,
    );
    totalInvoiceLevelDiscount = totalInvoiceLevelDiscount.add(amount);
    invoiceDiscounts.push({
      discountName: d.discountName,
      discountType: d.discountType,
      discountValue: round4(new Decimal(d.discountValue)),
      discountAmount: amount,
    });
  }

  const totalDiscount = round4(totalLineDiscounts.add(totalInvoiceLevelDiscount));
  const invoiceTaxableAmount = round4(subtotal.sub(totalDiscount));

  if (invoiceTaxableAmount.lt(0)) {
    throw new InvoiceCalculationError(
      "NEGATIVE_TAXABLE_AMOUNT",
      "Total discounts cannot exceed invoice subtotal",
    );
  }

  // Allocate invoice-level discount proportionally across items with positive net amount
  let remainingInvDiscount = totalInvoiceLevelDiscount;
  const lastPositiveIdx = intermediate.reduce(
    (acc, cur, idx) => (cur.netAfterLineDiscount.gt(0) ? idx : acc),
    -1,
  );

  let invoiceTaxTotal = ZERO;
  const calculatedItems: CalculatedInvoiceItem[] = intermediate.map(
    (entry, idx) => {
      let allocatedInvDiscount = ZERO;
      if (
        totalInvoiceLevelDiscount.gt(0) &&
        entry.netAfterLineDiscount.gt(0) &&
        netAfterAllLineDiscounts.gt(0)
      ) {
        if (idx === lastPositiveIdx) {
          allocatedInvDiscount = remainingInvDiscount;
        } else {
          allocatedInvDiscount = round4(
            totalInvoiceLevelDiscount
              .mul(entry.netAfterLineDiscount)
              .div(netAfterAllLineDiscounts),
          );
          if (allocatedInvDiscount.gt(remainingInvDiscount)) {
            allocatedInvDiscount = remainingInvDiscount;
          }
          remainingInvDiscount = remainingInvDiscount.sub(allocatedInvDiscount);
        }
      }

      const itemTaxableAmount = round4(
        entry.netAfterLineDiscount.sub(allocatedInvDiscount),
      );

      // Validate no duplicate non-OTHER tax types on the same item
      const seenTaxTypes = new Set<string>();
      let itemTaxAmount = ZERO;
      let itemTaxRateSum = ZERO;

      const calculatedTaxes: CalculatedTaxLine[] = entry.item.taxes.map(
        (tax) => {
          if (tax.taxType !== "OTHER") {
            if (seenTaxTypes.has(tax.taxType)) {
              throw new InvoiceCalculationError(
                "DUPLICATE_TAX_TYPE",
                `Line ${entry.lineNumber}: duplicate taxType "${tax.taxType}" on the same item`,
              );
            }
            seenTaxTypes.add(tax.taxType);
          }

          const taxRate = round4(new Decimal(tax.taxRate));
          const taxAmount = round4(itemTaxableAmount.mul(taxRate).div(HUNDRED));
          itemTaxAmount = itemTaxAmount.add(taxAmount);
          itemTaxRateSum = itemTaxRateSum.add(taxRate);

          return {
            taxName: tax.taxName,
            taxCode: tax.taxCode ?? null,
            taxType: tax.taxType,
            taxRate,
            taxableAmount: itemTaxableAmount,
            taxAmount,
          };
        },
      );

      itemTaxAmount = round4(itemTaxAmount);
      itemTaxRateSum = round4(itemTaxRateSum);
      const lineTotal = round4(itemTaxableAmount.add(itemTaxAmount));
      invoiceTaxTotal = invoiceTaxTotal.add(itemTaxAmount);

      return {
        lineNumber: entry.lineNumber,
        itemType: entry.item.itemType,
        itemCode: entry.item.itemCode ?? null,
        description: entry.item.description,
        quantity: entry.quantity,
        unitOfMeasure: entry.item.unitOfMeasure ?? null,
        unitPrice: entry.unitPrice,
        grossAmount: entry.grossAmount,
        discountType: entry.lineDiscountRecord?.discountType ?? null,
        discountValue: entry.lineDiscountRecord?.discountValue ?? null,
        discountAmount: entry.lineDiscountAmount,
        lineDiscountRecord: entry.lineDiscountRecord,
        taxableAmount: itemTaxableAmount,
        taxRate: itemTaxRateSum,
        taxAmount: itemTaxAmount,
        lineTotal,
        taxes: calculatedTaxes,
        metadata: entry.item.metadata ?? null,
      };
    },
  );

  const subtotalRounded = round4(subtotal);
  const taxTotalRounded = round4(invoiceTaxTotal);
  const totalAmount = round4(invoiceTaxableAmount.add(taxTotalRounded));

  return {
    subtotal: subtotalRounded,
    discountTotal: totalDiscount,
    taxableAmount: invoiceTaxableAmount,
    taxTotal: taxTotalRounded,
    totalAmount,
    amountPaid: ZERO,
    balanceDue: totalAmount,
    items: calculatedItems,
    invoiceDiscounts,
  };
}
