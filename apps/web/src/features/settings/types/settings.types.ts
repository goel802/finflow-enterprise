export interface OrganizationProfileSettings {
  tenantId: string;
  organizationName: string;
  legalEntityName: string;
  primaryEmail: string;
  supportPhone: string;
  headquartersCountry: string;
  planName: string;
  seatLimit: number;
  seatsUsed: number;
}

export interface GeneralPreferencesSettings {
  defaultLanguage: "en-US" | "en-GB" | "de-DE";
  timezone: string;
  dateFormat: "YYYY-MM-DD" | "MM/DD/YYYY" | "DD/MM/YYYY";
  defaultPageSize: 10 | 25 | 50;
}

export interface SecuritySettings {
  enforceMfa: boolean;
  sessionTimeoutMinutes: number;
  ssoEnabled: boolean;
  ssoProviderLabel: string;
  ssoDomain: string;
  ipAllowlistEnabled: boolean;
  ipAllowlistCidr: string;
}

export interface NotificationPreferencesSettings {
  payoutApprovalAlerts: boolean;
  failedPaymentAlerts: boolean;
  invoiceOverdueAlerts: boolean;
  roleChangeAlerts: boolean;
  weeklyExecutiveDigest: boolean;
  digestRecipientEmail: string;
}

export interface FinancialPreferencesSettings {
  defaultCurrency: "USD" | "EUR" | "GBP";
  fiscalYearStartMonth: string;
  defaultInvoiceTermsDays: number;
  dualPayoutApprovalRequired: boolean;
  payoutApprovalThresholdUsd: number;
  webhookEndpointUrl: string;
  maskedWebhookSecret: string;
}

export interface AllSettingsBundle {
  organization: OrganizationProfileSettings;
  general: GeneralPreferencesSettings;
  security: SecuritySettings;
  notifications: NotificationPreferencesSettings;
  financial: FinancialPreferencesSettings;
}
