import type { AllSettingsBundle } from "../types/settings.types";

export const MOCK_SETTINGS_BUNDLE: AllSettingsBundle = {
  organization: {
    tenantId: "TEN-ACME-001",
    organizationName: "Acme Global Corp",
    legalEntityName: "Acme Global Financial Technologies Inc.",
    primaryEmail: "finance-ops@acmeglobal.example",
    supportPhone: "+1 (415) 555-0192",
    headquartersCountry: "United States",
    planName: "Enterprise Scale",
    seatLimit: 50,
    seatsUsed: 22,
  },
  general: {
    defaultLanguage: "en-US",
    timezone: "America/New_York",
    dateFormat: "YYYY-MM-DD",
    defaultPageSize: 10,
  },
  security: {
    enforceMfa: true,
    sessionTimeoutMinutes: 60,
    ssoEnabled: true,
    ssoProviderLabel: "Okta Enterprise SAML 2.0",
    ssoDomain: "acmeglobal.example",
    ipAllowlistEnabled: false,
    ipAllowlistCidr: "198.51.100.0/24",
  },
  notifications: {
    payoutApprovalAlerts: true,
    failedPaymentAlerts: true,
    invoiceOverdueAlerts: true,
    roleChangeAlerts: true,
    weeklyExecutiveDigest: true,
    digestRecipientEmail: "exec-finance@acmeglobal.example",
  },
  financial: {
    defaultCurrency: "USD",
    fiscalYearStartMonth: "January",
    defaultInvoiceTermsDays: 30,
    dualPayoutApprovalRequired: true,
    payoutApprovalThresholdUsd: 25000,
    webhookEndpointUrl: "https://webhooks.acmeglobal.example/finflow-events",
    maskedWebhookSecret: "whsec_demo_••••••••••••8f2a",
  },
};
