import PDFDocument from "pdfkit";

export interface InvoicePdfTaxLine {
  taxName: string;
  taxCode: string | null;
  taxType: string;
  taxRate: string;
  taxAmount: string;
}

export interface InvoicePdfItem {
  lineNumber: number;
  description: string;
  itemCode: string | null;
  quantity: string;
  unitOfMeasure: string | null;
  unitPrice: string;
  discountAmount: string;
  taxAmount: string;
  lineTotal: string;
}

export interface InvoicePdfAddress {
  addressLine1?: string;
  addressLine2?: string | null;
  city?: string;
  state?: string | null;
  postalCode?: string | null;
  country?: string;
}

export interface InvoicePdfTemplateData {
  isPreview: boolean;
  documentVersion: number;
  generatedAt: Date;
  organizationName: string;
  invoiceNumber: string | null;
  invoiceReference: string;
  status: string;
  currency: string;
  issueDate: Date | null;
  dueDate: Date | null;
  supplyDate: Date | null;
  placeOfSupply: string | null;
  customer: {
    displayName: string;
    customerCode: string | null;
    taxId: string | null;
    email: string | null;
  };
  billingAddress: InvoicePdfAddress | null;
  shippingAddress: InvoicePdfAddress | null;
  items: InvoicePdfItem[];
  taxBreakdown: InvoicePdfTaxLine[];
  subtotal: string;
  discountTotal: string;
  taxableAmount: string;
  taxTotal: string;
  totalAmount: string;
  amountPaid: string;
  balanceDue: string;
  notes: string | null;
  termsAndConditions: string | null;
}

function formatDate(d: Date | null): string {
  if (!d) {
    return "—";
  }
  return d.toISOString().slice(0, 10);
}

function formatAddressLines(addr: InvoicePdfAddress | null): string[] {
  if (!addr) {
    return ["—"];
  }
  const lines: string[] = [];
  if (addr.addressLine1) lines.push(addr.addressLine1);
  if (addr.addressLine2) lines.push(addr.addressLine2);
  const cityState = [addr.city, addr.state, addr.postalCode]
    .filter(Boolean)
    .join(", ");
  if (cityState) lines.push(cityState);
  if (addr.country) lines.push(addr.country);
  return lines.length > 0 ? lines : ["—"];
}

function drawTableHeader(doc: PDFKit.PDFDocument, y: number): number {
  doc
    .font("Helvetica-Bold")
    .fontSize(8.5)
    .fillColor("#1E293B");
  doc.rect(40, y, 515, 20).fill("#F1F5F9");
  doc.fillColor("#1E293B");

  doc.text("#", 45, y + 6, { width: 20 });
  doc.text("Description", 68, y + 6, { width: 155 });
  doc.text("Code", 225, y + 6, { width: 50 });
  doc.text("Qty", 278, y + 6, { width: 42, align: "right" });
  doc.text("Unit Price", 324, y + 6, { width: 58, align: "right" });
  doc.text("Disc.", 386, y + 6, { width: 48, align: "right" });
  doc.text("Tax", 438, y + 6, { width: 48, align: "right" });
  doc.text("Total", 490, y + 6, { width: 60, align: "right" });

  return y + 24;
}

export async function renderInvoicePdf(
  data: InvoicePdfTemplateData,
): Promise<Buffer> {
  return new Promise<Buffer>((resolve, reject) => {
    const doc = new PDFDocument({
      size: "A4",
      margin: 40,
      bufferPages: true,
      info: {
        Title: data.invoiceNumber
          ? `Invoice ${data.invoiceNumber}`
          : `Invoice Preview ${data.invoiceReference}`,
        Author: data.organizationName,
        Creator: "FinFlow Enterprise",
      },
    });

    const chunks: Buffer[] = [];
    doc.on("data", (chunk: Buffer) => chunks.push(chunk));
    doc.on("end", () => resolve(Buffer.concat(chunks)));
    doc.on("error", reject);

    // Preview banner
    if (data.isPreview) {
      doc
        .save()
        .rect(40, 28, 515, 20)
        .fill("#FEF3C7")
        .fillColor("#92400E")
        .font("Helvetica-Bold")
        .fontSize(9)
        .text(
          "DRAFT PREVIEW — NOT AN OFFICIAL TAX INVOICE",
          40,
          34,
          { width: 515, align: "center" },
        )
        .restore();
    }

    const headerTop = data.isPreview ? 60 : 40;

    // Company & Invoice Header
    doc
      .font("Helvetica-Bold")
      .fontSize(16)
      .fillColor("#0F172A")
      .text(data.organizationName, 40, headerTop, { width: 280 });

    doc
      .font("Helvetica-Bold")
      .fontSize(18)
      .fillColor("#0F172A")
      .text(data.isPreview ? "INVOICE PREVIEW" : "INVOICE", 340, headerTop, {
        width: 215,
        align: "right",
      });

    doc.font("Helvetica").fontSize(9).fillColor("#475569");
    let metaY = headerTop + 24;
    const metaLines: Array<[string, string]> = [
      ["Invoice No:", data.invoiceNumber ?? "UNASSIGNED (DRAFT)"],
      ["Reference:", data.invoiceReference],
      ["Status:", data.status],
      ["Currency:", data.currency],
      ["Issue Date:", formatDate(data.issueDate)],
      ["Due Date:", formatDate(data.dueDate)],
    ];
    if (data.supplyDate) {
      metaLines.push(["Supply Date:", formatDate(data.supplyDate)]);
    }
    if (data.placeOfSupply) {
      metaLines.push(["Place of Supply:", data.placeOfSupply]);
    }

    for (const [label, val] of metaLines) {
      doc
        .font("Helvetica-Bold")
        .text(label, 355, metaY, { width: 90, align: "right" });
      doc
        .font("Helvetica")
        .text(val, 450, metaY, { width: 105, align: "right" });
      metaY += 13;
    }

    // Customer & Address Snapshots
    const custTop = Math.max(headerTop + 36, metaY + 8);
    doc
      .font("Helvetica-Bold")
      .fontSize(9.5)
      .fillColor("#0F172A")
      .text("Billed To", 40, custTop);

    doc.font("Helvetica").fontSize(9).fillColor("#334155");
    let billY = custTop + 14;
    doc.font("Helvetica-Bold").text(data.customer.displayName, 40, billY, { width: 240 });
    billY += 13;
    doc.font("Helvetica");
    if (data.customer.customerCode) {
      doc.text(`Customer Code: ${data.customer.customerCode}`, 40, billY, { width: 240 });
      billY += 12;
    }
    if (data.customer.taxId) {
      doc.text(`Tax ID: ${data.customer.taxId}`, 40, billY, { width: 240 });
      billY += 12;
    }
    for (const line of formatAddressLines(data.billingAddress)) {
      doc.text(line, 40, billY, { width: 240 });
      billY += 12;
    }

    let shipY = custTop;
    if (data.shippingAddress) {
      doc
        .font("Helvetica-Bold")
        .fontSize(9.5)
        .fillColor("#0F172A")
        .text("Ship To", 300, shipY);
      shipY += 14;
      doc.font("Helvetica").fontSize(9).fillColor("#334155");
      for (const line of formatAddressLines(data.shippingAddress)) {
        doc.text(line, 300, shipY, { width: 240 });
        shipY += 12;
      }
    }

    let y = Math.max(billY, shipY) + 16;
    y = drawTableHeader(doc, y);

    // Line items with multi-page wrapping
    for (const item of data.items) {
      doc.font("Helvetica").fontSize(8.5).fillColor("#1E293B");
      const descHeight = doc.heightOfString(item.description, { width: 155 });
      const rowHeight = Math.max(18, descHeight + 6);

      if (y + rowHeight > 745) {
        doc.addPage();
        y = drawTableHeader(doc, 40);
      }

      doc.font("Helvetica").fontSize(8.5).fillColor("#1E293B");
      doc.text(String(item.lineNumber), 45, y + 4, { width: 20 });
      doc.text(item.description, 68, y + 4, { width: 155 });
      doc.text(item.itemCode ?? "—", 225, y + 4, { width: 50 });
      doc.text(
        item.unitOfMeasure ? `${item.quantity} ${item.unitOfMeasure}` : item.quantity,
        278,
        y + 4,
        { width: 42, align: "right" },
      );
      doc.text(item.unitPrice, 324, y + 4, { width: 58, align: "right" });
      doc.text(item.discountAmount, 386, y + 4, { width: 48, align: "right" });
      doc.text(item.taxAmount, 438, y + 4, { width: 48, align: "right" });
      doc.text(item.lineTotal, 490, y + 4, { width: 60, align: "right" });

      y += rowHeight;
      doc
        .moveTo(40, y)
        .lineTo(555, y)
        .strokeColor("#E2E8F0")
        .lineWidth(0.5)
        .stroke();
    }

    // Financial Summary
    if (y + 150 > 750) {
      doc.addPage();
      y = 40;
    } else {
      y += 16;
    }

    const summaryRows: Array<[string, string, boolean?]> = [
      ["Subtotal:", `${data.currency} ${data.subtotal}`],
      ["Discount Total:", `${data.currency} ${data.discountTotal}`],
      ["Taxable Amount:", `${data.currency} ${data.taxableAmount}`],
    ];

    for (const tax of data.taxBreakdown) {
      summaryRows.push([
        `${tax.taxName} (${tax.taxRate}%):`,
        `${data.currency} ${tax.taxAmount}`,
      ]);
    }

    summaryRows.push(["Tax Total:", `${data.currency} ${data.taxTotal}`]);
    summaryRows.push(["Total Amount:", `${data.currency} ${data.totalAmount}`, true]);
    summaryRows.push(["Amount Paid:", `${data.currency} ${data.amountPaid}`]);
    summaryRows.push(["Balance Due:", `${data.currency} ${data.balanceDue}`, true]);

    for (const [label, val, bold] of summaryRows) {
      doc
        .font(bold ? "Helvetica-Bold" : "Helvetica")
        .fontSize(bold ? 10 : 9)
        .fillColor("#0F172A");
      doc.text(label, 330, y, { width: 120, align: "right" });
      doc.text(val, 455, y, { width: 100, align: "right" });
      y += bold ? 16 : 13;
    }

    // Notes & Terms
    if (data.notes || data.termsAndConditions) {
      if (y + 70 > 750) {
        doc.addPage();
        y = 40;
      } else {
        y += 14;
      }
      if (data.notes) {
        doc.font("Helvetica-Bold").fontSize(9).fillColor("#0F172A").text("Notes", 40, y);
        y += 12;
        doc.font("Helvetica").fontSize(8.5).fillColor("#475569").text(data.notes, 40, y, {
          width: 515,
        });
        y += doc.heightOfString(data.notes, { width: 515 }) + 10;
      }
      if (data.termsAndConditions) {
        doc
          .font("Helvetica-Bold")
          .fontSize(9)
          .fillColor("#0F172A")
          .text("Terms & Conditions", 40, y);
        y += 12;
        doc
          .font("Helvetica")
          .fontSize(8.5)
          .fillColor("#475569")
          .text(data.termsAndConditions, 40, y, { width: 515 });
      }
    }

    // Footer with page numbering and generation metadata on every page
    const pageRange = doc.bufferedPageRange();
    for (let i = 0; i < pageRange.count; i++) {
      doc.switchToPage(i);
      doc
        .font("Helvetica")
        .fontSize(7.5)
        .fillColor("#64748B")
        .text(
          `Generated ${data.generatedAt.toISOString()} | Doc v${data.documentVersion} | Page ${i + 1} of ${pageRange.count}`,
          40,
          785,
          { width: 515, align: "center" },
        );
    }

    doc.end();
  });
}
