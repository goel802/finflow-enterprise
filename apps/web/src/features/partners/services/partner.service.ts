import {
  MOCK_COMMISSION_RULES,
  MOCK_PARTNERS,
  MOCK_PARTNER_ACTIVITIES,
  MOCK_PARTNER_DOCUMENTS,
  MOCK_PARTNER_MONTHLY_PERFORMANCE,
  MOCK_PARTNER_PAYOUTS,
  MOCK_VERIFICATION_HISTORY,
  OPERATIONAL_STATUS_LABELS,
  VERIFICATION_STATUS_LABELS,
} from "../data/partners.mock";
import type {
  CommissionRuleFormValues,
  PartnerEditFormValues,
  PartnerOnboardingFormValues,
} from "../schemas/partner.schema";
import type {
  DocumentReviewStatus,
  OperationalStatus,
  Partner,
  PartnerActivityEntry,
  PartnerCommissionRule,
  PartnerDetailResult,
  PartnerDocument,
  PartnerListParams,
  PartnerListResult,
  PartnerPayoutRecord,
  PartnerSummaryMetrics,
  VerificationHistoryEntry,
  VerificationStatus,
} from "../types/partner.types";
import { maskAccountNumber } from "../utils/partner.utils";

/**
 * Service abstraction for Partner Management.
 * Ready to be replaced with Express REST endpoints (`/api/v1/partners`).
 */
export interface PartnerService {
  listPartners(params?: PartnerListParams): Promise<PartnerListResult>;
  getPartnerById(id: string): Promise<PartnerDetailResult>;
  onboardPartner(values: PartnerOnboardingFormValues): Promise<Partner>;
  updatePartner(id: string, values: PartnerEditFormValues): Promise<Partner>;
  reviewDocument(
    partnerId: string,
    documentId: string,
    decision: Exclude<DocumentReviewStatus, "not_submitted" | "pending_review">,
    reason?: string
  ): Promise<PartnerDocument>;
  updateVerificationStatus(
    partnerId: string,
    status: VerificationStatus,
    reason?: string
  ): Promise<Partner>;
  updateOperationalStatus(
    partnerId: string,
    status: OperationalStatus,
    reason: string
  ): Promise<Partner>;
  createCommissionRule(
    partnerId: string,
    values: CommissionRuleFormValues
  ): Promise<PartnerCommissionRule>;
  updateCommissionRule(
    partnerId: string,
    ruleId: string,
    values: CommissionRuleFormValues
  ): Promise<PartnerCommissionRule>;
  toggleCommissionRuleStatus(
    partnerId: string,
    ruleId: string,
    nextStatus: "active" | "inactive"
  ): Promise<PartnerCommissionRule>;
}

/**
 * In-memory mock repository for Phase 2B.
 * Changes persist only in the active browser session and are NOT persisted on a backend.
 */
export class MockPartnerService implements PartnerService {
  private partners: Partner[];
  private documents: PartnerDocument[];
  private verificationHistory: VerificationHistoryEntry[];
  private commissionRules: PartnerCommissionRule[];
  private payouts: PartnerPayoutRecord[];
  private activities: PartnerActivityEntry[];

  constructor(seed?: {
    partners?: Partner[];
    documents?: PartnerDocument[];
    verificationHistory?: VerificationHistoryEntry[];
    commissionRules?: PartnerCommissionRule[];
    payouts?: PartnerPayoutRecord[];
    activities?: PartnerActivityEntry[];
  }) {
    this.partners = structuredClone(seed?.partners ?? MOCK_PARTNERS);
    this.documents = structuredClone(seed?.documents ?? MOCK_PARTNER_DOCUMENTS);
    this.verificationHistory = structuredClone(
      seed?.verificationHistory ?? MOCK_VERIFICATION_HISTORY
    );
    this.commissionRules = structuredClone(
      seed?.commissionRules ?? MOCK_COMMISSION_RULES
    );
    this.payouts = structuredClone(seed?.payouts ?? MOCK_PARTNER_PAYOUTS);
    this.activities = structuredClone(
      seed?.activities ?? MOCK_PARTNER_ACTIVITIES
    );
  }

  public computeSummary(): PartnerSummaryMetrics {
    let activePartners = 0;
    let pendingVerification = 0;
    let suspendedPartners = 0;

    for (const partner of this.partners) {
      if (partner.operationalStatus === "active") activePartners += 1;
      if (partner.operationalStatus === "suspended") suspendedPartners += 1;
      if (
        partner.verificationStatus === "pending_review" ||
        partner.verificationStatus === "additional_info_required"
      ) {
        pendingVerification += 1;
      }
    }

    return {
      totalPartners: this.partners.length,
      activePartners,
      pendingVerification,
      suspendedPartners,
    };
  }

  async listPartners(params: PartnerListParams = {}): Promise<PartnerListResult> {
    const {
      search = "",
      verificationStatus = "all",
      operationalStatus = "all",
      partnerType = "all",
      sortBy = "createdAt",
      sortDirection = "desc",
      page = 1,
      pageSize = 10,
    } = params;

    const query = search.trim().toLowerCase();

    const filtered = this.partners.filter((partner) => {
      if (
        verificationStatus !== "all" &&
        partner.verificationStatus !== verificationStatus
      ) {
        return false;
      }
      if (
        operationalStatus !== "all" &&
        partner.operationalStatus !== operationalStatus
      ) {
        return false;
      }
      if (partnerType !== "all" && partner.partnerType !== partnerType) {
        return false;
      }
      if (query) {
        const fullName = `${partner.firstName} ${partner.lastName}`.toLowerCase();
        const matches =
          fullName.includes(query) ||
          partner.email.toLowerCase().includes(query) ||
          partner.companyName.toLowerCase().includes(query) ||
          partner.id.toLowerCase().includes(query);
        if (!matches) return false;
      }
      return true;
    });

    const sorted = [...filtered].sort((a, b) => {
      let comparison = 0;
      if (sortBy === "name") {
        const nameA = `${a.firstName} ${a.lastName}`.toLowerCase();
        const nameB = `${b.firstName} ${b.lastName}`.toLowerCase();
        comparison = nameA.localeCompare(nameB);
      } else if (sortBy === "createdAt") {
        comparison =
          new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime();
      } else {
        comparison = String(a[sortBy]).localeCompare(String(b[sortBy]));
      }
      return sortDirection === "asc" ? comparison : -comparison;
    });

    const safePageSize = Math.max(1, pageSize);
    const total = sorted.length;
    const totalPages = Math.max(1, Math.ceil(total / safePageSize));
    const safePage = Math.min(Math.max(1, page), totalPages);
    const startIndex = (safePage - 1) * safePageSize;

    const topPartners = [...this.partners]
      .sort((a, b) => b.totalRevenue - a.totalRevenue)
      .slice(0, 5);

    return {
      items: sorted.slice(startIndex, startIndex + safePageSize),
      total,
      page: safePage,
      pageSize: safePageSize,
      totalPages,
      summary: this.computeSummary(),
      topPartners,
      monthlyPerformance: MOCK_PARTNER_MONTHLY_PERFORMANCE,
    };
  }

  private ensureDocumentsForPartner(partner: Partner): PartnerDocument[] {
    const existing = this.documents.filter((doc) => doc.partnerId === partner.id);
    if (existing.length > 0) return existing;

    const reviewStatus: DocumentReviewStatus =
      partner.verificationStatus === "approved"
        ? "approved"
        : partner.verificationStatus === "rejected"
          ? "rejected"
          : partner.verificationStatus === "additional_info_required"
            ? "additional_info_required"
            : partner.verificationStatus === "not_submitted"
              ? "not_submitted"
              : "pending_review";

    const seeded: PartnerDocument[] = [
      {
        id: `pdoc-${partner.id}-1`,
        partnerId: partner.id,
        documentType: "business_registration",
        fileName: `${partner.id}_Business_Registration_Demo.pdf`,
        submittedAt: partner.createdAt,
        reviewStatus,
      },
      {
        id: `pdoc-${partner.id}-2`,
        partnerId: partner.id,
        documentType: "tax_certificate",
        fileName: `${partner.id}_Tax_Certificate_Demo.pdf`,
        submittedAt: partner.createdAt,
        reviewStatus,
      },
      {
        id: `pdoc-${partner.id}-3`,
        partnerId: partner.id,
        documentType: "identity_proof",
        fileName: `${partner.id}_Identity_Proof_Demo.pdf`,
        submittedAt: partner.createdAt,
        reviewStatus,
      },
      {
        id: `pdoc-${partner.id}-4`,
        partnerId: partner.id,
        documentType: "address_proof",
        fileName: `${partner.id}_Address_Proof_Demo.pdf`,
        submittedAt: partner.createdAt,
        reviewStatus,
      },
      {
        id: `pdoc-${partner.id}-5`,
        partnerId: partner.id,
        documentType: "bank_verification",
        fileName: `${partner.id}_Bank_Verification_${partner.banking.accountLast4}_Demo.pdf`,
        submittedAt: partner.createdAt,
        reviewStatus,
      },
    ];
    this.documents.push(...seeded);
    return seeded;
  }

  private ensureCommissionRulesForPartner(
    partner: Partner
  ): PartnerCommissionRule[] {
    const existing = this.commissionRules.filter(
      (rule) => rule.partnerId === partner.id
    );
    if (existing.length > 0) return existing;

    const seeded: PartnerCommissionRule = {
      id: `crule-${partner.id}-1`,
      partnerId: partner.id,
      type: "percentage",
      value: partner.partnerType === "strategic" ? 12 : 10,
      effectiveFrom: partner.createdAt.slice(0, 10),
      status: "active",
      createdBy: "System Seed",
      createdAt: partner.createdAt,
      notes: "Default partner-tier commission rule.",
    };
    this.commissionRules.push(seeded);
    return [seeded];
  }

  async getPartnerById(id: string): Promise<PartnerDetailResult> {
    const partner = this.partners.find((item) => item.id === id);
    if (!partner) {
      throw new Error(`Partner "${id}" was not found.`);
    }

    const documents = this.ensureDocumentsForPartner(partner);
    const commissionRules = this.ensureCommissionRulesForPartner(partner).sort(
      (a, b) =>
        new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()
    );

    const verificationHistory = this.verificationHistory
      .filter((item) => item.partnerId === id)
      .sort(
        (a, b) =>
          new Date(b.timestamp).getTime() - new Date(a.timestamp).getTime()
      );

    const payouts = this.payouts.filter((item) => item.partnerId === id);

    const activities = this.activities
      .filter((item) => item.partnerId === id)
      .sort(
        (a, b) =>
          new Date(b.timestamp).getTime() - new Date(a.timestamp).getTime()
      );

    return {
      partner: structuredClone(partner),
      documents: structuredClone(documents),
      verificationHistory:
        verificationHistory.length > 0
          ? structuredClone(verificationHistory)
          : [
              {
                id: `vh-seed-${partner.id}`,
                partnerId: partner.id,
                status: partner.verificationStatus,
                reason: "Initial verification state.",
                actor: "Compliance System",
                timestamp: partner.createdAt,
              },
            ],
      commissionRules: structuredClone(commissionRules),
      payouts: structuredClone(payouts),
      activities:
        activities.length > 0
          ? structuredClone(activities)
          : [
              {
                id: `pact-seed-${partner.id}`,
                partnerId: partner.id,
                type: "onboarding",
                title: "Partner profile created",
                description: `${partner.companyName} registered in FinFlow partner network.`,
                actor: `${partner.firstName} ${partner.lastName}`,
                timestamp: partner.createdAt,
              },
            ],
      monthlyPerformance: MOCK_PARTNER_MONTHLY_PERFORMANCE,
    };
  }

  async onboardPartner(values: PartnerOnboardingFormValues): Promise<Partner> {
    const now = new Date().toISOString();
    const id = `PRT-${2001 + this.partners.length}`;
    const { masked, last4 } = maskAccountNumber(values.accountNumber);

    const newPartner: Partner = {
      id,
      firstName: values.firstName,
      lastName: values.lastName,
      email: values.email,
      phone: values.phone,
      alternatePhone: values.alternatePhone || undefined,
      partnerType: values.partnerType,
      // Explicitly never auto-approve on onboarding even when all mock documents are present.
      verificationStatus: "pending_review",
      operationalStatus: "inactive",
      companyName: values.companyName,
      businessType: values.businessType,
      registrationNumber: values.registrationNumber,
      taxId: values.taxId,
      website: values.website || undefined,
      address: {
        line1: values.addressLine1,
        city: values.city,
        state: values.state,
        postalCode: values.postalCode,
        country: values.country,
      },
      banking: {
        accountHolderName: values.accountHolderName,
        bankName: values.bankName,
        maskedAccountNumber: masked,
        accountLast4: last4,
        ifscCode: values.ifscCode,
        accountType: values.accountType,
      },
      totalRevenue: 0,
      totalCommission: 0,
      totalPayouts: 0,
      pendingCommission: 0,
      createdAt: now,
      updatedAt: now,
    };

    this.partners.unshift(newPartner);

    const docs: PartnerDocument[] = [
      {
        id: `pdoc-${id}-1`,
        partnerId: id,
        documentType: "business_registration",
        fileName: values.businessRegistrationDoc,
        submittedAt: now,
        reviewStatus: "pending_review",
      },
      {
        id: `pdoc-${id}-2`,
        partnerId: id,
        documentType: "tax_certificate",
        fileName: values.taxCertificateDoc,
        submittedAt: now,
        reviewStatus: "pending_review",
      },
      {
        id: `pdoc-${id}-3`,
        partnerId: id,
        documentType: "identity_proof",
        fileName: values.identityProofDoc,
        submittedAt: now,
        reviewStatus: "pending_review",
      },
      {
        id: `pdoc-${id}-4`,
        partnerId: id,
        documentType: "address_proof",
        fileName: values.addressProofDoc,
        submittedAt: now,
        reviewStatus: "pending_review",
      },
      {
        id: `pdoc-${id}-5`,
        partnerId: id,
        documentType: "bank_verification",
        fileName: values.bankVerificationDoc,
        submittedAt: now,
        reviewStatus: "pending_review",
      },
    ];
    this.documents.push(...docs);

    this.commissionRules.unshift({
      id: `crule-${id}-1`,
      partnerId: id,
      type: values.commissionType,
      value: values.commissionValue,
      effectiveFrom: values.effectiveFrom,
      effectiveUntil: values.effectiveUntil || undefined,
      status: values.commissionStatus,
      createdBy: "Elena Vance",
      createdAt: now,
      notes: "Initial onboarding commission configuration.",
    });

    this.verificationHistory.unshift({
      id: `vh-${Date.now()}`,
      partnerId: id,
      status: "pending_review",
      reason: "Onboarding documents submitted for compliance review.",
      actor: `${values.firstName} ${values.lastName}`,
      timestamp: now,
    });

    this.activities.unshift({
      id: `pact-${Date.now()}`,
      partnerId: id,
      type: "onboarding",
      title: "Partner registered",
      description: `${values.companyName} submitted onboarding package for verification.`,
      actor: "Elena Vance",
      timestamp: now,
    });

    return structuredClone(newPartner);
  }

  async updatePartner(
    id: string,
    values: PartnerEditFormValues
  ): Promise<Partner> {
    const index = this.partners.findIndex((item) => item.id === id);
    if (index === -1) {
      throw new Error(`Partner "${id}" was not found.`);
    }

    const existing = this.partners[index];
    const now = new Date().toISOString();

    const updated: Partner = {
      ...existing,
      firstName: values.firstName,
      lastName: values.lastName,
      email: values.email,
      phone: values.phone,
      alternatePhone: values.alternatePhone || undefined,
      companyName: values.companyName,
      partnerType: values.partnerType,
      businessType: values.businessType,
      registrationNumber: values.registrationNumber,
      taxId: values.taxId,
      website: values.website || undefined,
      address: {
        line1: values.addressLine1,
        city: values.city,
        state: values.state,
        postalCode: values.postalCode,
        country: values.country,
      },
      updatedAt: now,
    };

    this.partners[index] = updated;
    this.activities.unshift({
      id: `pact-upd-${Date.now()}`,
      partnerId: id,
      type: "onboarding",
      title: "Partner profile updated",
      description: "Updated contact or corporate registration details.",
      actor: "Elena Vance",
      timestamp: now,
    });

    return structuredClone(updated);
  }

  async reviewDocument(
    partnerId: string,
    documentId: string,
    decision: Exclude<DocumentReviewStatus, "not_submitted" | "pending_review">,
    reason?: string
  ): Promise<PartnerDocument> {
    const partner = this.partners.find((p) => p.id === partnerId);
    if (!partner) {
      throw new Error(`Partner "${partnerId}" was not found.`);
    }

    if (
      (decision === "rejected" || decision === "additional_info_required") &&
      !reason?.trim()
    ) {
      throw new Error(
        "A reason is required when rejecting a document or requesting additional information."
      );
    }

    this.ensureDocumentsForPartner(partner);
    const docIndex = this.documents.findIndex(
      (d) => d.id === documentId && d.partnerId === partnerId
    );
    if (docIndex === -1) {
      throw new Error(`Document "${documentId}" was not found.`);
    }

    const now = new Date().toISOString();
    const updatedDoc: PartnerDocument = {
      ...this.documents[docIndex],
      reviewStatus: decision,
      reviewReason: reason?.trim() || undefined,
      reviewedBy: "Elena Vance",
      reviewedAt: now,
    };
    this.documents[docIndex] = updatedDoc;

    this.activities.unshift({
      id: `pact-doc-${Date.now()}`,
      partnerId,
      type: "verification",
      title: `Document ${decision.replace(/_/g, " ")}`,
      description: `${updatedDoc.fileName}${reason?.trim() ? ` — ${reason.trim()}` : ""}`,
      actor: "Elena Vance",
      timestamp: now,
    });

    return structuredClone(updatedDoc);
  }

  async updateVerificationStatus(
    partnerId: string,
    status: VerificationStatus,
    reason?: string
  ): Promise<Partner> {
    const index = this.partners.findIndex((p) => p.id === partnerId);
    if (index === -1) {
      throw new Error(`Partner "${partnerId}" was not found.`);
    }

    if (
      (status === "rejected" || status === "additional_info_required") &&
      !reason?.trim()
    ) {
      throw new Error(
        "A reason is required when rejecting verification or requesting additional information."
      );
    }

    const now = new Date().toISOString();
    const updated: Partner = {
      ...this.partners[index],
      verificationStatus: status,
      updatedAt: now,
    };
    this.partners[index] = updated;

    this.verificationHistory.unshift({
      id: `vh-${Date.now()}`,
      partnerId,
      status,
      reason: reason?.trim() || undefined,
      actor: "Elena Vance",
      timestamp: now,
    });

    this.activities.unshift({
      id: `pact-ver-${Date.now()}`,
      partnerId,
      type: "verification",
      title: `Verification marked ${VERIFICATION_STATUS_LABELS[status]}`,
      description: reason?.trim() || "Compliance verification status updated.",
      actor: "Elena Vance",
      timestamp: now,
    });

    return structuredClone(updated);
  }

  async updateOperationalStatus(
    partnerId: string,
    status: OperationalStatus,
    reason: string
  ): Promise<Partner> {
    const index = this.partners.findIndex((p) => p.id === partnerId);
    if (index === -1) {
      throw new Error(`Partner "${partnerId}" was not found.`);
    }

    const trimmedReason = reason.trim();
    if (!trimmedReason) {
      throw new Error("A reason is required for operational status changes.");
    }

    const existing = this.partners[index];
    const now = new Date().toISOString();
    const updated: Partner = {
      ...existing,
      operationalStatus: status,
      updatedAt: now,
    };
    this.partners[index] = updated;

    this.activities.unshift({
      id: `pact-ops-${Date.now()}`,
      partnerId,
      type: "status_change",
      title: `Operational status changed to ${OPERATIONAL_STATUS_LABELS[status]}`,
      description: `Changed from ${OPERATIONAL_STATUS_LABELS[existing.operationalStatus]} to ${OPERATIONAL_STATUS_LABELS[status]}. Reason: ${trimmedReason}`,
      actor: "Elena Vance",
      timestamp: now,
    });

    return structuredClone(updated);
  }

  async createCommissionRule(
    partnerId: string,
    values: CommissionRuleFormValues
  ): Promise<PartnerCommissionRule> {
    const partner = this.partners.find((p) => p.id === partnerId);
    if (!partner) {
      throw new Error(`Partner "${partnerId}" was not found.`);
    }

    this.ensureCommissionRulesForPartner(partner);
    const now = new Date().toISOString();

    // Preserve historical rules rather than silently overwriting them.
    if (values.status === "active") {
      this.commissionRules = this.commissionRules.map((rule) =>
        rule.partnerId === partnerId && rule.status === "active"
          ? {
              ...rule,
              status: "historical",
              effectiveUntil: rule.effectiveUntil ?? values.effectiveFrom,
            }
          : rule
      );
    }

    const newRule: PartnerCommissionRule = {
      id: `crule-${Date.now()}`,
      partnerId,
      type: values.type,
      value: values.value,
      effectiveFrom: values.effectiveFrom,
      effectiveUntil: values.effectiveUntil || undefined,
      status: values.status,
      createdBy: "Elena Vance",
      createdAt: now,
      notes: values.notes || undefined,
    };

    this.commissionRules.unshift(newRule);
    this.activities.unshift({
      id: `pact-comm-${Date.now()}`,
      partnerId,
      type: "commission",
      title: "New commission rule created",
      description: `${values.type === "percentage" ? `${values.value}%` : `$${values.value}`} effective ${values.effectiveFrom}.`,
      actor: "Elena Vance",
      timestamp: now,
    });

    return structuredClone(newRule);
  }

  async updateCommissionRule(
    partnerId: string,
    ruleId: string,
    values: CommissionRuleFormValues
  ): Promise<PartnerCommissionRule> {
    const index = this.commissionRules.findIndex(
      (r) => r.id === ruleId && r.partnerId === partnerId
    );
    if (index === -1) {
      throw new Error(`Commission rule "${ruleId}" was not found.`);
    }

    const existing = this.commissionRules[index];
    if (existing.status === "historical") {
      throw new Error("Historical commission rules cannot be overwritten.");
    }

    const now = new Date().toISOString();

    if (values.status === "active") {
      this.commissionRules = this.commissionRules.map((rule) =>
        rule.partnerId === partnerId &&
        rule.id !== ruleId &&
        rule.status === "active"
          ? { ...rule, status: "historical" }
          : rule
      );
    }

    const updated: PartnerCommissionRule = {
      ...existing,
      type: values.type,
      value: values.value,
      effectiveFrom: values.effectiveFrom,
      effectiveUntil: values.effectiveUntil || undefined,
      status: values.status,
      notes: values.notes || undefined,
    };
    this.commissionRules[index] = updated;

    this.activities.unshift({
      id: `pact-comm-upd-${Date.now()}`,
      partnerId,
      type: "commission",
      title: "Commission rule updated",
      description: `Updated rule ${ruleId} to ${values.type === "percentage" ? `${values.value}%` : `$${values.value}`}.`,
      actor: "Elena Vance",
      timestamp: now,
    });

    return structuredClone(updated);
  }

  async toggleCommissionRuleStatus(
    partnerId: string,
    ruleId: string,
    nextStatus: "active" | "inactive"
  ): Promise<PartnerCommissionRule> {
    const index = this.commissionRules.findIndex(
      (r) => r.id === ruleId && r.partnerId === partnerId
    );
    if (index === -1) {
      throw new Error(`Commission rule "${ruleId}" was not found.`);
    }

    const existing = this.commissionRules[index];
    if (existing.status === "historical") {
      throw new Error("Historical commission rules cannot be modified.");
    }

    if (nextStatus === "active") {
      this.commissionRules = this.commissionRules.map((rule) =>
        rule.partnerId === partnerId &&
        rule.id !== ruleId &&
        rule.status === "active"
          ? { ...rule, status: "historical" }
          : rule
      );
    }

    const updated: PartnerCommissionRule = {
      ...existing,
      status: nextStatus,
    };
    this.commissionRules[index] = updated;

    return structuredClone(updated);
  }
}

export const partnerService: PartnerService = new MockPartnerService();
