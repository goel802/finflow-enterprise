import { describe, it } from "node:test";
import assert from "node:assert/strict";
import {
  commissionRuleFormSchema,
  partnerOnboardingSchema,
  type PartnerOnboardingFormValues,
} from "../schemas/partner.schema";
import { MockPartnerService } from "../services/partner.service";
import {
  calculateCommissionPreview,
  maskAccountNumber,
} from "../utils/partner.utils";

const VALID_ONBOARDING: PartnerOnboardingFormValues = {
  firstName: "Jordan",
  lastName: "Mercer",
  email: "jmercer@partnerdemo.example.com",
  phone: "+1 (312) 555-0194",
  alternatePhone: "",
  companyName: "Mercer Channel Advisors",
  partnerType: "channel",
  businessType: "llc",
  registrationNumber: "REG-DEMO-901",
  taxId: "TIN-DEMO-901",
  website: "https://partnerdemo.example.com",
  addressLine1: "200 W Madison St",
  city: "Chicago",
  state: "IL",
  postalCode: "60606",
  country: "United States",
  accountHolderName: "Mercer Channel Advisors",
  bankName: "First Demo Bank",
  accountNumber: "DEMO00008492",
  ifscCode: "DEMO0001042",
  accountType: "corporate_treasury",
  commissionType: "percentage",
  commissionValue: 12,
  effectiveFrom: "2026-12-01",
  effectiveUntil: "",
  commissionStatus: "active",
  businessRegistrationDoc: "Reg_Demo.pdf",
  taxCertificateDoc: "Tax_Demo.pdf",
  identityProofDoc: "Id_Demo.pdf",
  addressProofDoc: "Addr_Demo.pdf",
  bankVerificationDoc: "Bank_Demo.pdf",
};

describe("Banking masking & commission preview utilities", () => {
  it("masks bank account numbers to show only last 4 characters", () => {
    const result = maskAccountNumber("DEMO00008492");
    assert.equal(result.last4, "8492");
    assert.equal(result.masked, "•••• •••• 8492");
    assert.equal(result.masked.includes("DEMO0000"), false);
  });

  it("calculates percentage and fixed commission previews accurately", () => {
    assert.equal(calculateCommissionPreview(25000, "percentage", 12), 3000);
    assert.equal(calculateCommissionPreview(25000, "fixed", 750), 750);
  });
});

describe("Partner Zod schemas", () => {
  it("validates a complete onboarding payload", () => {
    const result = partnerOnboardingSchema.safeParse(VALID_ONBOARDING);
    assert.equal(result.success, true);
  });

  it("rejects percentage commission greater than 100%", () => {
    const result = commissionRuleFormSchema.safeParse({
      type: "percentage",
      value: 120,
      effectiveFrom: "2026-12-01",
      status: "active",
    });
    assert.equal(result.success, false);
  });
});

describe("MockPartnerService search, filters, verification, and commissions", () => {
  it("filters by search, verificationStatus, operationalStatus, and partnerType", async () => {
    const service = new MockPartnerService();
    const all = await service.listPartners({ pageSize: 50 });
    assert.ok(all.total >= 20);

    const strategicApproved = await service.listPartners({
      partnerType: "strategic",
      verificationStatus: "approved",
      operationalStatus: "active",
      pageSize: 50,
    });
    assert.ok(strategicApproved.items.length > 0);
    for (const p of strategicApproved.items) {
      assert.equal(p.partnerType, "strategic");
      assert.equal(p.verificationStatus, "approved");
      assert.equal(p.operationalStatus, "active");
    }

    const searchResult = await service.listPartners({ search: "Vanguard" });
    assert.equal(searchResult.items[0]?.id, "PRT-2001");
  });

  it("requires reasons for rejection/info requests and never auto-approves", async () => {
    const service = new MockPartnerService();
    const onboarded = await service.onboardPartner(VALID_ONBOARDING);

    assert.equal(onboarded.verificationStatus, "pending_review");
    assert.equal(onboarded.operationalStatus, "inactive");
    assert.equal(onboarded.banking.maskedAccountNumber, "•••• •••• 8492");

    await assert.rejects(
      () => service.updateVerificationStatus(onboarded.id, "rejected", ""),
      /reason is required/i
    );

    await assert.rejects(
      () => service.updateOperationalStatus(onboarded.id, "suspended", ""),
      /reason is required/i
    );

    const approved = await service.updateVerificationStatus(
      onboarded.id,
      "approved",
      "KYB checks passed."
    );
    assert.equal(approved.verificationStatus, "approved");
  });

  it("preserves historical commission rules when activating a new rule", async () => {
    const service = new MockPartnerService();
    await service.createCommissionRule("PRT-2001", {
      type: "fixed",
      value: 1500,
      effectiveFrom: "2027-01-01",
      effectiveUntil: "",
      status: "active",
      notes: "Q1 flat fee override",
    });

    const detail = await service.getPartnerById("PRT-2001");
    const activeRules = detail.commissionRules.filter(
      (r) => r.status === "active"
    );
    const historicalRules = detail.commissionRules.filter(
      (r) => r.status === "historical"
    );

    assert.equal(activeRules.length, 1);
    assert.equal(activeRules[0]?.type, "fixed");
    assert.ok(historicalRules.length >= 2);
  });
});
