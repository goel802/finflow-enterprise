# Partner Analytics Metric Catalogue (Phase 11.4)

- Uses real `Partner` columns (`status`, `verificationStatus`, `onboardingDate`, `createdAt`). `REJECTED` is tracked on `PartnerVerificationState`, not `PartnerStatus`.
- `averageApprovalProcessingHours` is intentionally returned as `null` because dedicated approval/activation timestamp columns do not exist on `Partner`.
- Monetary rankings (`commissionEarned`, `commissionApproved`, `commissionPaid`, `successfulPayoutAmount`) strictly require an explicit `currency` parameter to prevent cross-currency ranking.
- Commission and payout totals are aggregated separately and never equated or joined flat.
