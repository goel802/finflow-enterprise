export type PartnerType = "strategic" | "channel" | "referral" | "reseller";

export type VerificationStatus =
  | "not_submitted"
  | "pending_review"
  | "approved"
  | "rejected"
  | "additional_info_required";

export type OperationalStatus = "active" | "suspended" | "inactive";

export type BusinessType =
  | "corporation"
  | "llc"
  | "partnership"
  | "sole_proprietorship";

export type BankAccountType = "checking" | "savings" | "corporate_treasury";

export type CommissionType = "percentage" | "fixed";

export type CommissionRuleStatus = "active" | "inactive" | "historical";

export type PartnerDocumentType =
  | "business_registration"
  | "tax_certificate"
  | "identity_proof"
  | "address_proof"
  | "bank_verification";

export type DocumentReviewStatus =
  | "not_submitted"
  | "pending_review"
  | "approved"
  | "rejected"
  | "additional_info_required";

export interface PartnerBankingInfo {
  accountHolderName: string;
  bankName: string;
  /** Masked representation only for display; never expose full account numbers in UI. */
  maskedAccountNumber: string;
  accountLast4: string;
  ifscCode: string;
  accountType: BankAccountType;
}

export interface PartnerCommissionRule {
  id: string;
  partnerId: string;
  type: CommissionType;
  value: number;
  effectiveFrom: string;
  effectiveUntil?: string;
  status: CommissionRuleStatus;
  createdBy: string;
  createdAt: string;
  notes?: string;
}

export interface PartnerDocument {
  id: string;
  partnerId: string;
  documentType: PartnerDocumentType;
  fileName: string;
  submittedAt: string;
  reviewStatus: DocumentReviewStatus;
  reviewReason?: string;
  reviewedBy?: string;
  reviewedAt?: string;
}

export interface VerificationHistoryEntry {
  id: string;
  partnerId: string;
  status: VerificationStatus;
  reason?: string;
  actor: string;
  timestamp: string;
}

export interface PartnerPayoutRecord {
  id: string;
  partnerId: string;
  reference: string;
  amount: number;
  status: "paid" | "pending" | "scheduled";
  periodLabel: string;
  paidAt: string;
}

export interface PartnerActivityEntry {
  id: string;
  partnerId: string;
  type: "onboarding" | "verification" | "status_change" | "commission" | "payout";
  title: string;
  description: string;
  actor: string;
  timestamp: string;
}

export interface PartnerMonthlyPerformance {
  month: string;
  revenue: number;
  commission: number;
}

export interface Partner {
  id: string;
  firstName: string;
  lastName: string;
  email: string;
  phone: string;
  alternatePhone?: string;
  partnerType: PartnerType;
  verificationStatus: VerificationStatus;
  operationalStatus: OperationalStatus;
  companyName: string;
  businessType: BusinessType;
  registrationNumber: string;
  taxId: string;
  website?: string;
  address: {
    line1: string;
    city: string;
    state: string;
    postalCode: string;
    country: string;
  };
  banking: PartnerBankingInfo;
  totalRevenue: number;
  totalCommission: number;
  totalPayouts: number;
  pendingCommission: number;
  createdAt: string;
  updatedAt: string;
}

export type PartnerSortField =
  | "id"
  | "name"
  | "companyName"
  | "partnerType"
  | "verificationStatus"
  | "operationalStatus"
  | "createdAt";

export type SortDirection = "asc" | "desc";

export interface PartnerListParams {
  search?: string;
  verificationStatus?: VerificationStatus | "all";
  operationalStatus?: OperationalStatus | "all";
  partnerType?: PartnerType | "all";
  sortBy?: PartnerSortField;
  sortDirection?: SortDirection;
  page?: number;
  pageSize?: number;
}

export interface PartnerSummaryMetrics {
  totalPartners: number;
  activePartners: number;
  pendingVerification: number;
  suspendedPartners: number;
}

export interface PartnerListResult {
  items: Partner[];
  total: number;
  page: number;
  pageSize: number;
  totalPages: number;
  summary: PartnerSummaryMetrics;
  topPartners: Partner[];
  monthlyPerformance: PartnerMonthlyPerformance[];
}

export interface PartnerDetailResult {
  partner: Partner;
  documents: PartnerDocument[];
  verificationHistory: VerificationHistoryEntry[];
  commissionRules: PartnerCommissionRule[];
  payouts: PartnerPayoutRecord[];
  activities: PartnerActivityEntry[];
  monthlyPerformance: PartnerMonthlyPerformance[];
}
