import {
  MOCK_COMMISSION_CALCULATIONS,
  MOCK_COMMISSION_HISTORY,
  MOCK_COMMISSION_RULES,
  MOCK_MONTHLY_COMMISSION_TREND,
  MOCK_RULE_VERSION_SNAPSHOTS,
  PARTNER_TIER_LABELS,
} from "../data/commissions.mock";
import type { CommissionRuleFormValues } from "../schemas/commission.schema";
import type {
  CalculationStatus,
  CommissionCalculation,
  CommissionCalculationsParams,
  CommissionDashboardResult,
  CommissionDateRange,
  CommissionHistoryAction,
  CommissionHistoryEntry,
  CommissionPartnerTier,
  CommissionRule,
  CommissionRuleVersionSnapshot,
  CommissionRulesParams,
  PaginatedResult,
  TopEarningPartnerItem,
} from "../types/commission.types";
import {
  calculateCommissionAmount,
  roundCurrency,
} from "../utils/commission.utils";

export interface CommissionService {
  getDashboard(dateRange: CommissionDateRange): Promise<CommissionDashboardResult>;
  listRules(params?: CommissionRulesParams): Promise<PaginatedResult<CommissionRule>>;
  getRuleById(id: string): Promise<{
    rule: CommissionRule;
    versions: CommissionRuleVersionSnapshot[];
    calculations: CommissionCalculation[];
  }>;
  createRule(values: CommissionRuleFormValues): Promise<CommissionRule>;
  updateRule(id: string, values: CommissionRuleFormValues): Promise<CommissionRule>;
  deactivateRule(id: string): Promise<CommissionRule>;
  listCalculations(
    params?: CommissionCalculationsParams
  ): Promise<PaginatedResult<CommissionCalculation>>;
  getCalculationById(id: string): Promise<{
    calculation: CommissionCalculation;
    history: CommissionHistoryEntry[];
  }>;
  calculateForTransaction(input: {
    transactionId: string;
    partnerId: string;
    partnerName: string;
    partnerType: CommissionPartnerTier;
    ruleId: string;
    transactionAmount: number;
    isEligible: boolean;
  }): Promise<CommissionCalculation>;
  updateCalculationStatus(
    id: string,
    nextStatus: Extract<CalculationStatus, "approved" | "rejected" | "reversed">,
    reason?: string
  ): Promise<CommissionCalculation>;
  listHistory(action?: CommissionHistoryAction | "all"): Promise<CommissionHistoryEntry[]>;
}

const DATE_RANGE_SCALE: Record<CommissionDateRange, number> = {
  "30d": 1,
  "90d": 2.4,
  ytd: 4.1,
  "12m": 5.2,
};

/**
 * In-memory mock repository for Phase 2C Commission Management.
 * Enforces version preservation, duplicate-calculation prevention, and
 * non-destructive reversals in session state (not persisted to a backend).
 */
export class MockCommissionService implements CommissionService {
  private rules: CommissionRule[];
  private snapshots: CommissionRuleVersionSnapshot[];
  private calculations: CommissionCalculation[];
  private history: CommissionHistoryEntry[];

  constructor(seed?: {
    rules?: CommissionRule[];
    snapshots?: CommissionRuleVersionSnapshot[];
    calculations?: CommissionCalculation[];
    history?: CommissionHistoryEntry[];
  }) {
    this.rules = structuredClone(seed?.rules ?? MOCK_COMMISSION_RULES);
    this.snapshots = structuredClone(
      seed?.snapshots ?? MOCK_RULE_VERSION_SNAPSHOTS
    );
    this.calculations = structuredClone(
      seed?.calculations ?? MOCK_COMMISSION_CALCULATIONS
    );
    this.history = structuredClone(seed?.history ?? MOCK_COMMISSION_HISTORY);
  }

  async getDashboard(
    dateRange: CommissionDateRange
  ): Promise<CommissionDashboardResult> {
    const scale = DATE_RANGE_SCALE[dateRange];

    let totalCommission = 0;
    let pendingCommission = 0;
    let approvedCommission = 0;
    let paidCommission = 0;

    const byTier = new Map<CommissionPartnerTier, number>();
    const byPartner = new Map<string, TopEarningPartnerItem>();

    for (const calc of this.calculations) {
      if (calc.status === "rejected" || calc.status === "reversed") continue;
      if (calc.calculatedCommission < 0) continue;

      totalCommission += calc.calculatedCommission;
      if (calc.status === "pending_review" || calc.status === "calculated") {
        pendingCommission += calc.calculatedCommission;
      }
      if (calc.status === "approved") {
        approvedCommission += calc.calculatedCommission;
        if (calc.payoutStatus === "paid") {
          paidCommission += calc.calculatedCommission;
        }
      }

      byTier.set(
        calc.partnerType,
        (byTier.get(calc.partnerType) ?? 0) + calc.calculatedCommission
      );

      const existingPartner = byPartner.get(calc.partnerId);
      if (existingPartner) {
        existingPartner.totalCommission = roundCurrency(
          existingPartner.totalCommission + calc.calculatedCommission
        );
        existingPartner.calculationsCount += 1;
      } else {
        byPartner.set(calc.partnerId, {
          partnerId: calc.partnerId,
          partnerName: calc.partnerName,
          partnerType: calc.partnerType,
          totalCommission: roundCurrency(calc.calculatedCommission),
          calculationsCount: 1,
        });
      }
    }

    const scaledTotal = roundCurrency(totalCommission * scale);
    const breakdownByPartnerType = Array.from(byTier.entries()).map(
      ([tier, amount]) => ({
        partnerType: PARTNER_TIER_LABELS[tier],
        commission: roundCurrency(amount * scale),
        sharePercent:
          totalCommission > 0
            ? Math.round((amount / totalCommission) * 1000) / 10
            : 0,
      })
    );

    const topEarningPartners = Array.from(byPartner.values())
      .sort((a, b) => b.totalCommission - a.totalCommission)
      .slice(0, 5);

    return {
      dateRange,
      metrics: {
        totalCommission: scaledTotal,
        pendingCommission: roundCurrency(pendingCommission * scale),
        approvedCommission: roundCurrency(approvedCommission * scale),
        paidCommission: roundCurrency(paidCommission * scale),
        growthPercent: 14.2,
      },
      monthlyTrend: MOCK_MONTHLY_COMMISSION_TREND.map((p) => ({
        ...p,
        commission: roundCurrency(p.commission * (0.85 + scale * 0.15)),
        approved: roundCurrency(p.approved * (0.85 + scale * 0.15)),
      })),
      breakdownByPartnerType,
      recentCalculations: structuredClone(this.calculations.slice(0, 6)),
      topEarningPartners,
    };
  }

  async listRules(
    params: CommissionRulesParams = {}
  ): Promise<PaginatedResult<CommissionRule>> {
    const {
      search = "",
      commissionType = "all",
      status = "all",
      sortBy = "effectiveFrom",
      sortDirection = "desc",
      page = 1,
      pageSize = 10,
    } = params;

    const query = search.trim().toLowerCase();

    const filtered = this.rules.filter((rule) => {
      if (commissionType !== "all" && rule.commissionType !== commissionType) {
        return false;
      }
      if (status !== "all" && rule.status !== status) {
        return false;
      }
      if (query) {
        const matches =
          rule.name.toLowerCase().includes(query) ||
          rule.partnerName.toLowerCase().includes(query) ||
          rule.id.toLowerCase().includes(query);
        if (!matches) return false;
      }
      return true;
    });

    const sorted = [...filtered].sort((a, b) => {
      let cmp = 0;
      if (sortBy === "commissionValue") {
        cmp = a.commissionValue - b.commissionValue;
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

  async getRuleById(id: string) {
    const rule = this.rules.find((r) => r.id === id);
    if (!rule) {
      throw new Error(`Commission rule "${id}" was not found.`);
    }

    const versions = this.snapshots
      .filter((s) => s.ruleId === id)
      .sort((a, b) => b.version - a.version);

    const effectiveVersions: CommissionRuleVersionSnapshot[] =
      versions.length > 0
        ? versions
        : [
            {
              id: `snap-seed-${rule.id}`,
              ruleId: rule.id,
              version: rule.version,
              commissionType: rule.commissionType,
              commissionValue: rule.commissionValue,
              minTransactionAmount: rule.minTransactionAmount,
              maxTransactionAmount: rule.maxTransactionAmount,
              effectiveFrom: rule.effectiveFrom,
              effectiveUntil: rule.effectiveUntil,
              status: rule.status,
              savedAt: rule.createdAt,
              savedBy: rule.createdBy,
              changeNote: "Initial rule version.",
            },
          ];

    const calculations = this.calculations.filter((c) => c.ruleId === id);

    return {
      rule: structuredClone(rule),
      versions: structuredClone(effectiveVersions),
      calculations: structuredClone(calculations),
    };
  }

  async createRule(values: CommissionRuleFormValues): Promise<CommissionRule> {
    const now = new Date().toISOString();
    const id = `RULE-${3001 + this.rules.length}`;

    const newRule: CommissionRule = {
      id,
      version: 1,
      name: values.name,
      description: values.description,
      partnerId: values.partnerId || undefined,
      partnerName: values.partnerName,
      partnerType: values.partnerType,
      commissionType: values.commissionType,
      commissionValue: roundCurrency(values.commissionValue),
      minTransactionAmount: values.minTransactionAmount,
      maxTransactionAmount: values.maxTransactionAmount,
      effectiveFrom: values.effectiveFrom,
      effectiveUntil: values.effectiveUntil || undefined,
      status: values.status,
      hasHistoricalUsage: false,
      createdBy: "Mock Ops Admin",
      createdAt: now,
      updatedAt: now,
    };

    this.rules.unshift(newRule);
    this.snapshots.unshift({
      id: `snap-${Date.now()}`,
      ruleId: id,
      version: 1,
      commissionType: newRule.commissionType,
      commissionValue: newRule.commissionValue,
      minTransactionAmount: newRule.minTransactionAmount,
      maxTransactionAmount: newRule.maxTransactionAmount,
      effectiveFrom: newRule.effectiveFrom,
      effectiveUntil: newRule.effectiveUntil,
      status: newRule.status,
      savedAt: now,
      savedBy: "Mock Ops Admin",
      changeNote: values.changeNote?.trim() || "Rule created.",
    });

    this.history.unshift({
      id: `chist-${Date.now()}`,
      action: "rule_created",
      actor: "Mock Ops Admin",
      timestamp: now,
      affectedRecordId: id,
      affectedRecordType: "rule",
      description: `Created ${newRule.name} (${newRule.commissionType === "percentage" ? `${newRule.commissionValue}%` : `$${newRule.commissionValue}`}).`,
    });

    return structuredClone(newRule);
  }

  async updateRule(
    id: string,
    values: CommissionRuleFormValues
  ): Promise<CommissionRule> {
    const index = this.rules.findIndex((r) => r.id === id);
    if (index === -1) {
      throw new Error(`Commission rule "${id}" was not found.`);
    }

    const existing = this.rules[index];
    const now = new Date().toISOString();

    // Historical rule protection: never silently overwrite a rule with historical calculations.
    if (existing.hasHistoricalUsage) {
      const nextVersion = existing.version + 1;
      const supersededId = `RULE-${3001 + this.rules.length}`;

      // Preserve the historical rule as inactive/superseded
      this.rules[index] = {
        ...existing,
        status: "inactive",
        supersededByRuleId: supersededId,
        updatedAt: now,
      };

      const newVersionedRule: CommissionRule = {
        id: supersededId,
        version: nextVersion,
        name: values.name,
        description: values.description,
        partnerId: values.partnerId || undefined,
        partnerName: values.partnerName,
        partnerType: values.partnerType,
        commissionType: values.commissionType,
        commissionValue: roundCurrency(values.commissionValue),
        minTransactionAmount: values.minTransactionAmount,
        maxTransactionAmount: values.maxTransactionAmount,
        effectiveFrom: values.effectiveFrom,
        effectiveUntil: values.effectiveUntil || undefined,
        status: values.status,
        hasHistoricalUsage: false,
        createdBy: "Mock Ops Admin",
        createdAt: now,
        updatedAt: now,
      };

      this.rules.unshift(newVersionedRule);
      this.snapshots.unshift({
        id: `snap-${Date.now()}`,
        ruleId: supersededId,
        version: nextVersion,
        commissionType: newVersionedRule.commissionType,
        commissionValue: newVersionedRule.commissionValue,
        minTransactionAmount: newVersionedRule.minTransactionAmount,
        maxTransactionAmount: newVersionedRule.maxTransactionAmount,
        effectiveFrom: newVersionedRule.effectiveFrom,
        effectiveUntil: newVersionedRule.effectiveUntil,
        status: newVersionedRule.status,
        savedAt: now,
        savedBy: "Mock Ops Admin",
        changeNote:
          values.changeNote?.trim() ||
          `Superseded ${existing.id} v${existing.version} with v${nextVersion}.`,
      });

      this.history.unshift({
        id: `chist-${Date.now()}`,
        action: "rule_superseded",
        actor: "Mock Ops Admin",
        timestamp: now,
        affectedRecordId: existing.id,
        affectedRecordType: "rule",
        description: `Preserved ${existing.id} v${existing.version} and created ${supersededId} v${nextVersion} for future calculations.`,
      });

      return structuredClone(newVersionedRule);
    }

    const updated: CommissionRule = {
      ...existing,
      name: values.name,
      description: values.description,
      partnerId: values.partnerId || undefined,
      partnerName: values.partnerName,
      partnerType: values.partnerType,
      commissionType: values.commissionType,
      commissionValue: roundCurrency(values.commissionValue),
      minTransactionAmount: values.minTransactionAmount,
      maxTransactionAmount: values.maxTransactionAmount,
      effectiveFrom: values.effectiveFrom,
      effectiveUntil: values.effectiveUntil || undefined,
      status: values.status,
      updatedAt: now,
    };

    this.rules[index] = updated;
    this.history.unshift({
      id: `chist-${Date.now()}`,
      action: "rule_updated",
      actor: "Mock Ops Admin",
      timestamp: now,
      affectedRecordId: id,
      affectedRecordType: "rule",
      description: `Updated unapplied rule ${updated.name}.`,
    });

    return structuredClone(updated);
  }

  async deactivateRule(id: string): Promise<CommissionRule> {
    const index = this.rules.findIndex((r) => r.id === id);
    if (index === -1) {
      throw new Error(`Commission rule "${id}" was not found.`);
    }

    const now = new Date().toISOString();
    const updated: CommissionRule = {
      ...this.rules[index],
      status: "inactive",
      updatedAt: now,
    };
    this.rules[index] = updated;

    this.history.unshift({
      id: `chist-${Date.now()}`,
      action: "rule_deactivated",
      actor: "Mock Ops Admin",
      timestamp: now,
      affectedRecordId: id,
      affectedRecordType: "rule",
      description: `Deactivated rule ${updated.name} (${id}).`,
    });

    return structuredClone(updated);
  }

  async listCalculations(
    params: CommissionCalculationsParams = {}
  ): Promise<PaginatedResult<CommissionCalculation>> {
    const {
      search = "",
      partnerId = "all",
      status = "all",
      dateFrom,
      dateTo,
      sortBy = "calculationDate",
      sortDirection = "desc",
      page = 1,
      pageSize = 10,
    } = params;

    const query = search.trim().toLowerCase();

    const filtered = this.calculations.filter((calc) => {
      if (partnerId !== "all" && calc.partnerId !== partnerId) return false;
      if (status !== "all" && calc.status !== status) return false;
      if (dateFrom && calc.calculationDate.slice(0, 10) < dateFrom) {
        return false;
      }
      if (dateTo && calc.calculationDate.slice(0, 10) > dateTo) {
        return false;
      }
      if (query) {
        const matches =
          calc.id.toLowerCase().includes(query) ||
          calc.transactionId.toLowerCase().includes(query) ||
          calc.partnerName.toLowerCase().includes(query) ||
          calc.ruleName.toLowerCase().includes(query);
        if (!matches) return false;
      }
      return true;
    });

    const sorted = [...filtered].sort((a, b) => {
      let cmp = 0;
      if (sortBy === "transactionAmount" || sortBy === "calculatedCommission") {
        cmp = a[sortBy] - b[sortBy];
      } else if (sortBy === "calculationDate") {
        cmp =
          new Date(a.calculationDate).getTime() -
          new Date(b.calculationDate).getTime();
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

  async getCalculationById(id: string) {
    const calculation = this.calculations.find((c) => c.id === id);
    if (!calculation) {
      throw new Error(`Calculation "${id}" was not found.`);
    }

    const history = this.history.filter(
      (h) => h.affectedRecordId === id || h.affectedRecordId === calculation.reversalOfCalculationId
    );

    return {
      calculation: structuredClone(calculation),
      history: structuredClone(history),
    };
  }

  async calculateForTransaction(input: {
    transactionId: string;
    partnerId: string;
    partnerName: string;
    partnerType: CommissionPartnerTier;
    ruleId: string;
    transactionAmount: number;
    isEligible: boolean;
  }): Promise<CommissionCalculation> {
    if (!input.isEligible) {
      throw new Error(
        `Transaction "${input.transactionId}" is not eligible for commission calculation.`
      );
    }

    // Prevent duplicate active calculations for the same transaction
    const duplicate = this.calculations.find(
      (c) =>
        c.transactionId === input.transactionId &&
        c.status !== "reversed" &&
        c.status !== "rejected"
    );
    if (duplicate) {
      throw new Error(
        `Duplicate commission prevented: transaction "${input.transactionId}" already has calculation ${duplicate.id}.`
      );
    }

    const ruleIndex = this.rules.findIndex((r) => r.id === input.ruleId);
    if (ruleIndex === -1) {
      throw new Error(`Commission rule "${input.ruleId}" was not found.`);
    }

    const rule = this.rules[ruleIndex];
    const amount = calculateCommissionAmount({
      transactionAmount: input.transactionAmount,
      commissionType: rule.commissionType,
      commissionValue: rule.commissionValue,
      isEligible: input.isEligible,
    });

    const now = new Date().toISOString();
    const id = `CALC-${5001 + this.calculations.length}`;

    const calc: CommissionCalculation = {
      id,
      transactionId: input.transactionId,
      transactionEligible: true,
      partnerId: input.partnerId,
      partnerName: input.partnerName,
      partnerType: input.partnerType,
      ruleId: rule.id,
      ruleName: rule.name,
      ruleVersion: rule.version,
      transactionAmount: roundCurrency(input.transactionAmount),
      commissionType: rule.commissionType,
      commissionRateOrValue: rule.commissionValue,
      calculatedCommission: amount,
      calculationDate: now,
      status: "calculated",
      payoutStatus: "unpaid",
    };

    this.rules[ruleIndex] = { ...rule, hasHistoricalUsage: true };
    this.calculations.unshift(calc);
    this.history.unshift({
      id: `chist-${Date.now()}`,
      action: "commission_calculated",
      actor: "Mock Calculation Engine",
      timestamp: now,
      affectedRecordId: id,
      affectedRecordType: "calculation",
      description: `Calculated $${amount.toFixed(2)} for ${input.transactionId} using ${rule.id} v${rule.version}.`,
    });

    return structuredClone(calc);
  }

  async updateCalculationStatus(
    id: string,
    nextStatus: Extract<CalculationStatus, "approved" | "rejected" | "reversed">,
    reason?: string
  ): Promise<CommissionCalculation> {
    const index = this.calculations.findIndex((c) => c.id === id);
    if (index === -1) {
      throw new Error(`Calculation "${id}" was not found.`);
    }

    const existing = this.calculations[index];
    const now = new Date().toISOString();

    if (nextStatus === "reversed") {
      if (existing.status === "reversed") {
        throw new Error(`Calculation "${id}" is already reversed.`);
      }

      // Mark original as reversed and create a separate traceable reversal record
      this.calculations[index] = {
        ...existing,
        status: "reversed",
        notes: reason?.trim() || existing.notes,
      };

      const reversalId = `CALC-${5001 + this.calculations.length}`;
      const reversalRecord: CommissionCalculation = {
        ...existing,
        id: reversalId,
        calculatedCommission: roundCurrency(-Math.abs(existing.calculatedCommission)),
        calculationDate: now,
        status: "reversed",
        payoutStatus: "unpaid",
        reversalOfCalculationId: existing.id,
        notes:
          reason?.trim() || `Non-destructive reversal of ${existing.id}.`,
      };

      this.calculations.unshift(reversalRecord);
      this.history.unshift({
        id: `chist-${Date.now()}`,
        action: "commission_reversed",
        actor: "Mock Finance Reviewer",
        timestamp: now,
        affectedRecordId: reversalId,
        affectedRecordType: "calculation",
        description: `Created reversal record ${reversalId} for ${existing.id}. ${reason?.trim() ?? ""}`,
      });

      return structuredClone(reversalRecord);
    }

    const updated: CommissionCalculation = {
      ...existing,
      status: nextStatus,
      notes: reason?.trim() || existing.notes,
    };
    this.calculations[index] = updated;

    this.history.unshift({
      id: `chist-${Date.now()}`,
      action:
        nextStatus === "approved"
          ? "commission_approved"
          : "commission_rejected",
      actor: "Mock Finance Reviewer",
      timestamp: now,
      affectedRecordId: id,
      affectedRecordType: "calculation",
      description: `${nextStatus === "approved" ? "Approved" : "Rejected"} ${id}. ${reason?.trim() ?? ""}`,
    });

    return structuredClone(updated);
  }

  async listHistory(
    action: CommissionHistoryAction | "all" = "all"
  ): Promise<CommissionHistoryEntry[]> {
    const filtered =
      action === "all"
        ? this.history
        : this.history.filter((entry) => entry.action === action);

    return structuredClone(
      [...filtered].sort(
        (a, b) =>
          new Date(b.timestamp).getTime() - new Date(a.timestamp).getTime()
      )
    );
  }
}

export const commissionService: CommissionService = new MockCommissionService();
