# Payout Eligibility Business Rules

## 1. Eligibility Criteria
A `PartnerCommission` is eligible for payout when:
1. It belongs to the authenticated `organizationId`.
2. `status === "APPROVED"`.
3. `isPartnerEligibleForPayouts(partner.status, partner.verificationStatus, partner.deletedAt)` returns `true` (`ACTIVE`, `VERIFIED`, not archived).
4. `currency` is in `SUPPORTED_PAYOUT_CURRENCIES` (`INR`, `USD`, `EUR`, `GBP`).
5. No active `PayoutItem` (`isActive: true`) references the commission.
6. `remainingPayableAmount = commissionAmount + approvedAdditions - approvedDeductionsAndReversals - paidAmount > 0`.

## 2. Unresolved Business Decisions
- **Verified Bank Account Gate:** Currently surfaced as a warning in `/eligibility/preview` and `/eligible-commissions/:commissionId` rather than a hard eligibility block, matching `isPartnerEligibleForPayouts`.
