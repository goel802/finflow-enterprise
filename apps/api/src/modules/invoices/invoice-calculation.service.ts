import { Prisma } from "../../generated/prisma/client.js";
import type {
  InvoiceDiscountInput,
  InvoiceItemInput,
} from "./invoices.schemas.js";

const Decimal = Prisma.Decimal;
type DecimalValue = Prisma.Decimal;

const ZERO = new Decimal(0);
const HUNDRED = new Decimal(100);

/**
 * Storage & intermediate calculation scale matching PostgreSQL DECIMAL(18, 4) and DECIMAL(9, 4).
 */
export const CALCULATION_SCALE = 4;
export const CALCULATION_ROUNDING_MODE = Decimal.ROUND_HALF_UP;

const ZERO_DECIMAL_CURRENCIES = new Set(["JPY", "KRW", "VND"]);
const THREE_DECIMAL_CURRENCIES = new Set(["BHD", "IQD", "JOD", "KWD", "LYD", "OMR", "TND"]);

export function getCurrencyDisplayScale(currency: string): number {
  const code = currency.toUpperCase();
  if (ZERO_DECIMAL_CURRENCIES.has(code)) {
    return 0;
  }
  if (THREE_DECIMAL_CURRENCIES.has(code)) {
    return 3;
  }
  return 2;
}

export function roundScale4(value: DecimalValue): DecimalValue {
  return value.toDecimalPlaces(CALCULATION_SCALE, CALCULATION_ROUNDING_MODE);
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
  allocatedInvoiceDiscount: DecimalValue;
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

export function computeDiscountAmount(
  baseAmount: DecimalValue,
  discount: InvoiceDiscountInput,
  contextLabel: string,
): DecimalValue {
  const val = new Decimal(discount.discountValue);
  if (!val.isFinite() || val.lt(0)) {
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
    amount = roundScale4(baseAmount.mul(val).div(HUNDRED));
  } else {
    amount = roundScale4(val);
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
 * Verifies exact Decimal reconciliation invariants without floating-point epsilon.
 */
export function assertInvoiceReconciliation(
  totals: CalculatedInvoiceTotals,
): void {
  let sumGross = ZERO;
  let sumTaxable = ZERO;
  let sumTax = ZERO;
  let sumLineTotal = ZERO;

  for (const item of totals.items) {
    sumGross = sumGross.add(item.grossAmount);
    sumTaxable = sumTaxable.add(item.taxableAmount);
    sumTax = sumTax.add(item.taxAmount);
    sumLineTotal = sumLineTotal.add(item.lineTotal);
  }

  if (!sumGross.eq(totals.subtotal)) {
    throw new InvoiceCalculationError(
      "RECONCILIATION_ERROR",
      "Sum of line gross amounts does not equal invoice subtotal",
    );
  }
  if (!sumTaxable.eq(totals.taxableAmount)) {
    throw new InvoiceCalculationError(
      "RECONCILIATION_ERROR",
      "Sum of line taxable amounts does not equal invoice taxable amount",
    );
  }
  if (!sumTax.eq(totals.taxTotal)) {
    throw new InvoiceCalculationError(
      "RECONCILIATION_ERROR",
      "Sum of line tax amounts does not equal invoice tax total",
    );
  }
  if (!sumLineTotal.eq(totals.totalAmount)) {
    throw new InvoiceCalculationError(
      "RECONCILIATION_ERROR",
      "Sum of line totals does not equal invoice total amount",
    );
  }
  if (!totals.taxableAmount.add(totals.taxTotal).eq(totals.totalAmount)) {
    throw new InvoiceCalculationError(
      "RECONCILIATION_ERROR",
      "Taxable amount + tax total does not equal invoice total amount",
    );
  }
}

/**
 * Centralized, deterministic, Decimal-safe invoice financial calculation engine.
 * Sequence:
 * 1. Line grossAmount = quantity * unitPrice
 * 2. Line-level discount -> netAfterLineDiscount
 * 3. Invoice-level pre-tax discounts allocated proportionally with remainder on last positive item
 * 4. Item taxableAmount = netAfterLineDiscount - allocatedInvoiceDiscount
 * 5. Item taxes computed on item taxableAmount
 * 6. Invoice totals aggregated, balanceDue computed, and exact Decimal reconciliation verified
 */
export function calculateInvoiceDraft(
  itemsInput: InvoiceItemInput[],
  invoiceDiscountsInput: InvoiceDiscountInput[] = [],
  existingAmountPaid: DecimalValue = ZERO,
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
    const quantity = roundScale4(new Decimal(item.quantity));
    const unitPrice = roundScale4(new Decimal(item.unitPrice));

    if (!quantity.isFinite() || quantity.lte(0)) {
      throw new InvoiceCalculationError(
        "INVALID_QUANTITY",
        `Line ${lineNumber}: quantity must be greater than 0`,
      );
    }
    if (!unitPrice.isFinite() || unitPrice.lt(0)) {
      throw new InvoiceCalculationError(
        "INVALID_UNIT_PRICE",
        `Line ${lineNumber}: unit price cannot be negative`,
      );
    }

    const grossAmount = roundScale4(quantity.mul(unitPrice));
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
        discountValue: roundScale4(new Decimal(item.discount.discountValue)),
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
      discountValue: roundScale4(new Decimal(d.discountValue)),
      discountAmount: amount,
    });
  }

  const totalDiscount = roundScale4(
    totalLineDiscounts.add(totalInvoiceLevelDiscount),
  );
  const invoiceTaxableAmount = roundScale4(subtotal.sub(totalDiscount));

  if (invoiceTaxableAmount.lt(0)) {
    throw new InvoiceCalculationError(
      "NEGATIVE_TAXABLE_AMOUNT",
      "Total discounts cannot exceed invoice subtotal",
    );
  }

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
          allocatedInvDiscount = roundScale4(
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

      const itemTaxableAmount = roundScale4(
        entry.netAfterLineDiscount.sub(allocatedInvDiscount),
      );

      const seenTaxTypes = new Set<string>();
      let itemTaxAmount = ZERO;
      let itemTaxRateSum = ZERO;

      const calculatedTaxes: CalculatedTaxLine[] = entry.item.taxes.map(
        (tax) => {
          const taxRate = roundScale4(new Decimal(tax.taxRate));
          if (!taxRate.isFinite() || taxRate.lt(0) || taxRate.gt(HUNDRED)) {
            throw new InvoiceCalculationError(
              "INVALID_TAX_RATE",
              `Line ${entry.lineNumber}: tax rate must be between 0 and 100`,
            );
          }

          if (tax.taxType !== "OTHER") {
            if (seenTaxTypes.has(tax.taxType)) {
              throw new InvoiceCalculationError(
                "DUPLICATE_TAX_TYPE",
                `Line ${entry.lineNumber}: duplicate taxType "${tax.taxType}" on the same item`,
              );
            }
            seenTaxTypes.add(tax.taxType);
          }

          const taxAmount = roundScale4(
            itemTaxableAmount.mul(taxRate).div(HUNDRED),
          );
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

      itemTaxAmount = roundScale4(itemTaxAmount);
      itemTaxRateSum = roundScale4(itemTaxRateSum);
      const lineTotal = roundScale4(itemTaxableAmount.add(itemTaxAmount));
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
        allocatedInvoiceDiscount: allocatedInvDiscount,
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

  const subtotalRounded = roundScale4(subtotal);
  const taxTotalRounded = roundScale4(invoiceTaxTotal);
  const totalAmount = roundScale4(invoiceTaxableAmount.add(taxTotalRounded));
  const amountPaidRounded = roundScale4(existingAmountPaid);
  const balanceDue = roundScale4(totalAmount.sub(amountPaidRounded));

  const totals: CalculatedInvoiceTotals = {
    subtotal: subtotalRounded,
    discountTotal: totalDiscount,
    taxableAmount: invoiceTaxableAmount,
    taxTotal: taxTotalRounded,
    totalAmount,
    amountPaid: amountPaidRounded,
    balanceDue,
    items: calculatedItems,
    invoiceDiscounts,
  };

  assertInvoiceReconciliation(totals);
  return totals;
}
