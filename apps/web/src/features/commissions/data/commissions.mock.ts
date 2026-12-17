import type {
  CalculationStatus,
  CommissionCalculation,
  CommissionHistoryAction,
  CommissionHistoryEntry,
  CommissionPartnerTier,
  CommissionPayoutStatus,
  CommissionRule,
  CommissionRuleStatus,
  CommissionRuleVersionSnapshot,
  MonthlyCommissionPoint,
} from "../types/commission.types";

export const RULE_STATUS_LABELS: Record<CommissionRuleStatus, string> = {
  draft: "Draft",
  scheduled: "Scheduled",
  active: "Active",
  expired: "Expired",
  inactive: "Inactive",
};

export const CALCULATION_STATUS_LABELS: Record<CalculationStatus, string> = {
  calculated: "Calculated",
  pending_review: "Pending Review",
  approved: "Approved",
  rejected: "Rejected",
  reversed: "Reversed",
};

export const COMMISSION_PAYOUT_LABELS: Record<CommissionPayoutStatus, string> = {
  unpaid: "Unpaid",
  queued: "Queued for Payout",
  paid: "Paid",
};

export const PARTNER_TIER_LABELS: Record<CommissionPartnerTier, string> = {
  strategic: "Strategic",
  channel: "Channel",
  referral: "Referral",
  reseller: "Reseller",
};

export const HISTORY_ACTION_LABELS: Record<CommissionHistoryAction, string> = {
  rule_created: "Rule Created",
  rule_updated: "Rule Updated",
  rule_superseded: "Rule Superseded",
  rule_activated: "Rule Activated",
  rule_deactivated: "Rule Deactivated",
  commission_calculated: "Commission Calculated",
  commission_approved: "Commission Approved",
  commission_rejected: "Commission Rejected",
  commission_reversed: "Commission Reversed",
};

export const MOCK_COMMISSION_RULES: CommissionRule[] = [
  {
    id: "RULE-3001",
    version: 2,
    name: "Strategic Tier Revenue Share",
    description: "12% revenue-share applied to Strategic partner enterprise deals.",
    partnerId: "PRT-2001",
    partnerName: "Vanguard Advisory Group",
    partnerType: "strategic",
    commissionType: "percentage",
    commissionValue: 12,
    minTransactionAmount: 5000,
    effectiveFrom: "2026-09-01",
    status: "active",
    hasHistoricalUsage: true,
    createdBy: "Mock Ops Admin",
    createdAt: "2026-09-01T09:00:00Z",
    updatedAt: "2026-09-01T09:00:00Z",
  },
  {
    id: "RULE-3002",
    version: 1,
    name: "Channel Partner Standard 11%",
    description: "Standard 11% recurring commission for verified Channel partners.",
    partnerId: "PRT-2003",
    partnerName: "Summit FinTech Collective",
    partnerType: "channel",
    commissionType: "percentage",
    commissionValue: 11,
    minTransactionAmount: 1000,
    maxTransactionAmount: 250000,
    effectiveFrom: "2026-06-01",
    status: "active",
    hasHistoricalUsage: true,
    createdBy: "Mock Ops Admin",
    createdAt: "2026-06-01T10:00:00Z",
    updatedAt: "2026-06-01T10:00:00Z",
  },
  {
    id: "RULE-3003",
    version: 1,
    name: "Referral Flat Onboarding Bonus",
    description: "Fixed $1,250 bonus per eligible closed enterprise referral.",
    partnerId: "PRT-2005",
    partnerName: "Catalyst B2B Solutions",
    partnerType: "referral",
    commissionType: "fixed",
    commissionValue: 1250,
    minTransactionAmount: 10000,
    effectiveFrom: "2026-07-01",
    status: "active",
    hasHistoricalUsage: true,
    createdBy: "Mock Ops Admin",
    createdAt: "2026-07-01T11:30:00Z",
    updatedAt: "2026-07-01T11:30:00Z",
  },
  {
    id: "RULE-3004",
    version: 1,
    name: "Reseller Volume Tier",
    description: "10% commission for Reseller partner network.",
    partnerId: "PRT-2015",
    partnerName: "Beacon Cloud Resellers",
    partnerType: "reseller",
    commissionType: "percentage",
    commissionValue: 10,
    effectiveFrom: "2026-08-01",
    status: "active",
    hasHistoricalUsage: true,
    createdBy: "Mock Ops Admin",
    createdAt: "2026-08-01T08:00:00Z",
    updatedAt: "2026-08-01T08:00:00Z",
  },
  {
    id: "RULE-3005",
    version: 1,
    name: "Q1 2027 Strategic Accelerator",
    description: "Scheduled 14% accelerator for Q1 2027 strategic renewals.",
    partnerId: "PRT-2002",
    partnerName: "Apex Channel Partners",
    partnerType: "strategic",
    commissionType: "percentage",
    commissionValue: 14,
    minTransactionAmount: 25000,
    effectiveFrom: "2027-01-01",
    effectiveUntil: "2027-03-31",
    status: "scheduled",
    hasHistoricalUsage: false,
    createdBy: "Mock Ops Admin",
    createdAt: "2026-12-10T14:00:00Z",
    updatedAt: "2026-12-10T14:00:00Z",
  },
  {
    id: "RULE-3006",
    version: 1,
    name: "EMEA Launch Promo (Expired)",
    description: "Temporary 15% EMEA launch incentive.",
    partnerName: "All EMEA Channel Partners",
    partnerType: "channel",
    commissionType: "percentage",
    commissionValue: 15,
    effectiveFrom: "2026-01-01",
    effectiveUntil: "2026-06-30",
    status: "expired",
    hasHistoricalUsage: true,
    createdBy: "Mock Ops Admin",
    createdAt: "2026-01-01T09:00:00Z",
    updatedAt: "2026-07-01T00:00:00Z",
  },
  {
    id: "RULE-3007",
    version: 1,
    name: "Draft SMB Referral Flat Fee",
    description: "Draft $500 flat commission for SMB self-serve referrals.",
    partnerName: "All Referral Partners",
    partnerType: "referral",
    commissionType: "fixed",
    commissionValue: 500,
    effectiveFrom: "2027-02-01",
    status: "draft",
    hasHistoricalUsage: false,
    createdBy: "Mock Ops Admin",
    createdAt: "2026-12-14T16:20:00Z",
    updatedAt: "2026-12-14T16:20:00Z",
  },
  {
    id: "RULE-3008",
    version: 1,
    name: "Legacy Reseller Flat Rate",
    description: "Deactivated legacy $750 flat-rate rule.",
    partnerId: "PRT-2007",
    partnerName: "Bridgepoint Resellers LLC",
    partnerType: "reseller",
    commissionType: "fixed",
    commissionValue: 750,
    effectiveFrom: "2026-04-01",
    effectiveUntil: "2026-09-30",
    status: "inactive",
    hasHistoricalUsage: true,
    createdBy: "Mock Ops Admin",
    createdAt: "2026-04-01T10:00:00Z",
    updatedAt: "2026-10-01T09:00:00Z",
  },
];

export const MOCK_RULE_VERSION_SNAPSHOTS: CommissionRuleVersionSnapshot[] = [
  {
    id: "snap-1",
    ruleId: "RULE-3001",
    version: 1,
    commissionType: "percentage",
    commissionValue: 10,
    minTransactionAmount: 5000,
    effectiveFrom: "2026-03-15",
    effectiveUntil: "2026-08-31",
    status: "expired",
    savedAt: "2026-03-15T11:30:00Z",
    savedBy: "Mock Ops Admin",
    changeNote: "Initial Strategic 10% tier.",
  },
  {
    id: "snap-2",
    ruleId: "RULE-3001",
    version: 2,
    commissionType: "percentage",
    commissionValue: 12,
    minTransactionAmount: 5000,
    effectiveFrom: "2026-09-01",
    status: "active",
    savedAt: "2026-09-01T09:00:00Z",
    savedBy: "Mock Ops Admin",
    changeNote: "Upgraded Strategic tier from 10% to 12%.",
  },
];

const SEED_CALCULATION_PARTNERS: {
  partnerId: string;
  partnerName: string;
  partnerType: CommissionPartnerTier;
  ruleId: string;
  ruleName: string;
  ruleVersion: number;
  commissionType: "percentage" | "fixed";
  rate: number;
}[] = [
  {
    partnerId: "PRT-2001",
    partnerName: "Vanguard Advisory Group",
    partnerType: "strategic",
    ruleId: "RULE-3001",
    ruleName: "Strategic Tier Revenue Share",
    ruleVersion: 2,
    commissionType: "percentage",
    rate: 12,
  },
  {
    partnerId: "PRT-2002",
    partnerName: "Apex Channel Partners",
    partnerType: "strategic",
    ruleId: "RULE-3001",
    ruleName: "Strategic Tier Revenue Share",
    ruleVersion: 2,
    commissionType: "percentage",
    rate: 12,
  },
  {
    partnerId: "PRT-2003",
    partnerName: "Summit FinTech Collective",
    partnerType: "channel",
    ruleId: "RULE-3002",
    ruleName: "Channel Partner Standard 11%",
    ruleVersion: 1,
    commissionType: "percentage",
    rate: 11,
  },
  {
    partnerId: "PRT-2005",
    partnerName: "Catalyst B2B Solutions",
    partnerType: "referral",
    ruleId: "RULE-3003",
    ruleName: "Referral Flat Onboarding Bonus",
    ruleVersion: 1,
    commissionType: "fixed",
    rate: 1250,
  },
  {
    partnerId: "PRT-2015",
    partnerName: "Beacon Cloud Resellers",
    partnerType: "reseller",
    ruleId: "RULE-3004",
    ruleName: "Reseller Volume Tier",
    ruleVersion: 1,
    commissionType: "percentage",
    rate: 10,
  },
];

const STATUS_SEQUENCE: CalculationStatus[] = [
  "approved",
  "approved",
  "pending_review",
  "calculated",
  "approved",
  "rejected",
  "approved",
  "reversed",
];

export const MOCK_COMMISSION_CALCULATIONS: CommissionCalculation[] = Array.from(
  { length: 26 },
  (_, index) => {
    const template =
      SEED_CALCULATION_PARTNERS[index % SEED_CALCULATION_PARTNERS.length];
    const txAmount = 14000 + index * 3250;
    const calculatedCommission =
      template.commissionType === "percentage"
        ? Math.round(txAmount * template.rate) / 100
        : template.rate;

    const status =
      index === 25
        ? "reversed"
        : STATUS_SEQUENCE[index % STATUS_SEQUENCE.length];

    const payoutStatus: CommissionPayoutStatus =
      status === "approved"
        ? index % 2 === 0
          ? "paid"
          : "queued"
        : "unpaid";

    const day = String(Math.max(1, 26 - index)).padStart(2, "0");

    return {
      id: `CALC-${5001 + index}`,
      transactionId: `TXN-2026-${8801 + index}`,
      transactionEligible: true,
      partnerId: template.partnerId,
      partnerName: template.partnerName,
      partnerType: template.partnerType,
      ruleId: template.ruleId,
      ruleName: template.ruleName,
      ruleVersion: template.ruleVersion,
      transactionAmount: txAmount,
      commissionType: template.commissionType,
      commissionRateOrValue: template.rate,
      calculatedCommission: status === "reversed" ? -calculatedCommission : calculatedCommission,
      calculationDate: `2026-12-${day}T10:15:00Z`,
      status,
      payoutStatus,
      reversalOfCalculationId: index === 25 ? "CALC-5008" : undefined,
      notes:
        index === 25
          ? "Credit memo issued; reversal record linked to CALC-5008."
          : undefined,
    };
  }
);

export const MOCK_COMMISSION_HISTORY: CommissionHistoryEntry[] = [
  {
    id: "chist-1",
    action: "rule_superseded",
    actor: "Mock Ops Admin",
    timestamp: "2026-09-01T09:00:00Z",
    affectedRecordId: "RULE-3001",
    affectedRecordType: "rule",
    description:
      "Created version 2 of Strategic Tier Revenue Share (12%) while preserving version 1 (10%).",
  },
  {
    id: "chist-2",
    action: "rule_created",
    actor: "Mock Ops Admin",
    timestamp: "2026-12-10T14:00:00Z",
    affectedRecordId: "RULE-3005",
    affectedRecordType: "rule",
    description: "Scheduled Q1 2027 Strategic Accelerator (14%).",
  },
  {
    id: "chist-3",
    action: "commission_calculated",
    actor: "Mock Calculation Engine",
    timestamp: "2026-12-15T10:15:00Z",
    affectedRecordId: "CALC-5001",
    affectedRecordType: "calculation",
    description: "Calculated $1,680.00 commission for TXN-2026-8801 using RULE-3001 v2.",
  },
  {
    id: "chist-4",
    action: "commission_approved",
    actor: "Mock Finance Reviewer",
    timestamp: "2026-12-15T15:40:00Z",
    affectedRecordId: "CALC-5001",
    affectedRecordType: "calculation",
    description: "Approved CALC-5001 for partner payout queue.",
  },
  {
    id: "chist-5",
    action: "commission_reversed",
    actor: "Mock Finance Reviewer",
    timestamp: "2026-12-16T11:20:00Z",
    affectedRecordId: "CALC-5026",
    affectedRecordType: "calculation",
    description: "Recorded non-destructive reversal for CALC-5008 due to invoice credit memo.",
  },
  {
    id: "chist-6",
    action: "rule_deactivated",
    actor: "Mock Ops Admin",
    timestamp: "2026-10-01T09:00:00Z",
    affectedRecordId: "RULE-3008",
    affectedRecordType: "rule",
    description: "Deactivated Legacy Reseller Flat Rate rule.",
  },
];

export const MOCK_MONTHLY_COMMISSION_TREND: MonthlyCommissionPoint[] = [
  { month: "Jul", commission: 58400, approved: 51200 },
  { month: "Aug", commission: 63900, approved: 56400 },
  { month: "Sep", commission: 71200, approved: 64100 },
  { month: "Oct", commission: 78500, approved: 70900 },
  { month: "Nov", commission: 84600, approved: 76300 },
  { month: "Dec", commission: 92400, approved: 81200 },
];
