import {
  INVOICE_STATUS_LABELS,
  MOCK_INVOICES,
  MOCK_INVOICE_HISTORY,
  MOCK_INVOICE_PAYMENTS,
  MOCK_INVOICE_TEMPLATES,
  MOCK_MONTHLY_INVOICE_TREND,
  MOCK_RECURRING_SCHEDULES,
} from "../data/invoices.mock";
import type {
  InvoiceFormValues,
  RecordPaymentFormValues,
} from "../schemas/invoice.schema";
import type {
  FinanceApproverRole,
  Invoice,
  InvoiceDashboardResult,
  InvoiceDateRange,
  InvoiceHistoryAction,
  InvoiceHistoryEntry,
  InvoiceListParams,
  InvoicePaymentRecord,
  InvoiceStatus,
  InvoiceTemplate,
  PaginatedResult,
  RecurringInvoiceSchedule,
} from "../types/invoice.types";
import {
  calculateInvoiceTotals,
  calculatePaymentSummary,
  deriveEffectiveInvoiceStatus,
  roundCurrency,
  toCents,
  validateInvoiceTransition,
} from "../utils/invoice.utils";

export interface InvoiceService {
  getDashboard(dateRange: InvoiceDateRange): Promise<InvoiceDashboardResult>;
  listInvoices(params?: InvoiceListParams): Promise<PaginatedResult<Invoice>>;
  getInvoiceById(id: string): Promise<{
    invoice: Invoice;
    payments: InvoicePaymentRecord[];
    history: InvoiceHistoryEntry[];
  }>;
  createDraftInvoice(values: InvoiceFormValues): Promise<Invoice>;
  updateDraftInvoice(id: string, values: InvoiceFormValues): Promise<Invoice>;
  duplicateInvoice(id: string): Promise<Invoice>;
  submitForApproval(id: string, actorName: string): Promise<Invoice>;
  approveInvoice(
    id: string,
    actorName: string,
    actorRole: FinanceApproverRole
  ): Promise<Invoice>;
  rejectInvoice(
    id: string,
    actorName: string,
    actorRole: FinanceApproverRole,
    reason: string
  ): Promise<Invoice>;
  issueInvoice(id: string, actorName: string): Promise<Invoice>;
  cancelInvoice(id: string, actorName: string, reason: string): Promise<Invoice>;
  voidInvoice(id: string, actorName: string, reason: string): Promise<Invoice>;
  recordPayment(
    invoiceId: string,
    values: RecordPaymentFormValues,
    actorName: string,
    confirmed: boolean
  ): Promise<InvoicePaymentRecord>;
  reversePayment(
    invoiceId: string,
    paymentId: string,
    actorName: string,
    reason: string
  ): Promise<InvoicePaymentRecord>;
  listTemplates(): Promise<InvoiceTemplate[]>;
  listRecurringSchedules(): Promise<RecurringInvoiceSchedule[]>;
  toggleRecurringSchedule(id: string): Promise<RecurringInvoiceSchedule>;
  simulateRecurringGeneration(scheduleId: string): Promise<Invoice>;
  listHistory(action?: InvoiceHistoryAction | "all"): Promise<InvoiceHistoryEntry[]>;
}

const DATE_RANGE_SCALE: Record<InvoiceDateRange, number> = {
  "30d": 1,
  "90d": 2.4,
  ytd: 4.2,
  "12m": 5.1,
};

/**
 * In-memory mock repository for Phase 2E Invoice Management.
 * Enforces draft-only edits, approval-before-issue, overdue derivation,
 * immutable payment records, and non-destructive voiding in session state only.
 */
export class MockInvoiceService implements InvoiceService {
  private invoices: Invoice[];
  private payments: InvoicePaymentRecord[];
  private templates: InvoiceTemplate[];
  private recurring: RecurringInvoiceSchedule[];
  private history: InvoiceHistoryEntry[];
  private readonly referenceDate = "2026-12-18";

  constructor(seed?: {
    invoices?: Invoice[];
    payments?: InvoicePaymentRecord[];
    templates?: InvoiceTemplate[];
    recurring?: RecurringInvoiceSchedule[];
    history?: InvoiceHistoryEntry[];
  }) {
    this.invoices = structuredClone(seed?.invoices ?? MOCK_INVOICES);
    this.payments = structuredClone(seed?.payments ?? MOCK_INVOICE_PAYMENTS);
    this.templates = structuredClone(seed?.templates ?? MOCK_INVOICE_TEMPLATES);
    this.recurring = structuredClone(
      seed?.recurring ?? MOCK_RECURRING_SCHEDULES
    );
    this.history = structuredClone(seed?.history ?? MOCK_INVOICE_HISTORY);
  }

  private withDerivedStatus(invoice: Invoice): Invoice {
    const derived = deriveEffectiveInvoiceStatus(invoice, this.referenceDate);
    return { ...invoice, status: derived };
  }

  async getDashboard(dateRange: InvoiceDateRange): Promise<InvoiceDashboardResult> {
    const scale = DATE_RANGE_SCALE[dateRange];

    let totalInvoicedAmount = 0;
    let totalPaidAmount = 0;
    let outstandingAmount = 0;
    let overdueAmount = 0;
    let draftCount = 0;

    const statusMap = new Map<InvoiceStatus, { count: number; amount: number }>();
    const customerMap = new Map<
      string,
      { customerId: string; customerName: string; totalInvoiced: number; invoiceCount: number }
    >();

    const effectiveInvoices = this.invoices.map((inv) =>
      this.withDerivedStatus(inv)
    );

    for (const inv of effectiveInvoices) {
      if (inv.status === "draft") draftCount += 1;

      if (inv.status !== "cancelled" && inv.status !== "void" && inv.status !== "rejected") {
        totalInvoicedAmount += inv.invoiceTotal;
        totalPaidAmount += inv.paidAmount;
        outstandingAmount += inv.outstandingAmount;
        if (inv.status === "overdue") {
          overdueAmount += inv.outstandingAmount;
        }
      }

      const sEntry = statusMap.get(inv.status) ?? { count: 0, amount: 0 };
      sEntry.count += 1;
      sEntry.amount = roundCurrency(sEntry.amount + inv.invoiceTotal);
      statusMap.set(inv.status, sEntry);

      const cEntry = customerMap.get(inv.customerId) ?? {
        customerId: inv.customerId,
        customerName: inv.customerName,
        totalInvoiced: 0,
        invoiceCount: 0,
      };
      cEntry.totalInvoiced = roundCurrency(cEntry.totalInvoiced + inv.invoiceTotal);
      cEntry.invoiceCount += 1;
      customerMap.set(inv.customerId, cEntry);
    }

    return {
      dateRange,
      metrics: {
        totalInvoicedAmount: roundCurrency(totalInvoicedAmount * scale),
        totalPaidAmount: roundCurrency(totalPaidAmount * scale),
        outstandingAmount: roundCurrency(outstandingAmount * scale),
        overdueAmount: roundCurrency(overdueAmount * scale),
        draftCount,
      },
      monthlyTrend: MOCK_MONTHLY_INVOICE_TREND.map((m) => ({
        ...m,
        invoiced: roundCurrency(m.invoiced * (0.85 + scale * 0.15)),
        paid: roundCurrency(m.paid * (0.85 + scale * 0.15)),
      })),
      statusDistribution: Array.from(statusMap.entries()).map(([status, v]) => ({
        status: INVOICE_STATUS_LABELS[status],
        count: v.count,
        amount: v.amount,
      })),
      recentInvoices: structuredClone(effectiveInvoices.slice(0, 6)),
      topCustomers: Array.from(customerMap.values())
        .sort((a, b) => b.totalInvoiced - a.totalInvoiced)
        .slice(0, 5),
    };
  }

  async listInvoices(
    params: InvoiceListParams = {}
  ): Promise<PaginatedResult<Invoice>> {
    const {
      search = "",
      customerId = "all",
      status = "all",
      dateFrom,
      dateTo,
      sortBy = "invoiceDate",
      sortDirection = "desc",
      page = 1,
      pageSize = 10,
    } = params;

    const query = search.trim().toLowerCase();
    const effective = this.invoices.map((inv) => this.withDerivedStatus(inv));

    const filtered = effective.filter((inv) => {
      if (customerId !== "all" && inv.customerId !== customerId) return false;
      if (status !== "all" && inv.status !== status) return false;
      if (dateFrom && inv.invoiceDate < dateFrom) return false;
      if (dateTo && inv.invoiceDate > dateTo) return false;
      if (query) {
        const matches =
          inv.id.toLowerCase().includes(query) ||
          inv.draftNumber.toLowerCase().includes(query) ||
          (inv.invoiceNumber?.toLowerCase().includes(query) ?? false) ||
          inv.customerName.toLowerCase().includes(query) ||
          inv.customerEmail.toLowerCase().includes(query);
        if (!matches) return false;
      }
      return true;
    });

    const sorted = [...filtered].sort((a, b) => {
      let cmp = 0;
      if (sortBy === "invoiceTotal" || sortBy === "outstandingAmount") {
        cmp = a[sortBy] - b[sortBy];
      } else {
        cmp = String(a[sortBy]).localeCompare(String(b[sortBy]));
      }
      return sortDirection === "asc" ? cmp : -cmp;
    });

    const safeSize = Math.max(1, pageSize);
    const total = sorted.length;
    const totalPages = Math.max(1, Math.ceil(total / safeSize));
    const safePage = Math.min(Math.max(1, page), totalPages);
    const start = (safePage - 1) * safeSize;

    return {
      items: structuredClone(sorted.slice(start, start + safeSize)),
      total,
      page: safePage,
      pageSize: safeSize,
      totalPages,
    };
  }

  async getInvoiceById(id: string) {
    const raw = this.invoices.find((i) => i.id === id);
    if (!raw) {
      throw new Error(`Invoice "${id}" was not found.`);
    }

    const invoice = this.withDerivedStatus(raw);
    const payments = this.payments
      .filter((p) => p.invoiceId === id)
      .sort((a, b) => b.paymentDate.localeCompare(a.paymentDate));
    const history = this.history.filter((h) => h.affectedRecordId === id);

    return {
      invoice: structuredClone(invoice),
      payments: structuredClone(payments),
      history: structuredClone(history),
    };
  }

  async createDraftInvoice(values: InvoiceFormValues): Promise<Invoice> {
    const totals = calculateInvoiceTotals(values.lineItems);
    const now = new Date().toISOString();
    const seq = 6001 + this.invoices.length;
    const id = `INV-REC-${seq}`;
    const draftNumber = `DRF-2026-${401 + this.invoices.length}`;

    const draft: Invoice = {
      id,
      draftNumber,
      customerId: values.customerId,
      customerName: values.customerName,
      customerEmail: values.customerEmail,
      contactPerson: values.contactPerson,
      billingAddress: values.billingAddress,
      invoiceDate: values.invoiceDate,
      dueDate: values.dueDate,
      paymentTerms: values.paymentTerms,
      purchaseOrderNumber: values.purchaseOrderNumber || undefined,
      currency: values.currency,
      lineItems: totals.lineItems,
      subtotal: totals.subtotal,
      discountTotal: totals.discountTotal,
      taxTotal: totals.taxTotal,
      invoiceTotal: totals.invoiceTotal,
      paidAmount: 0,
      outstandingAmount: totals.invoiceTotal,
      status: "draft",
      notes: values.notes || undefined,
      paymentInstructions: values.paymentInstructions || undefined,
      templateId: values.templateId || undefined,
      createdBy: "Marcus Holloway (Billing Analyst)",
      createdAt: now,
      updatedAt: now,
    };

    this.invoices.unshift(draft);
    this.history.unshift({
      id: `ihist-${Date.now()}`,
      action: "draft_created",
      actor: draft.createdBy,
      timestamp: now,
      affectedRecordId: id,
      description: `Created draft ${draftNumber} for ${draft.customerName} ($${draft.invoiceTotal.toFixed(2)}).`,
    });

    return structuredClone(draft);
  }

  async updateDraftInvoice(
    id: string,
    values: InvoiceFormValues
  ): Promise<Invoice> {
    const index = this.invoices.findIndex((i) => i.id === id);
    if (index === -1) {
      throw new Error(`Invoice "${id}" was not found.`);
    }

    const existing = this.invoices[index];
    if (existing.status !== "draft") {
      throw new Error(
        `Only Draft invoices can be edited (current status: ${existing.status}). Issued invoices are immutable.`
      );
    }

    const totals = calculateInvoiceTotals(values.lineItems);
    const now = new Date().toISOString();

    const updated: Invoice = {
      ...existing,
      customerId: values.customerId,
      customerName: values.customerName,
      customerEmail: values.customerEmail,
      contactPerson: values.contactPerson,
      billingAddress: values.billingAddress,
      invoiceDate: values.invoiceDate,
      dueDate: values.dueDate,
      paymentTerms: values.paymentTerms,
      purchaseOrderNumber: values.purchaseOrderNumber || undefined,
      currency: values.currency,
      lineItems: totals.lineItems,
      subtotal: totals.subtotal,
      discountTotal: totals.discountTotal,
      taxTotal: totals.taxTotal,
      invoiceTotal: totals.invoiceTotal,
      outstandingAmount: totals.invoiceTotal,
      notes: values.notes || undefined,
      paymentInstructions: values.paymentInstructions || undefined,
      updatedAt: now,
    };

    this.invoices[index] = updated;
    this.history.unshift({
      id: `ihist-${Date.now()}`,
      action: "invoice_updated",
      actor: "Marcus Holloway (Billing Analyst)",
      timestamp: now,
      affectedRecordId: id,
      description: `Updated draft ${updated.draftNumber}.`,
    });

    return structuredClone(updated);
  }

  async duplicateInvoice(id: string): Promise<Invoice> {
    const source = this.invoices.find((i) => i.id === id);
    if (!source) {
      throw new Error(`Invoice "${id}" was not found.`);
    }

    return this.createDraftInvoice({
      customerId: source.customerId,
      customerName: source.customerName,
      customerEmail: source.customerEmail,
      contactPerson: source.contactPerson,
      billingAddress: source.billingAddress,
      invoiceDate: this.referenceDate,
      dueDate: source.dueDate >= this.referenceDate ? source.dueDate : "2027-01-17",
      paymentTerms: source.paymentTerms,
      purchaseOrderNumber: source.purchaseOrderNumber ?? "",
      currency: source.currency,
      notes: source.notes ?? "",
      paymentInstructions: source.paymentInstructions ?? "",
      templateId: source.templateId ?? "",
      lineItems: source.lineItems.map((li) => ({
        description: li.description,
        quantity: li.quantity,
        unitPrice: li.unitPrice,
        discountType: li.discountType,
        discountValue: li.discountValue,
        taxRatePercent: li.taxRatePercent,
      })),
    });
  }

  async submitForApproval(id: string, actorName: string): Promise<Invoice> {
    const index = this.invoices.findIndex((i) => i.id === id);
    if (index === -1) throw new Error(`Invoice "${id}" was not found.`);

    const existing = this.invoices[index];
    const check = validateInvoiceTransition(existing.status, "pending_approval");
    if (!check.valid) throw new Error(check.reason);

    const now = new Date().toISOString();
    const updated: Invoice = {
      ...existing,
      status: "pending_approval",
      submittedAt: now,
      updatedAt: now,
    };
    this.invoices[index] = updated;
    this.history.unshift({
      id: `ihist-${Date.now()}`,
      action: "submitted_for_approval",
      actor: actorName,
      timestamp: now,
      affectedRecordId: id,
      description: `Submitted ${existing.draftNumber} for Finance Manager approval.`,
    });

    return structuredClone(updated);
  }

  async approveInvoice(
    id: string,
    actorName: string,
    actorRole: FinanceApproverRole
  ): Promise<Invoice> {
    if (actorRole !== "finance_manager") {
      throw new Error("Only a Finance Manager can approve invoices.");
    }

    const index = this.invoices.findIndex((i) => i.id === id);
    if (index === -1) throw new Error(`Invoice "${id}" was not found.`);

    const existing = this.invoices[index];
    const check = validateInvoiceTransition(existing.status, "approved");
    if (!check.valid) throw new Error(check.reason);

    if (existing.createdBy === actorName) {
      throw new Error("Self-approval prevented: creator cannot approve their own invoice.");
    }

    const now = new Date().toISOString();
    const updated: Invoice = {
      ...existing,
      status: "approved",
      approvedBy: actorName,
      approvedAt: now,
      updatedAt: now,
    };
    this.invoices[index] = updated;
    this.history.unshift({
      id: `ihist-${Date.now()}`,
      action: "approved",
      actor: actorName,
      timestamp: now,
      affectedRecordId: id,
      description: `Approved ${existing.draftNumber} for issuance.`,
    });

    return structuredClone(updated);
  }

  async rejectInvoice(
    id: string,
    actorName: string,
    actorRole: FinanceApproverRole,
    reason: string
  ): Promise<Invoice> {
    if (actorRole !== "finance_manager") {
      throw new Error("Only a Finance Manager can reject invoices.");
    }
    if (!reason.trim()) {
      throw new Error("A rejection reason is required.");
    }

    const index = this.invoices.findIndex((i) => i.id === id);
    if (index === -1) throw new Error(`Invoice "${id}" was not found.`);

    const existing = this.invoices[index];
    const check = validateInvoiceTransition(existing.status, "rejected");
    if (!check.valid) throw new Error(check.reason);

    const now = new Date().toISOString();
    const updated: Invoice = {
      ...existing,
      status: "rejected",
      updatedAt: now,
    };
    this.invoices[index] = updated;
    this.history.unshift({
      id: `ihist-${Date.now()}`,
      action: "rejected",
      actor: actorName,
      timestamp: now,
      affectedRecordId: id,
      description: `Rejected ${existing.draftNumber}. Reason: ${reason.trim()}`,
    });

    return structuredClone(updated);
  }

  async issueInvoice(id: string, actorName: string): Promise<Invoice> {
    const index = this.invoices.findIndex((i) => i.id === id);
    if (index === -1) throw new Error(`Invoice "${id}" was not found.`);

    const existing = this.invoices[index];
    const check = validateInvoiceTransition(existing.status, "issued");
    if (!check.valid) throw new Error(check.reason);

    const now = new Date().toISOString();
    const invoiceNumber =
      existing.invoiceNumber ?? `INV-2026-${8801 + this.invoices.length}`;

    const updated: Invoice = {
      ...existing,
      invoiceNumber,
      status: "issued",
      issuedAt: now,
      updatedAt: now,
    };
    this.invoices[index] = updated;
    this.history.unshift({
      id: `ihist-${Date.now()}`,
      action: "issued",
      actor: actorName,
      timestamp: now,
      affectedRecordId: id,
      description: `Issued invoice ${invoiceNumber} (locked from silent edits).`,
    });

    return structuredClone(this.withDerivedStatus(updated));
  }

  async cancelInvoice(
    id: string,
    actorName: string,
    reason: string
  ): Promise<Invoice> {
    if (!reason.trim()) {
      throw new Error("A cancellation reason is required.");
    }

    const index = this.invoices.findIndex((i) => i.id === id);
    if (index === -1) throw new Error(`Invoice "${id}" was not found.`);

    const existing = this.withDerivedStatus(this.invoices[index]);
    const check = validateInvoiceTransition(existing.status, "cancelled");
    if (!check.valid) throw new Error(check.reason);

    const now = new Date().toISOString();
    const updated: Invoice = {
      ...existing,
      status: "cancelled",
      cancellationReason: reason.trim(),
      updatedAt: now,
    };
    this.invoices[index] = updated;
    this.history.unshift({
      id: `ihist-${Date.now()}`,
      action: "invoice_cancelled",
      actor: actorName,
      timestamp: now,
      affectedRecordId: id,
      description: `Cancelled ${existing.invoiceNumber ?? existing.draftNumber}. Reason: ${reason.trim()}`,
    });

    return structuredClone(updated);
  }

  async voidInvoice(
    id: string,
    actorName: string,
    reason: string
  ): Promise<Invoice> {
    if (!reason.trim()) {
      throw new Error("A void reason is required.");
    }

    const index = this.invoices.findIndex((i) => i.id === id);
    if (index === -1) throw new Error(`Invoice "${id}" was not found.`);

    const existing = this.withDerivedStatus(this.invoices[index]);
    const check = validateInvoiceTransition(existing.status, "void");
    if (!check.valid) throw new Error(check.reason);

    const now = new Date().toISOString();
    const updated: Invoice = {
      ...existing,
      status: "void",
      voidReason: reason.trim(),
      updatedAt: now,
    };
    this.invoices[index] = updated;
    this.history.unshift({
      id: `ihist-${Date.now()}`,
      action: "invoice_voided",
      actor: actorName,
      timestamp: now,
      affectedRecordId: id,
      description: `Voided ${existing.invoiceNumber ?? existing.draftNumber}. Original record preserved. Reason: ${reason.trim()}`,
    });

    return structuredClone(updated);
  }

  async recordPayment(
    invoiceId: string,
    values: RecordPaymentFormValues,
    actorName: string,
    confirmed: boolean
  ): Promise<InvoicePaymentRecord> {
    if (!confirmed) {
      throw new Error(
        "Payment cannot be marked successful without explicit confirmation."
      );
    }

    const index = this.invoices.findIndex((i) => i.id === invoiceId);
    if (index === -1) throw new Error(`Invoice "${invoiceId}" was not found.`);

    const existing = this.withDerivedStatus(this.invoices[index]);
    if (
      existing.status === "draft" ||
      existing.status === "pending_approval" ||
      existing.status === "cancelled" ||
      existing.status === "void" ||
      existing.status === "rejected"
    ) {
      throw new Error(
        `Cannot record payment for invoice in "${existing.status}" status.`
      );
    }

    const duplicateRef = this.payments.find(
      (p) =>
        p.transactionReference.toLowerCase() ===
          values.transactionReference.trim().toLowerCase() &&
        p.status !== "reversed"
    );
    if (duplicateRef) {
      throw new Error(
        `Duplicate transaction reference "${values.transactionReference}" already recorded.`
      );
    }

    const amountCents = toCents(values.amount);
    const outstandingCents = toCents(existing.outstandingAmount);
    if (amountCents <= 0) {
      throw new Error("Payment amount must be greater than zero.");
    }
    if (amountCents > outstandingCents) {
      throw new Error(
        `Overpayment prevented: amount ($${values.amount.toFixed(2)}) exceeds outstanding balance ($${existing.outstandingAmount.toFixed(2)}).`
      );
    }

    const now = new Date().toISOString();
    const payment: InvoicePaymentRecord = {
      id: `IPAY-${9001 + this.payments.length}`,
      invoiceId,
      amount: roundCurrency(values.amount),
      paymentDate: values.paymentDate,
      paymentMethod: values.paymentMethod,
      transactionReference: values.transactionReference.trim(),
      status: "confirmed",
      recordedBy: actorName,
      notes: values.notes || undefined,
    };

    this.payments.unshift(payment);

    const invPayments = this.payments.filter((p) => p.invoiceId === invoiceId);
    const summary = calculatePaymentSummary(existing.invoiceTotal, invPayments);
    const nextStatus: InvoiceStatus =
      summary.outstandingAmount <= 0 ? "paid" : "partially_paid";

    this.invoices[index] = {
      ...existing,
      paidAmount: summary.paidAmount,
      outstandingAmount: summary.outstandingAmount,
      status: nextStatus,
      updatedAt: now,
    };

    this.history.unshift({
      id: `ihist-${Date.now()}`,
      action: "payment_recorded",
      actor: actorName,
      timestamp: now,
      affectedRecordId: invoiceId,
      description: `Recorded $${payment.amount.toFixed(2)} (${payment.transactionReference}); status is now ${INVOICE_STATUS_LABELS[nextStatus]}.`,
    });

    return structuredClone(payment);
  }

  async reversePayment(
    invoiceId: string,
    paymentId: string,
    actorName: string,
    reason: string
  ): Promise<InvoicePaymentRecord> {
    if (!reason.trim()) {
      throw new Error("A reversal reason is required.");
    }

    const invIndex = this.invoices.findIndex((i) => i.id === invoiceId);
    if (invIndex === -1) throw new Error(`Invoice "${invoiceId}" was not found.`);

    const payIndex = this.payments.findIndex(
      (p) => p.id === paymentId && p.invoiceId === invoiceId
    );
    if (payIndex === -1) {
      throw new Error(`Payment "${paymentId}" was not found.`);
    }

    const original = this.payments[payIndex];
    if (original.status === "reversed" || original.amount < 0) {
      throw new Error("Payment is already reversed.");
    }

    const now = new Date().toISOString();
    const reversal: InvoicePaymentRecord = {
      id: `IPAY-${9001 + this.payments.length}`,
      invoiceId,
      amount: roundCurrency(-Math.abs(original.amount)),
      paymentDate: this.referenceDate,
      paymentMethod: original.paymentMethod,
      transactionReference: `REV-${original.transactionReference}`,
      status: "reversed",
      recordedBy: actorName,
      reversalOfPaymentId: original.id,
      notes: reason.trim(),
    };

    this.payments.unshift(reversal);

    const inv = this.invoices[invIndex];
    const invPayments = this.payments.filter((p) => p.invoiceId === invoiceId);
    const summary = calculatePaymentSummary(inv.invoiceTotal, invPayments);
    const nextStatus: InvoiceStatus =
      summary.paidAmount > 0 ? "partially_paid" : "issued";

    this.invoices[invIndex] = this.withDerivedStatus({
      ...inv,
      paidAmount: summary.paidAmount,
      outstandingAmount: summary.outstandingAmount,
      status: nextStatus,
      updatedAt: now,
    });

    this.history.unshift({
      id: `ihist-${Date.now()}`,
      action: "payment_reversed",
      actor: actorName,
      timestamp: now,
      affectedRecordId: invoiceId,
      description: `Reversed payment ${original.id} (${reversal.transactionReference}). Reason: ${reason.trim()}`,
    });

    return structuredClone(reversal);
  }

  async listTemplates(): Promise<InvoiceTemplate[]> {
    return structuredClone(this.templates);
  }

  async listRecurringSchedules(): Promise<RecurringInvoiceSchedule[]> {
    return structuredClone(this.recurring);
  }

  async toggleRecurringSchedule(id: string): Promise<RecurringInvoiceSchedule> {
    const idx = this.recurring.findIndex((r) => r.id === id);
    if (idx === -1) throw new Error(`Recurring schedule "${id}" not found.`);
    const updated: RecurringInvoiceSchedule = {
      ...this.recurring[idx],
      status: this.recurring[idx].status === "active" ? "paused" : "active",
    };
    this.recurring[idx] = updated;
    return structuredClone(updated);
  }

  async simulateRecurringGeneration(scheduleId: string): Promise<Invoice> {
    const sched = this.recurring.find((r) => r.id === scheduleId);
    if (!sched) throw new Error(`Recurring schedule "${scheduleId}" not found.`);

    return this.createDraftInvoice({
      customerId: sched.customerId,
      customerName: sched.customerName,
      customerEmail: "billing@customer.example.com",
      contactPerson: "Accounts Payable",
      billingAddress: "On-file Customer Billing Address",
      invoiceDate: this.referenceDate,
      dueDate: "2027-01-17",
      paymentTerms: "Net 30",
      purchaseOrderNumber: `REC-${sched.id}`,
      currency: sched.currency,
      notes: `Simulated draft generated from recurring schedule "${sched.name}".`,
      paymentInstructions: "ACH / Wire to FinFlow Mock Treasury.",
      templateId: "",
      lineItems: [
        {
          description: sched.name,
          quantity: 1,
          unitPrice: sched.estimatedTotal,
          discountType: "none",
          discountValue: 0,
          taxRatePercent: 0,
        },
      ],
    });
  }

  async listHistory(
    action: InvoiceHistoryAction | "all" = "all"
  ): Promise<InvoiceHistoryEntry[]> {
    const filtered =
      action === "all"
        ? this.history
        : this.history.filter((h) => h.action === action);
    return structuredClone(
      [...filtered].sort(
        (a, b) =>
          new Date(b.timestamp).getTime() - new Date(a.timestamp).getTime()
      )
    );
  }
}

export const invoiceService: InvoiceService = new MockInvoiceService();
