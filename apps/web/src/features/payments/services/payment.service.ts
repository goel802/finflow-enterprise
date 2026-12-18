import { invoiceService } from "@/features/invoices/services/invoice.service";
import type { InvoicePaymentMethod } from "@/features/invoices/types/invoice.types";
import {
  MOCK_BANK_STATEMENTS,
  MOCK_MONTHLY_COLLECTIONS,
  MOCK_PAYMENT_ALLOCATIONS,
  MOCK_PAYMENT_HISTORY,
  MOCK_PAYMENT_METHODS,
  MOCK_PAYMENT_TRANSACTIONS,
  MOCK_RECONCILIATION_RECORDS,
  MOCK_REFUND_RECORDS,
  PAYMENT_METHOD_LABELS,
} from "../data/payments.mock";
import type {
  RecordManualPaymentValues,
  RequestRefundValues,
} from "../schemas/payment.schema";
import type {
  BankStatementEntry,
  PaginatedResult,
  PaymentAllocation,
  PaymentDashboardResult,
  PaymentDateRange,
  PaymentHistoryEntry,
  PaymentHistoryEventType,
  PaymentMethodConfig,
  PaymentMethodType,
  PaymentReconciliationRecord,
  PaymentReconciliationStatus,
  PaymentReviewerRole,
  PaymentTransaction,
  PaymentTransactionsParams,
  RefundRecord,
} from "../types/payment.types";
import {
  calculateAllocationBalances,
  calculateNetPaymentAmount,
  calculateRemainingRefundable,
  evaluateReconciliationMatch,
  roundCurrency,
  toCents,
  validatePaymentTransition,
  validateRefundTransition,
} from "../utils/payment.utils";

export interface PaymentService {
  getDashboard(dateRange: PaymentDateRange): Promise<PaymentDashboardResult>;
  listTransactions(
    params?: PaymentTransactionsParams
  ): Promise<PaginatedResult<PaymentTransaction>>;
  getTransactionById(id: string): Promise<{
    transaction: PaymentTransaction;
    allocations: PaymentAllocation[];
    refunds: RefundRecord[];
    history: PaymentHistoryEntry[];
  }>;
  recordManualPayment(
    values: RecordManualPaymentValues,
    actorName: string,
    confirmed: boolean,
    idempotencyKey?: string
  ): Promise<PaymentTransaction>;
  retryFailedPayment(
    paymentId: string,
    idempotencyKey: string,
    actorName: string
  ): Promise<PaymentTransaction>;
  allocatePayment(input: {
    paymentId: string;
    invoiceId: string;
    amount: number;
    actorName: string;
  }): Promise<PaymentAllocation>;
  listRefunds(): Promise<RefundRecord[]>;
  getRefundById(id: string): Promise<{
    refund: RefundRecord;
    history: PaymentHistoryEntry[];
  }>;
  requestRefund(
    paymentId: string,
    values: RequestRefundValues,
    actorName: string
  ): Promise<RefundRecord>;
  approveRefund(
    refundId: string,
    actorName: string,
    actorRole: PaymentReviewerRole
  ): Promise<RefundRecord>;
  rejectRefund(
    refundId: string,
    actorName: string,
    actorRole: PaymentReviewerRole,
    reason: string
  ): Promise<RefundRecord>;
  processApprovedRefund(
    refundId: string,
    confirmed: boolean,
    actorName: string
  ): Promise<RefundRecord>;
  listReconciliation(
    status?: PaymentReconciliationStatus | "all"
  ): Promise<{
    records: PaymentReconciliationRecord[];
    statements: BankStatementEntry[];
  }>;
  getReconciliationById(id: string): Promise<{
    record: PaymentReconciliationRecord;
    statements: BankStatementEntry[];
    history: PaymentHistoryEntry[];
  }>;
  runAutoReconciliation(actorName: string): Promise<number>;
  manualMatchReconciliation(input: {
    reconciliationId: string;
    statementId: string;
    actorName: string;
  }): Promise<PaymentReconciliationRecord>;
  listPaymentMethods(): Promise<PaymentMethodConfig[]>;
  togglePaymentMethod(id: string): Promise<PaymentMethodConfig>;
  listHistory(
    event?: PaymentHistoryEventType | "all"
  ): Promise<PaymentHistoryEntry[]>;
}

const DATE_RANGE_SCALE: Record<PaymentDateRange, number> = {
  "30d": 1,
  "90d": 2.4,
  ytd: 4.1,
  "12m": 5.0,
};

function mapToInvoicePaymentMethod(
  method: PaymentMethodType
): InvoicePaymentMethod {
  if (method === "bank_transfer") return "ach";
  if (method === "credit_card" || method === "debit_card") return "card";
  if (method === "cheque") return "check";
  return "mock_settlement";
}

export class MockPaymentService implements PaymentService {
  private transactions: PaymentTransaction[];
  private allocations: PaymentAllocation[];
  private refunds: RefundRecord[];
  private statements: BankStatementEntry[];
  private reconciliation: PaymentReconciliationRecord[];
  private methods: PaymentMethodConfig[];
  private history: PaymentHistoryEntry[];
  private executedIdempotencyKeys: Set<string>;

  constructor(seed?: {
    transactions?: PaymentTransaction[];
    allocations?: PaymentAllocation[];
    refunds?: RefundRecord[];
    statements?: BankStatementEntry[];
    reconciliation?: PaymentReconciliationRecord[];
    methods?: PaymentMethodConfig[];
    history?: PaymentHistoryEntry[];
  }) {
    this.transactions = structuredClone(
      seed?.transactions ?? MOCK_PAYMENT_TRANSACTIONS
    );
    this.allocations = structuredClone(
      seed?.allocations ?? MOCK_PAYMENT_ALLOCATIONS
    );
    this.refunds = structuredClone(seed?.refunds ?? MOCK_REFUND_RECORDS);
    this.statements = structuredClone(seed?.statements ?? MOCK_BANK_STATEMENTS);
    this.reconciliation = structuredClone(
      seed?.reconciliation ?? MOCK_RECONCILIATION_RECORDS
    );
    this.methods = structuredClone(seed?.methods ?? MOCK_PAYMENT_METHODS);
    this.history = structuredClone(seed?.history ?? MOCK_PAYMENT_HISTORY);
    this.executedIdempotencyKeys = new Set();
  }

  async getDashboard(
    dateRange: PaymentDateRange
  ): Promise<PaymentDashboardResult> {
    const scale = DATE_RANGE_SCALE[dateRange];

    let totalCollected = 0;
    let successfulPaymentsCount = 0;
    let pendingPaymentsAmount = 0;
    let failedPaymentsAmount = 0;
    let totalRefunds = 0;

    const methodMap = new Map<
      PaymentMethodType,
      { amount: number; count: number }
    >();
    const customerMap = new Map<
      string,
      {
        customerId: string;
        customerName: string;
        totalPaid: number;
        transactionsCount: number;
      }
    >();

    for (const tx of this.transactions) {
      if (tx.paymentStatus === "successful") {
        totalCollected += tx.grossAmount;
        successfulPaymentsCount += 1;
        totalRefunds += tx.refundAmount;

        const m = methodMap.get(tx.paymentMethod) ?? { amount: 0, count: 0 };
        m.amount = roundCurrency(m.amount + tx.netAmount);
        m.count += 1;
        methodMap.set(tx.paymentMethod, m);

        const c = customerMap.get(tx.customerId) ?? {
          customerId: tx.customerId,
          customerName: tx.customerName,
          totalPaid: 0,
          transactionsCount: 0,
        };
        c.totalPaid = roundCurrency(c.totalPaid + tx.netAmount);
        c.transactionsCount += 1;
        customerMap.set(tx.customerId, c);
      } else if (
        tx.paymentStatus === "pending" ||
        tx.paymentStatus === "initiated"
      ) {
        pendingPaymentsAmount += tx.grossAmount;
      } else if (tx.paymentStatus === "failed") {
        failedPaymentsAmount += tx.grossAmount;
      }
    }

    const scaledCollected = roundCurrency(totalCollected * scale);
    const scaledRefunds = roundCurrency(totalRefunds * scale);

    return {
      dateRange,
      metrics: {
        totalCollected: scaledCollected,
        successfulPaymentsCount,
        pendingPaymentsAmount: roundCurrency(pendingPaymentsAmount * scale),
        failedPaymentsAmount: roundCurrency(failedPaymentsAmount * scale),
        totalRefunds: scaledRefunds,
        netCollections: roundCurrency(scaledCollected - scaledRefunds),
      },
      monthlyCollectionTrend: MOCK_MONTHLY_COLLECTIONS.map((m) => ({
        ...m,
        collected: roundCurrency(m.collected * (0.85 + scale * 0.15)),
        refunded: roundCurrency(m.refunded * (0.85 + scale * 0.15)),
      })),
      methodDistribution: Array.from(methodMap.entries()).map(
        ([method, v]) => ({
          method: PAYMENT_METHOD_LABELS[method],
          amount: v.amount,
          count: v.count,
        })
      ),
      recentTransactions: structuredClone(this.transactions.slice(0, 6)),
      topCustomersByPayments: Array.from(customerMap.values())
        .sort((a, b) => b.totalPaid - a.totalPaid)
        .slice(0, 5),
    };
  }

  async listTransactions(
    params: PaymentTransactionsParams = {}
  ): Promise<PaginatedResult<PaymentTransaction>> {
    const {
      search = "",
      paymentMethod = "all",
      paymentStatus = "all",
      reconciliationStatus = "all",
      sortBy = "transactionDate",
      sortDirection = "desc",
      page = 1,
      pageSize = 10,
    } = params;

    const query = search.trim().toLowerCase();

    const filtered = this.transactions.filter((tx) => {
      if (paymentMethod !== "all" && tx.paymentMethod !== paymentMethod) {
        return false;
      }
      if (paymentStatus !== "all" && tx.paymentStatus !== paymentStatus) {
        return false;
      }
      if (
        reconciliationStatus !== "all" &&
        tx.reconciliationStatus !== reconciliationStatus
      ) {
        return false;
      }
      if (query) {
        const matches =
          tx.id.toLowerCase().includes(query) ||
          tx.invoiceId.toLowerCase().includes(query) ||
          tx.customerName.toLowerCase().includes(query) ||
          tx.paymentReference.toLowerCase().includes(query);
        if (!matches) return false;
      }
      return true;
    });

    const sorted = [...filtered].sort((a, b) => {
      let cmp = 0;
      if (sortBy === "grossAmount" || sortBy === "netAmount") {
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

  async getTransactionById(id: string) {
    const transaction = this.transactions.find((t) => t.id === id);
    if (!transaction) {
      throw new Error(`Payment transaction "${id}" was not found.`);
    }

    const allocations = this.allocations.filter((a) => a.paymentId === id);
    const refunds = this.refunds.filter((r) => r.originalPaymentId === id);
    const history = this.history.filter(
      (h) =>
        h.relatedRecordId === id ||
        refunds.some((r) => r.id === h.relatedRecordId)
    );

    return {
      transaction: structuredClone(transaction),
      allocations: structuredClone(allocations),
      refunds: structuredClone(refunds),
      history: structuredClone(history),
    };
  }

  async recordManualPayment(
    values: RecordManualPaymentValues,
    actorName: string,
    confirmed: boolean,
    idempotencyKey = `idem-manual-${values.transactionReference}`
  ): Promise<PaymentTransaction> {
    if (!confirmed) {
      throw new Error(
        "Explicit simulated confirmation is required before marking payment successful."
      );
    }

    if (this.executedIdempotencyKeys.has(idempotencyKey)) {
      throw new Error(
        `Duplicate payment prevented for idempotency key "${idempotencyKey}".`
      );
    }

    const dupRef = this.transactions.find(
      (t) =>
        t.paymentReference.toLowerCase() ===
          values.transactionReference.trim().toLowerCase() &&
        t.paymentStatus !== "failed"
    );
    if (dupRef) {
      throw new Error(
        `Duplicate payment reference "${values.transactionReference}" already exists.`
      );
    }

    // Validate against Invoice Service contract
    const { invoice } = await invoiceService.getInvoiceById(values.invoiceId);
    if (invoice.currency !== values.currency) {
      throw new Error(
        `Currency mismatch: invoice ${invoice.id} is in ${invoice.currency}, cannot record ${values.currency}.`
      );
    }
    if (toCents(values.amount) > toCents(invoice.outstandingAmount)) {
      throw new Error(
        `Overpayment prevented: amount exceeds invoice outstanding balance (${invoice.outstandingAmount.toFixed(2)} ${invoice.currency}).`
      );
    }

    // Reflect confirmed payment through invoice service abstraction
    await invoiceService.recordPayment(
      invoice.id,
      {
        amount: values.amount,
        paymentDate: values.paymentDate,
        paymentMethod: mapToInvoicePaymentMethod(values.paymentMethod),
        transactionReference: values.transactionReference,
        notes: values.notes,
      },
      actorName,
      true
    );

    this.executedIdempotencyKeys.add(idempotencyKey);
    const now = new Date().toISOString();
    const id = `PAY-TX-${8001 + this.transactions.length}`;

    const transaction: PaymentTransaction = {
      id,
      invoiceId: invoice.id,
      customerId: invoice.customerId,
      customerName: invoice.customerName,
      paymentMethod: values.paymentMethod,
      grossAmount: roundCurrency(values.amount),
      refundAmount: 0,
      netAmount: roundCurrency(values.amount),
      currency: values.currency,
      transactionDate: values.paymentDate,
      paymentReference: values.transactionReference.trim(),
      idempotencyKey,
      paymentStatus: "successful",
      allocationStatus: "fully_allocated",
      reconciliationStatus: "pending_review",
      allocatedAmount: roundCurrency(values.amount),
      unallocatedAmount: 0,
      retryCount: 0,
      notes: values.notes || undefined,
      attachmentReference: values.attachmentReference || undefined,
      createdBy: actorName,
    };

    this.transactions.unshift(transaction);
    this.allocations.unshift({
      id: `ALLOC-${4001 + this.allocations.length}`,
      paymentId: id,
      invoiceId: invoice.id,
      allocatedAmount: roundCurrency(values.amount),
      allocationDate: values.paymentDate,
      status: "fully_allocated",
      allocatedBy: actorName,
    });
    this.reconciliation.unshift({
      id: `PREC-${7001 + this.reconciliation.length}`,
      paymentId: id,
      paymentReference: transaction.paymentReference,
      customerName: transaction.customerName,
      expectedAmount: transaction.grossAmount,
      statementAmount: null,
      currency: transaction.currency,
      transactionDate: transaction.transactionDate,
      status: "pending_review",
      notes: "Awaiting simulated bank statement match.",
    });

    this.history.unshift({
      id: `ph-${Date.now()}`,
      event: "payment_confirmed",
      actor: actorName,
      timestamp: now,
      relatedRecordId: id,
      recordType: "payment",
      description: `Recorded & confirmed $${transaction.grossAmount.toFixed(2)} for ${invoice.id} (${transaction.paymentReference}).`,
    });

    return structuredClone(transaction);
  }

  async retryFailedPayment(
    paymentId: string,
    idempotencyKey: string,
    actorName: string
  ): Promise<PaymentTransaction> {
    const idx = this.transactions.findIndex((t) => t.id === paymentId);
    if (idx === -1) throw new Error(`Payment "${paymentId}" was not found.`);

    const existing = this.transactions[idx];
    if (existing.paymentStatus !== "failed") {
      throw new Error(
        `Only Failed payments can be retried (current status: ${existing.paymentStatus}).`
      );
    }
    if (existing.refundAmount > 0) {
      throw new Error("Refunded transactions cannot be retried.");
    }
    if (this.executedIdempotencyKeys.has(idempotencyKey)) {
      throw new Error(
        `Duplicate retry blocked for idempotency key "${idempotencyKey}".`
      );
    }

    const check = validatePaymentTransition(existing.paymentStatus, "pending");
    if (!check.valid) throw new Error(check.reason);

    this.executedIdempotencyKeys.add(idempotencyKey);
    const now = new Date().toISOString();

    const updated: PaymentTransaction = {
      ...existing,
      paymentStatus: "pending",
      retryCount: existing.retryCount + 1,
      failureReason: undefined,
      idempotencyKey,
    };
    this.transactions[idx] = updated;

    this.history.unshift({
      id: `ph-${Date.now()}`,
      event: "payment_retried",
      actor: actorName,
      timestamp: now,
      relatedRecordId: paymentId,
      recordType: "payment",
      description: `Guarded retry #${updated.retryCount} initiated (key: ${idempotencyKey}).`,
    });

    return structuredClone(updated);
  }

  async allocatePayment(input: {
    paymentId: string;
    invoiceId: string;
    amount: number;
    actorName: string;
  }): Promise<PaymentAllocation> {
    const idx = this.transactions.findIndex((t) => t.id === input.paymentId);
    if (idx === -1) {
      throw new Error(`Payment "${input.paymentId}" was not found.`);
    }

    const payment = this.transactions[idx];
    if (payment.paymentStatus !== "successful") {
      throw new Error("Only Successful payments can be allocated.");
    }

    const dupAlloc = this.allocations.find(
      (a) =>
        a.paymentId === input.paymentId &&
        a.invoiceId === input.invoiceId &&
        toCents(a.allocatedAmount) === toCents(input.amount)
    );
    if (dupAlloc) {
      throw new Error(
        `Duplicate allocation prevented for ${input.paymentId} → ${input.invoiceId}.`
      );
    }

    const nextAllocated = roundCurrency(payment.allocatedAmount + input.amount);
    const balances = calculateAllocationBalances({
      netSuccessfulAmount: payment.netAmount,
      allocatedAmount: nextAllocated,
    });

    const now = new Date().toISOString();
    const allocation: PaymentAllocation = {
      id: `ALLOC-${4001 + this.allocations.length}`,
      paymentId: payment.id,
      invoiceId: input.invoiceId,
      allocatedAmount: roundCurrency(input.amount),
      allocationDate: now.slice(0, 10),
      status: balances.allocationStatus,
      allocatedBy: input.actorName,
    };

    this.allocations.unshift(allocation);
    this.transactions[idx] = {
      ...payment,
      allocatedAmount: nextAllocated,
      unallocatedAmount: balances.unallocatedAmount,
      allocationStatus: balances.allocationStatus,
    };

    this.history.unshift({
      id: `ph-${Date.now()}`,
      event: "payment_allocated",
      actor: input.actorName,
      timestamp: now,
      relatedRecordId: payment.id,
      recordType: "payment",
      description: `Allocated $${allocation.allocatedAmount.toFixed(2)} to ${input.invoiceId}.`,
    });

    return structuredClone(allocation);
  }

  async listRefunds(): Promise<RefundRecord[]> {
    return structuredClone(this.refunds);
  }

  async getRefundById(id: string) {
    const refund = this.refunds.find((r) => r.id === id);
    if (!refund) throw new Error(`Refund "${id}" was not found.`);

    const history = this.history.filter(
      (h) =>
        h.relatedRecordId === id || h.relatedRecordId === refund.originalPaymentId
    );
    return {
      refund: structuredClone(refund),
      history: structuredClone(history),
    };
  }

  async requestRefund(
    paymentId: string,
    values: RequestRefundValues,
    actorName: string
  ): Promise<RefundRecord> {
    const payment = this.transactions.find((t) => t.id === paymentId);
    if (!payment) throw new Error(`Payment "${paymentId}" was not found.`);
    if (payment.paymentStatus !== "successful") {
      throw new Error(
        "Refund requests can only reference Successful payments."
      );
    }

    const pendingRefundCents = this.refunds
      .filter(
        (r) =>
          r.originalPaymentId === paymentId &&
          (r.status === "requested" ||
            r.status === "pending_approval" ||
            r.status === "approved" ||
            r.status === "processing")
      )
      .reduce((acc, r) => acc + toCents(r.refundAmount), 0);

    const remaining = calculateRemainingRefundable(
      payment.grossAmount,
      roundCurrency(payment.refundAmount + pendingRefundCents / 100)
    );

    if (toCents(values.refundAmount) > toCents(remaining)) {
      throw new Error(
        `Refund exceeds remaining refundable balance ($${remaining.toFixed(2)}).`
      );
    }

    const now = new Date().toISOString();
    const id = `REF-${3001 + this.refunds.length}`;
    const refund: RefundRecord = {
      id,
      originalPaymentId: payment.id,
      invoiceId: payment.invoiceId,
      customerId: payment.customerId,
      customerName: payment.customerName,
      refundAmount: roundCurrency(values.refundAmount),
      currency: payment.currency,
      refundReason: values.refundReason.trim(),
      requestedDate: now.slice(0, 10),
      requestedBy: actorName,
      refundReference: `SIM-RFD-${9001 + this.refunds.length}`,
      idempotencyKey: `idem-ref-${id}`,
      status: "pending_approval",
    };

    this.refunds.unshift(refund);
    this.history.unshift({
      id: `ph-${Date.now()}`,
      event: "refund_requested",
      actor: actorName,
      timestamp: now,
      relatedRecordId: id,
      recordType: "refund",
      description: `Requested $${refund.refundAmount.toFixed(2)} refund on ${payment.id}.`,
    });

    return structuredClone(refund);
  }

  async approveRefund(
    refundId: string,
    actorName: string,
    actorRole: PaymentReviewerRole
  ): Promise<RefundRecord> {
    if (actorRole !== "finance_manager") {
      throw new Error("Only a Finance Manager can approve refunds.");
    }

    const idx = this.refunds.findIndex((r) => r.id === refundId);
    if (idx === -1) throw new Error(`Refund "${refundId}" was not found.`);

    const existing = this.refunds[idx];
    const check = validateRefundTransition(existing.status, "approved");
    if (!check.valid) throw new Error(check.reason);

    if (existing.requestedBy === actorName) {
      throw new Error("Self-approval prevented on refund requests.");
    }

    const now = new Date().toISOString();
    const updated: RefundRecord = {
      ...existing,
      status: "approved",
      approvedBy: actorName,
    };
    this.refunds[idx] = updated;
    this.history.unshift({
      id: `ph-${Date.now()}`,
      event: "refund_approved",
      actor: actorName,
      timestamp: now,
      relatedRecordId: refundId,
      recordType: "refund",
      description: `Approved refund ${refundId} ($${updated.refundAmount.toFixed(2)}).`,
    });

    return structuredClone(updated);
  }

  async rejectRefund(
    refundId: string,
    actorName: string,
    actorRole: PaymentReviewerRole,
    reason: string
  ): Promise<RefundRecord> {
    if (actorRole !== "finance_manager") {
      throw new Error("Only a Finance Manager can reject refunds.");
    }
    if (!reason.trim()) {
      throw new Error("A rejection reason is required.");
    }

    const idx = this.refunds.findIndex((r) => r.id === refundId);
    if (idx === -1) throw new Error(`Refund "${refundId}" was not found.`);

    const existing = this.refunds[idx];
    const check = validateRefundTransition(existing.status, "rejected");
    if (!check.valid) throw new Error(check.reason);

    const now = new Date().toISOString();
    const updated: RefundRecord = {
      ...existing,
      status: "rejected",
      rejectionReason: reason.trim(),
      approvedBy: actorName,
    };
    this.refunds[idx] = updated;
    this.history.unshift({
      id: `ph-${Date.now()}`,
      event: "refund_rejected",
      actor: actorName,
      timestamp: now,
      relatedRecordId: refundId,
      recordType: "refund",
      description: `Rejected refund ${refundId}. Reason: ${reason.trim()}`,
    });

    return structuredClone(updated);
  }

  async processApprovedRefund(
    refundId: string,
    confirmed: boolean,
    actorName: string
  ): Promise<RefundRecord> {
    if (!confirmed) {
      throw new Error("Explicit simulated confirmation is required.");
    }

    const idx = this.refunds.findIndex((r) => r.id === refundId);
    if (idx === -1) throw new Error(`Refund "${refundId}" was not found.`);

    const existing = this.refunds[idx];
    const check = validateRefundTransition(existing.status, "processing");
    if (!check.valid) throw new Error(check.reason);

    if (this.executedIdempotencyKeys.has(existing.idempotencyKey)) {
      throw new Error("Duplicate refund execution prevented.");
    }
    this.executedIdempotencyKeys.add(existing.idempotencyKey);

    const now = new Date().toISOString();
    const updated: RefundRecord = { ...existing, status: "successful" };
    this.refunds[idx] = updated;

    // Update net refundable balance on original payment record
    const payIdx = this.transactions.findIndex(
      (t) => t.id === existing.originalPaymentId
    );
    if (payIdx !== -1) {
      const p = this.transactions[payIdx];
      const nextRefund = roundCurrency(p.refundAmount + existing.refundAmount);
      const nextNet = calculateNetPaymentAmount(p.grossAmount, nextRefund);
      this.transactions[payIdx] = {
        ...p,
        refundAmount: nextRefund,
        netAmount: nextNet,
      };
    }

    this.history.unshift({
      id: `ph-${Date.now()}`,
      event: "refund_processed",
      actor: actorName,
      timestamp: now,
      relatedRecordId: refundId,
      recordType: "refund",
      description: `Simulated refund ${refundId} ($${updated.refundAmount.toFixed(2)}) confirmed.`,
    });

    return structuredClone(updated);
  }

  async listReconciliation(
    status: PaymentReconciliationStatus | "all" = "all"
  ) {
    const records =
      status === "all"
        ? this.reconciliation
        : this.reconciliation.filter((r) => r.status === status);
    return {
      records: structuredClone(records),
      statements: structuredClone(this.statements),
    };
  }

  async getReconciliationById(id: string) {
    const record = this.reconciliation.find((r) => r.id === id);
    if (!record) throw new Error(`Reconciliation "${id}" not found.`);
    const history = this.history.filter(
      (h) => h.relatedRecordId === record.paymentId || h.relatedRecordId === id
    );
    return {
      record: structuredClone(record),
      statements: structuredClone(this.statements),
      history: structuredClone(history),
    };
  }

  async runAutoReconciliation(actorName: string): Promise<number> {
    let matchedCount = 0;
    const now = new Date().toISOString();

    for (let i = 0; i < this.reconciliation.length; i += 1) {
      const rec = this.reconciliation[i];
      if (rec.status === "matched") continue;

      const result = evaluateReconciliationMatch({
        paymentReference: rec.paymentReference,
        expectedAmount: rec.expectedAmount,
        statements: this.statements,
      });

      this.reconciliation[i] = {
        ...rec,
        status: result.status,
        statementAmount: result.matchedStatement?.amount ?? rec.statementAmount,
        statementEntryId: result.matchedStatement?.id,
        notes: result.reason,
      };

      if (result.status === "matched" && result.matchedStatement) {
        matchedCount += 1;
        const stmtIdx = this.statements.findIndex(
          (s) => s.id === result.matchedStatement?.id
        );
        if (stmtIdx !== -1) {
          this.statements[stmtIdx] = {
            ...this.statements[stmtIdx],
            matchedReconciliationId: rec.id,
          };
        }

        const payIdx = this.transactions.findIndex((t) => t.id === rec.paymentId);
        if (payIdx !== -1) {
          this.transactions[payIdx] = {
            ...this.transactions[payIdx],
            reconciliationStatus: "matched",
          };
        }

        this.history.unshift({
          id: `ph-${Date.now()}-${i}`,
          event: "payment_reconciled",
          actor: actorName,
          timestamp: now,
          relatedRecordId: rec.paymentId,
          recordType: "reconciliation",
          description: `Auto-matched ${rec.paymentReference} against ${result.matchedStatement.id}.`,
        });
      }
    }

    return matchedCount;
  }

  async manualMatchReconciliation(input: {
    reconciliationId: string;
    statementId: string;
    actorName: string;
  }): Promise<PaymentReconciliationRecord> {
    const recIdx = this.reconciliation.findIndex(
      (r) => r.id === input.reconciliationId
    );
    if (recIdx === -1) {
      throw new Error(`Reconciliation "${input.reconciliationId}" not found.`);
    }

    const stmtIdx = this.statements.findIndex((s) => s.id === input.statementId);
    if (stmtIdx === -1) {
      throw new Error(`Statement "${input.statementId}" not found.`);
    }

    const rec = this.reconciliation[recIdx];
    const stmt = this.statements[stmtIdx];

    if (stmt.matchedReconciliationId) {
      throw new Error(
        `Statement ${stmt.id} is already matched to ${stmt.matchedReconciliationId}.`
      );
    }

    if (toCents(stmt.amount) !== toCents(rec.expectedAmount)) {
      const mismatch: PaymentReconciliationRecord = {
        ...rec,
        statementAmount: stmt.amount,
        status: "amount_mismatch",
        notes: `Manual match blocked: amount mismatch (expected $${rec.expectedAmount.toFixed(2)}, statement $${stmt.amount.toFixed(2)}).`,
      };
      this.reconciliation[recIdx] = mismatch;
      throw new Error(mismatch.notes);
    }

    const now = new Date().toISOString();
    this.statements[stmtIdx] = {
      ...stmt,
      matchedReconciliationId: rec.id,
    };

    const updated: PaymentReconciliationRecord = {
      ...rec,
      statementAmount: stmt.amount,
      statementEntryId: stmt.id,
      status: "matched",
      notes: `Manually matched to ${stmt.id}.`,
    };
    this.reconciliation[recIdx] = updated;

    const payIdx = this.transactions.findIndex((t) => t.id === rec.paymentId);
    if (payIdx !== -1) {
      this.transactions[payIdx] = {
        ...this.transactions[payIdx],
        reconciliationStatus: "matched",
      };
    }

    this.history.unshift({
      id: `ph-${Date.now()}`,
      event: "payment_reconciled",
      actor: input.actorName,
      timestamp: now,
      relatedRecordId: rec.paymentId,
      recordType: "reconciliation",
      description: `Manually matched ${rec.paymentReference} to ${stmt.id}.`,
    });

    return structuredClone(updated);
  }

  async listPaymentMethods(): Promise<PaymentMethodConfig[]> {
    return structuredClone(this.methods);
  }

  async togglePaymentMethod(id: string): Promise<PaymentMethodConfig> {
    const idx = this.methods.findIndex((m) => m.id === id);
    if (idx === -1) throw new Error(`Payment method "${id}" not found.`);
    const updated = { ...this.methods[idx], enabled: !this.methods[idx].enabled };
    this.methods[idx] = updated;
    return structuredClone(updated);
  }

  async listHistory(
    event: PaymentHistoryEventType | "all" = "all"
  ): Promise<PaymentHistoryEntry[]> {
    const filtered =
      event === "all"
        ? this.history
        : this.history.filter((h) => h.event === event);
    return structuredClone(
      [...filtered].sort(
        (a, b) =>
          new Date(b.timestamp).getTime() - new Date(a.timestamp).getTime()
      )
    );
  }
}

export const paymentService: PaymentService = new MockPaymentService();
