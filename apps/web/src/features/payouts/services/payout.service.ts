import {
  MOCK_ELIGIBLE_CANDIDATES,
  MOCK_PAYOUT_BATCHES,
  MOCK_PAYOUT_HISTORY,
  MOCK_PAYOUT_MONTHLY_TREND,
  MOCK_PAYOUT_RECORDS,
  MOCK_RECONCILIATION_ITEMS,
  PAYOUT_STATUS_LABELS,
} from "../data/payouts.mock";
import type {
  EligibleCommissionCandidate,
  FinanceRole,
  PaginatedResult,
  PayoutBatch,
  PayoutBatchPartnerBreakdown,
  PayoutDashboardResult,
  PayoutDateRange,
  PayoutHistoryEntry,
  PayoutHistoryEventType,
  PayoutRecord,
  PayoutRecordsParams,
  PayoutStatus,
  ReconciliationItem,
  ReconciliationStatus,
} from "../types/payout.types";
import {
  calculatePayoutTotals,
  roundCurrency,
  toCents,
  fromCents,
  validateCommissionEligibility,
} from "../utils/payout.utils";

export interface CreateBatchInput {
  periodLabel: string;
  commissionIds: string[];
  deductionRatePercent: number;
  submitForApproval: boolean;
  submittedBy: string;
  notes?: string;
}

export interface PayoutService {
  getDashboard(dateRange: PayoutDateRange): Promise<PayoutDashboardResult>;
  listRecords(params?: PayoutRecordsParams): Promise<PaginatedResult<PayoutRecord>>;
  getRecordById(id: string): Promise<{
    record: PayoutRecord;
    history: PayoutHistoryEntry[];
  }>;
  retryFailedPayout(payoutId: string, idempotencyKey: string): Promise<PayoutRecord>;
  reversePayout(payoutId: string, reason: string): Promise<PayoutRecord>;
  listEligibleCandidates(): Promise<EligibleCommissionCandidate[]>;
  listBatches(): Promise<PayoutBatch[]>;
  getBatchById(id: string): Promise<{
    batch: PayoutBatch;
    records: PayoutRecord[];
    history: PayoutHistoryEntry[];
  }>;
  createBatch(input: CreateBatchInput): Promise<PayoutBatch>;
  approveBatch(
    batchId: string,
    actorName: string,
    actorRole: FinanceRole
  ): Promise<PayoutBatch>;
  rejectBatch(
    batchId: string,
    actorName: string,
    actorRole: FinanceRole,
    reason: string
  ): Promise<PayoutBatch>;
  processApprovedBatch(batchId: string, idempotencyKey: string): Promise<PayoutBatch>;
  listReconciliation(status?: ReconciliationStatus | "all"): Promise<ReconciliationItem[]>;
  reconcileItem(
    reconciliationId: string,
    actualAmount: number,
    actorName: string
  ): Promise<ReconciliationItem>;
  listHistory(event?: PayoutHistoryEventType | "all"): Promise<PayoutHistoryEntry[]>;
}

const DATE_RANGE_SCALE: Record<PayoutDateRange, number> = {
  "30d": 1,
  "90d": 2.3,
  ytd: 4.1,
  "12m": 5.0,
};

/**
 * In-memory mock repository for Phase 2D Enterprise Payout Management.
 * Simulates idempotency, allocation uniqueness, role separation, and reconciliation
 * without executing real bank transfers or backend persistence.
 */
export class MockPayoutService implements PayoutService {
  private records: PayoutRecord[];
  private batches: PayoutBatch[];
  private candidates: EligibleCommissionCandidate[];
  private reconciliation: ReconciliationItem[];
  private history: PayoutHistoryEntry[];
  private processedIdempotencyKeys: Set<string>;

  constructor(seed?: {
    records?: PayoutRecord[];
    batches?: PayoutBatch[];
    candidates?: EligibleCommissionCandidate[];
    reconciliation?: ReconciliationItem[];
    history?: PayoutHistoryEntry[];
  }) {
    this.records = structuredClone(seed?.records ?? MOCK_PAYOUT_RECORDS);
    this.batches = structuredClone(seed?.batches ?? MOCK_PAYOUT_BATCHES);
    this.candidates = structuredClone(
      seed?.candidates ?? MOCK_ELIGIBLE_CANDIDATES
    );
    this.reconciliation = structuredClone(
      seed?.reconciliation ?? MOCK_RECONCILIATION_ITEMS
    );
    this.history = structuredClone(seed?.history ?? MOCK_PAYOUT_HISTORY);
    this.processedIdempotencyKeys = new Set();
  }

  async getDashboard(dateRange: PayoutDateRange): Promise<PayoutDashboardResult> {
    const scale = DATE_RANGE_SCALE[dateRange];

    let totalPayoutAmount = 0;
    let totalPaidAmount = 0;
    let pendingApprovalAmount = 0;
    let processingAmount = 0;
    let failedPayoutAmount = 0;

    const statusMap = new Map<PayoutStatus, { count: number; amount: number }>();
    const partnerMap = new Map<
      string,
      { partnerId: string; partnerName: string; totalNetPayout: number; payoutCount: number }
    >();

    for (const rec of this.records) {
      if (rec.netPayout < 0) continue;

      totalPayoutAmount += rec.netPayout;
      if (rec.status === "paid") totalPaidAmount += rec.netPayout;
      if (rec.status === "pending_approval") pendingApprovalAmount += rec.netPayout;
      if (rec.status === "processing") processingAmount += rec.netPayout;
      if (rec.status === "failed") failedPayoutAmount += rec.netPayout;

      const sEntry = statusMap.get(rec.status) ?? { count: 0, amount: 0 };
      sEntry.count += 1;
      sEntry.amount = roundCurrency(sEntry.amount + rec.netPayout);
      statusMap.set(rec.status, sEntry);

      const pEntry = partnerMap.get(rec.partnerId) ?? {
        partnerId: rec.partnerId,
        partnerName: rec.partnerName,
        totalNetPayout: 0,
        payoutCount: 0,
      };
      pEntry.totalNetPayout = roundCurrency(pEntry.totalNetPayout + rec.netPayout);
      pEntry.payoutCount += 1;
      partnerMap.set(rec.partnerId, pEntry);
    }

    return {
      dateRange,
      metrics: {
        totalPayoutAmount: roundCurrency(totalPayoutAmount * scale),
        totalPaidAmount: roundCurrency(totalPaidAmount * scale),
        pendingApprovalAmount: roundCurrency(pendingApprovalAmount * scale),
        processingAmount: roundCurrency(processingAmount * scale),
        failedPayoutAmount: roundCurrency(failedPayoutAmount * scale),
      },
      monthlyTrend: MOCK_PAYOUT_MONTHLY_TREND.map((m) => ({
        ...m,
        paid: roundCurrency(m.paid * (0.85 + scale * 0.15)),
        pending: roundCurrency(m.pending * (0.85 + scale * 0.15)),
      })),
      statusDistribution: Array.from(statusMap.entries()).map(([status, v]) => ({
        status: PAYOUT_STATUS_LABELS[status],
        count: v.count,
        amount: v.amount,
      })),
      recentPayouts: structuredClone(this.records.slice(0, 6)),
      topPartnersByPayout: Array.from(partnerMap.values())
        .sort((a, b) => b.totalNetPayout - a.totalNetPayout)
        .slice(0, 5),
    };
  }

  async listRecords(
    params: PayoutRecordsParams = {}
  ): Promise<PaginatedResult<PayoutRecord>> {
    const {
      search = "",
      status = "all",
      paymentMethod = "all",
      sortBy = "payoutDate",
      sortDirection = "desc",
      page = 1,
      pageSize = 10,
    } = params;

    const query = search.trim().toLowerCase();

    const filtered = this.records.filter((rec) => {
      if (status !== "all" && rec.status !== status) return false;
      if (paymentMethod !== "all" && rec.paymentMethod !== paymentMethod) {
        return false;
      }
      if (query) {
        const matches =
          rec.id.toLowerCase().includes(query) ||
          rec.partnerName.toLowerCase().includes(query) ||
          rec.batchId.toLowerCase().includes(query) ||
          rec.paymentReference.toLowerCase().includes(query);
        if (!matches) return false;
      }
      return true;
    });

    const sorted = [...filtered].sort((a, b) => {
      let cmp = 0;
      if (sortBy === "grossCommission" || sortBy === "netPayout") {
        cmp = a[sortBy] - b[sortBy];
      } else if (sortBy === "payoutDate") {
        cmp =
          new Date(a.payoutDate).getTime() - new Date(b.payoutDate).getTime();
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

  async getRecordById(id: string) {
    const record = this.records.find((r) => r.id === id);
    if (!record) {
      throw new Error(`Payout record "${id}" was not found.`);
    }

    const history = this.history.filter(
      (h) => h.recordId === id || h.recordId === record.batchId
    );

    return {
      record: structuredClone(record),
      history: structuredClone(history),
    };
  }

  async retryFailedPayout(
    payoutId: string,
    idempotencyKey: string
  ): Promise<PayoutRecord> {
    const index = this.records.findIndex((r) => r.id === payoutId);
    if (index === -1) {
      throw new Error(`Payout "${payoutId}" was not found.`);
    }

    const existing = this.records[index];
    if (existing.status === "paid") {
      throw new Error(
        `Duplicate payment blocked: payout "${payoutId}" is already Paid.`
      );
    }
    if (existing.status !== "failed") {
      throw new Error(
        `Only Failed payouts can be retried (current status: ${existing.status}).`
      );
    }
    if (this.processedIdempotencyKeys.has(idempotencyKey)) {
      throw new Error(
        `Idempotent retry guard: key "${idempotencyKey}" has already been executed.`
      );
    }

    this.processedIdempotencyKeys.add(idempotencyKey);
    const now = new Date().toISOString();

    // Moves to "processing" — must still pass reconciliation before becoming "paid".
    const updated: PayoutRecord = {
      ...existing,
      status: "processing",
      reconciliationStatus: "pending",
      failureReason: undefined,
      retryCount: existing.retryCount + 1,
      idempotencyKey,
      payoutDate: now,
    };
    this.records[index] = updated;

    this.history.unshift({
      id: `phist-${Date.now()}`,
      event: "payment_retried",
      actor: "Mock Disbursement Engine",
      timestamp: now,
      recordId: payoutId,
      recordType: "payout",
      description: `Guarded retry #${updated.retryCount} initiated (key: ${idempotencyKey}). Awaiting reconciliation before Paid confirmation.`,
    });

    return structuredClone(updated);
  }

  async reversePayout(payoutId: string, reason: string): Promise<PayoutRecord> {
    const index = this.records.findIndex((r) => r.id === payoutId);
    if (index === -1) {
      throw new Error(`Payout "${payoutId}" was not found.`);
    }
    if (!reason.trim()) {
      throw new Error("A reason is required to reverse a payout.");
    }

    const existing = this.records[index];
    if (existing.status === "reversed") {
      throw new Error(`Payout "${payoutId}" is already reversed.`);
    }

    const now = new Date().toISOString();
    this.records[index] = { ...existing, status: "reversed" };

    const reversalId = `PAY-${7001 + this.records.length}`;
    const reversalRecord: PayoutRecord = {
      ...existing,
      id: reversalId,
      grossCommission: roundCurrency(-Math.abs(existing.grossCommission)),
      deductions: roundCurrency(-Math.abs(existing.deductions)),
      netPayout: roundCurrency(-Math.abs(existing.netPayout)),
      payoutDate: now,
      status: "reversed",
      reversalOfPayoutId: existing.id,
      idempotencyKey: `idem-rev-${existing.id}-${Date.now()}`,
    };
    this.records.unshift(reversalRecord);

    this.history.unshift({
      id: `phist-${Date.now()}`,
      event: "payout_reversed",
      actor: "Elena Vance (Finance Manager)",
      timestamp: now,
      recordId: reversalId,
      recordType: "payout",
      description: `Non-destructive reversal ${reversalId} created for ${existing.id}. Reason: ${reason.trim()}`,
    });

    return structuredClone(reversalRecord);
  }

  async listEligibleCandidates(): Promise<EligibleCommissionCandidate[]> {
    return structuredClone(this.candidates);
  }

  async listBatches(): Promise<PayoutBatch[]> {
    return structuredClone(this.batches);
  }

  async getBatchById(id: string) {
    const batch = this.batches.find((b) => b.id === id);
    if (!batch) {
      throw new Error(`Payout batch "${id}" was not found.`);
    }

    const records = this.records.filter((r) => r.batchId === id);
    const history = this.history.filter((h) => h.recordId === id);

    return {
      batch: structuredClone(batch),
      records: structuredClone(records),
      history: structuredClone(history),
    };
  }

  async createBatch(input: CreateBatchInput): Promise<PayoutBatch> {
    if (input.commissionIds.length === 0) {
      throw new Error("Select at least one commission to create a batch.");
    }

    const seen = new Set<string>();
    const selectedCandidates: EligibleCommissionCandidate[] = [];

    for (const cid of input.commissionIds) {
      const candidate = this.candidates.find((c) => c.commissionId === cid);
      if (!candidate) {
        throw new Error(`Commission "${cid}" was not found.`);
      }

      const check = validateCommissionEligibility(candidate, seen);
      if (!check.eligible) {
        throw new Error(
          `Commission "${cid}" is not eligible: ${check.reasons.join(" ")}`
        );
      }

      seen.add(cid);
      selectedCandidates.push(candidate);
    }

    const rateBps = Math.round(input.deductionRatePercent * 100);
    const totals = calculatePayoutTotals(
      selectedCandidates.map((c) => c.grossAmount),
      rateBps
    );

    // Group breakdown by partner using integer cents
    const byPartner = new Map<string, PayoutBatchPartnerBreakdown>();
    for (const c of selectedCandidates) {
      const grossCents = toCents(c.grossAmount);
      const dedCents = Math.round((grossCents * rateBps) / 10000);
      const netCents = Math.max(0, grossCents - dedCents);

      const existing = byPartner.get(c.partnerId);
      if (existing) {
        existing.commissionCount += 1;
        existing.commissionIds.push(c.commissionId);
        existing.grossAmount = fromCents(
          toCents(existing.grossAmount) + grossCents
        );
        existing.deductions = fromCents(toCents(existing.deductions) + dedCents);
        existing.netAmount = fromCents(toCents(existing.netAmount) + netCents);
      } else {
        byPartner.set(c.partnerId, {
          partnerId: c.partnerId,
          partnerName: c.partnerName,
          maskedBankAccount: c.maskedBankAccount,
          commissionCount: 1,
          commissionIds: [c.commissionId],
          grossAmount: fromCents(grossCents),
          deductions: fromCents(dedCents),
          netAmount: fromCents(netCents),
        });
      }
    }

    const now = new Date().toISOString();
    const batchId = `BATCH-2026-${101 + this.batches.length}`;
    const status: PayoutStatus = input.submitForApproval
      ? "pending_approval"
      : "draft";

    const newBatch: PayoutBatch = {
      id: batchId,
      periodLabel: input.periodLabel,
      status,
      commissionIds: [...input.commissionIds],
      partnerCount: byPartner.size,
      commissionCount: selectedCandidates.length,
      grossAmount: totals.grossPayout,
      deductions: totals.deductions,
      netAmount: totals.netPayout,
      submittedBy: input.submittedBy,
      submittedAt: now,
      idempotencyKey: `idem-${batchId}-${Date.now()}`,
      partnerBreakdown: Array.from(byPartner.values()),
      notes: input.notes || undefined,
    };

    // Lock allocated commissions so they cannot be allocated twice
    this.candidates = this.candidates.map((c) =>
      seen.has(c.commissionId)
        ? { ...c, allocatedBatchId: batchId, commissionPayoutStatus: "queued" }
        : c
    );

    this.batches.unshift(newBatch);
    this.history.unshift({
      id: `phist-${Date.now()}`,
      event: input.submitForApproval ? "batch_submitted" : "batch_created",
      actor: input.submittedBy,
      timestamp: now,
      recordId: batchId,
      recordType: "batch",
      description: `${input.submitForApproval ? "Submitted" : "Saved draft"} ${batchId} (${selectedCandidates.length} commissions, ${byPartner.size} partners, $${totals.netPayout.toFixed(2)} net).`,
    });

    return structuredClone(newBatch);
  }

  async approveBatch(
    batchId: string,
    actorName: string,
    actorRole: FinanceRole
  ): Promise<PayoutBatch> {
    if (actorRole !== "finance_manager") {
      throw new Error(
        "Permission denied: only a Finance Manager can approve payout batches."
      );
    }

    const index = this.batches.findIndex((b) => b.id === batchId);
    if (index === -1) {
      throw new Error(`Batch "${batchId}" was not found.`);
    }

    const existing = this.batches[index];
    if (existing.status !== "pending_approval") {
      throw new Error(
        `Batch "${batchId}" cannot be approved from status "${existing.status}".`
      );
    }
    if (existing.submittedBy === actorName) {
      throw new Error(
        "Self-approval prevented: a submitter cannot approve their own payout batch."
      );
    }

    const now = new Date().toISOString();
    const updated: PayoutBatch = {
      ...existing,
      status: "approved",
      reviewedBy: actorName,
      reviewedAt: now,
    };
    this.batches[index] = updated;

    this.history.unshift({
      id: `phist-${Date.now()}`,
      event: "batch_approved",
      actor: actorName,
      timestamp: now,
      recordId: batchId,
      recordType: "batch",
      description: `Approved ${batchId} ($${updated.netAmount.toFixed(2)} net).`,
    });

    return structuredClone(updated);
  }

  async rejectBatch(
    batchId: string,
    actorName: string,
    actorRole: FinanceRole,
    reason: string
  ): Promise<PayoutBatch> {
    if (actorRole !== "finance_manager") {
      throw new Error(
        "Permission denied: only a Finance Manager can reject payout batches."
      );
    }
    if (!reason.trim()) {
      throw new Error("A rejection reason is required.");
    }

    const index = this.batches.findIndex((b) => b.id === batchId);
    if (index === -1) {
      throw new Error(`Batch "${batchId}" was not found.`);
    }

    const existing = this.batches[index];
    if (existing.status !== "pending_approval") {
      throw new Error(
        `Batch "${batchId}" cannot be rejected from status "${existing.status}".`
      );
    }

    const now = new Date().toISOString();
    const updated: PayoutBatch = {
      ...existing,
      status: "rejected",
      reviewedBy: actorName,
      reviewedAt: now,
      reviewReason: reason.trim(),
    };
    this.batches[index] = updated;

    // Release allocated commissions on rejection
    const allocatedSet = new Set(existing.commissionIds);
    this.candidates = this.candidates.map((c) =>
      allocatedSet.has(c.commissionId)
        ? { ...c, allocatedBatchId: undefined, commissionPayoutStatus: "unpaid" }
        : c
    );

    this.history.unshift({
      id: `phist-${Date.now()}`,
      event: "batch_rejected",
      actor: actorName,
      timestamp: now,
      recordId: batchId,
      recordType: "batch",
      description: `Rejected ${batchId}. Reason: ${reason.trim()}`,
    });

    return structuredClone(updated);
  }

  async processApprovedBatch(
    batchId: string,
    idempotencyKey: string
  ): Promise<PayoutBatch> {
    const index = this.batches.findIndex((b) => b.id === batchId);
    if (index === -1) {
      throw new Error(`Batch "${batchId}" was not found.`);
    }

    const existing = this.batches[index];
    if (existing.status !== "approved") {
      throw new Error(
        `Only Approved batches can enter processing (current status: ${existing.status}).`
      );
    }
    if (this.processedIdempotencyKeys.has(idempotencyKey)) {
      throw new Error(
        `Duplicate processing blocked for idempotency key "${idempotencyKey}".`
      );
    }

    this.processedIdempotencyKeys.add(idempotencyKey);
    const now = new Date().toISOString();

    // Enter "processing" — payout records become "processing" & "pending" reconciliation
    // until explicitly reconciled/confirmed.
    const updated: PayoutBatch = {
      ...existing,
      status: "processing",
      idempotencyKey,
    };
    this.batches[index] = updated;

    for (const part of existing.partnerBreakdown) {
      const payoutId = `PAY-${7001 + this.records.length}`;
      const reference = `REF-SIM-${9001 + this.records.length}`;
      this.records.unshift({
        id: payoutId,
        partnerId: part.partnerId,
        partnerName: part.partnerName,
        maskedBankAccount: part.maskedBankAccount,
        batchId: existing.id,
        commissionIds: [...part.commissionIds],
        grossCommission: part.grossAmount,
        deductions: part.deductions,
        netPayout: part.netAmount,
        paymentMethod: "mock_transfer",
        paymentReference: reference,
        idempotencyKey: `${idempotencyKey}-${part.partnerId}`,
        payoutDate: now,
        status: "processing",
        reconciliationStatus: "pending",
        retryCount: 0,
      });

      this.reconciliation.unshift({
        id: `REC-${8001 + this.reconciliation.length}`,
        paymentReference: reference,
        payoutId,
        partnerId: part.partnerId,
        partnerName: part.partnerName,
        expectedAmount: part.netAmount,
        actualAmount: null,
        transactionDate: now.slice(0, 10),
        status: "pending",
        notes: `Awaiting simulated reconciliation for ${existing.id}.`,
      });
    }

    this.history.unshift({
      id: `phist-${Date.now()}`,
      event: "processing_initiated",
      actor: "Mock Disbursement Engine",
      timestamp: now,
      recordId: batchId,
      recordType: "batch",
      description: `Simulated processing initiated for ${batchId} (idempotency key: ${idempotencyKey}). Records await reconciliation before Paid status.`,
    });

    return structuredClone(updated);
  }

  async listReconciliation(
    status: ReconciliationStatus | "all" = "all"
  ): Promise<ReconciliationItem[]> {
    const filtered =
      status === "all"
        ? this.reconciliation
        : this.reconciliation.filter((r) => r.status === status);
    return structuredClone(filtered);
  }

  async reconcileItem(
    reconciliationId: string,
    actualAmount: number,
    actorName: string
  ): Promise<ReconciliationItem> {
    const index = this.reconciliation.findIndex((r) => r.id === reconciliationId);
    if (index === -1) {
      throw new Error(`Reconciliation item "${reconciliationId}" was not found.`);
    }

    const existing = this.reconciliation[index];
    const expectedCents = toCents(existing.expectedAmount);
    const actualCents = toCents(actualAmount);
    const isMatched = expectedCents === actualCents;
    const now = new Date().toISOString();

    const updated: ReconciliationItem = {
      ...existing,
      actualAmount: roundCurrency(actualAmount),
      status: isMatched ? "matched" : "amount_mismatch",
      notes: isMatched
        ? "Manually matched in mock reconciliation."
        : `Variance detected: expected $${existing.expectedAmount.toFixed(2)}, actual $${actualAmount.toFixed(2)}.`,
    };
    this.reconciliation[index] = updated;

    // Only successfully matched records qualify for final Paid status
    const payoutIndex = this.records.findIndex((p) => p.id === existing.payoutId);
    if (payoutIndex !== -1) {
      this.records[payoutIndex] = {
        ...this.records[payoutIndex],
        reconciliationStatus: updated.status,
        status: isMatched ? "paid" : this.records[payoutIndex].status,
      };
    }

    this.history.unshift({
      id: `phist-${Date.now()}`,
      event: "payout_reconciled",
      actor: actorName,
      timestamp: now,
      recordId: existing.payoutId,
      recordType: "reconciliation",
      description: isMatched
        ? `Matched ${existing.paymentReference} ($${actualAmount.toFixed(2)}) and marked ${existing.payoutId} as Paid.`
        : `Flagged amount mismatch on ${existing.paymentReference} (expected $${existing.expectedAmount.toFixed(2)}, actual $${actualAmount.toFixed(2)}).`,
    });

    return structuredClone(updated);
  }

  async listHistory(
    event: PayoutHistoryEventType | "all" = "all"
  ): Promise<PayoutHistoryEntry[]> {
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

export const payoutService: PayoutService = new MockPayoutService();
