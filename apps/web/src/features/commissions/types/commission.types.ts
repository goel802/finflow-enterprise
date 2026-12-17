export type CommissionType = "percentage" | "fixed";

export type CommissionRuleStatus =
  | "draft"
  | "scheduled"
  | "active"
  | "expired"
  | "inactive";

export type CalculationStatus =
  | "calculated"
  | "pending_review"
  | "approved"
  | "rejected"
  | "reversed";

export type CommissionPayoutStatus = "unpaid" | "queued" | "paid";

export type CommissionPartnerTier =
  | "strategic"
  | "channel"
  | "referral"
  | "reseller";

export type CommissionDateRange = "30d" | "90d" | "ytd" | "12m";

export interface CommissionRule {
  id: string;
  version: number;
  name: string;
  description: string;
  partnerId?: string;
  partnerName: string;
  partnerType: CommissionPartnerTier;
  commissionType: CommissionType;
  commissionValue: number;
  minTransactionAmount?: number;
  maxTransactionAmount?: number;
  effectiveFrom: string;
  effectiveUntil?: string;
  status: CommissionRuleStatus;
  hasHistoricalUsage: boolean;
  supersededByRuleId?: string;
  createdBy: string;
  createdAt: string;
  updatedAt: string;
}

export interface CommissionRuleVersionSnapshot {
  id: string;
  ruleId: string;
  version: number;
  commissionType: CommissionType;
  commissionValue: number;
  minTransactionAmount?: number;
  maxTransactionAmount?: number;
  effectiveFrom: string;
  effectiveUntil?: string;
  status: CommissionRuleStatus;
  savedAt: string;
  savedBy: string;
  changeNote: string;
}

export interface CommissionCalculation {
  id: string;
  transactionId: string;
  transactionEligible: boolean;
  partnerId: string;
  partnerName: string;
  partnerType: CommissionPartnerTier;
  ruleId: string;
  ruleName: string;
  ruleVersion: number;
  transactionAmount: number;
  commissionType: CommissionType;
  commissionRateOrValue: number;
  calculatedCommission: number;
  calculationDate: string;
  status: CalculationStatus;
  /** Kept strictly separate from calculation approval status. */
  payoutStatus: CommissionPayoutStatus;
  reversalOfCalculationId?: string;
  notes?: string;
}

export type CommissionHistoryAction =
  | "rule_created"
  | "rule_updated"
  | "rule_superseded"
  | "rule_activated"
  | "rule_deactivated"
  | "commission_calculated"
  | "commission_approved"
  | "commission_rejected"
  | "commission_reversed";

export interface CommissionHistoryEntry {
  id: string;
  action: CommissionHistoryAction;
  actor: string;
  timestamp: string;
  affectedRecordId: string;
  affectedRecordType: "rule" | "calculation";
  description: string;
}

export interface CommissionDashboardMetrics {
  totalCommission: number;
  pendingCommission: number;
  approvedCommission: number;
  paidCommission: number;
  growthPercent: number;
}

export interface MonthlyCommissionPoint {
  month: string;
  commission: number;
  approved: number;
}

export interface PartnerTypeBreakdownPoint {
  partnerType: string;
  commission: number;
  sharePercent: number;
}

export interface TopEarningPartnerItem {
  partnerId: string;
  partnerName: string;
  partnerType: CommissionPartnerTier;
  totalCommission: number;
  calculationsCount: number;
}

export interface CommissionDashboardResult {
  dateRange: CommissionDateRange;
  metrics: CommissionDashboardMetrics;
  monthlyTrend: MonthlyCommissionPoint[];
  breakdownByPartnerType: PartnerTypeBreakdownPoint[];
  recentCalculations: CommissionCalculation[];
  topEarningPartners: TopEarningPartnerItem[];
}

export type RuleSortField =
  | "id"
  | "name"
  | "partnerName"
  | "commissionValue"
  | "effectiveFrom"
  | "status";

export type CalculationSortField =
  | "id"
  | "transactionId"
  | "partnerName"
  | "transactionAmount"
  | "calculatedCommission"
  | "calculationDate"
  | "status";

export type SortDirection = "asc" | "desc";

export interface CommissionRulesParams {
  search?: string;
  commissionType?: CommissionType | "all";
  status?: CommissionRuleStatus | "all";
  sortBy?: RuleSortField;
  sortDirection?: SortDirection;
  page?: number;
  pageSize?: number;
}

export interface CommissionCalculationsParams {
  search?: string;
  partnerId?: string | "all";
  status?: CalculationStatus | "all";
  dateFrom?: string;
  dateTo?: string;
  sortBy?: CalculationSortField;
  sortDirection?: SortDirection;
  page?: number;
  pageSize?: number;
}

export interface PaginatedResult<T> {
  items: T[];
  total: number;
  page: number;
  pageSize: number;
  totalPages: number;
}
