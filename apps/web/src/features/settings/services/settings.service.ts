import { auditLogsService } from "@/features/audit-logs/services/audit-logs.service";
import { MOCK_SETTINGS_BUNDLE } from "../data/settings.mock";
import type {
  FinancialPreferencesValues,
  GeneralPreferencesValues,
  NotificationPreferencesValues,
  OrganizationProfileValues,
  SecuritySettingsValues,
} from "../schemas/settings.schema";
import type { AllSettingsBundle } from "../types/settings.types";

export interface SettingsService {
  getSettings(): Promise<AllSettingsBundle>;
  updateOrganizationProfile(
    values: OrganizationProfileValues,
  ): Promise<AllSettingsBundle>;
  updateGeneralPreferences(
    values: GeneralPreferencesValues,
  ): Promise<AllSettingsBundle>;
  updateSecuritySettings(
    values: SecuritySettingsValues,
  ): Promise<AllSettingsBundle>;
  updateNotificationPreferences(
    values: NotificationPreferencesValues,
  ): Promise<AllSettingsBundle>;
  updateFinancialPreferences(
    values: FinancialPreferencesValues,
  ): Promise<AllSettingsBundle>;
}

class MockSettingsService implements SettingsService {
  private bundle: AllSettingsBundle = structuredClone(MOCK_SETTINGS_BUNDLE);

  async getSettings(): Promise<AllSettingsBundle> {
    return structuredClone(this.bundle);
  }

  async updateOrganizationProfile(
    values: OrganizationProfileValues,
  ): Promise<AllSettingsBundle> {
    this.bundle.organization = {
      ...this.bundle.organization,
      ...values,
    };
    auditLogsService.recordSimulatedEvent({
      actorId: "USR-001",
      actorName: "Elena Vance",
      actorEmail: "elena.vance@finflow.io",
      category: "settings",
      action: "settings.organization.updated",
      targetType: "Settings",
      targetId: "SET-ORG",
      targetLabel: "Organization Profile",
      summary: `Updated organization profile for ${values.organizationName} (simulated).`,
      metadata: { organizationName: values.organizationName },
    });
    return structuredClone(this.bundle);
  }

  async updateGeneralPreferences(
    values: GeneralPreferencesValues,
  ): Promise<AllSettingsBundle> {
    this.bundle.general = {
      ...values,
      defaultPageSize: values.defaultPageSize as 10 | 25 | 50,
    };
    auditLogsService.recordSimulatedEvent({
      actorId: "USR-001",
      actorName: "Elena Vance",
      actorEmail: "elena.vance@finflow.io",
      category: "settings",
      action: "settings.general.updated",
      targetType: "Settings",
      targetId: "SET-GENERAL",
      targetLabel: "General Preferences",
      summary: `Updated timezone to ${values.timezone} and date format to ${values.dateFormat} (simulated).`,
      metadata: { timezone: values.timezone },
    });
    return structuredClone(this.bundle);
  }

  async updateSecuritySettings(
    values: SecuritySettingsValues,
  ): Promise<AllSettingsBundle> {
    this.bundle.security = { ...values };
    auditLogsService.recordSimulatedEvent({
      actorId: "USR-001",
      actorName: "Elena Vance",
      actorEmail: "elena.vance@finflow.io",
      category: "security",
      action: "settings.security.updated",
      targetType: "Settings",
      targetId: "SET-SECURITY",
      targetLabel: "Security Settings",
      summary: `Updated simulated security policy (MFA: ${values.enforceMfa}, Timeout: ${values.sessionTimeoutMinutes}m).`,
      metadata: {
        enforceMfa: String(values.enforceMfa),
        ssoEnabled: String(values.ssoEnabled),
      },
    });
    return structuredClone(this.bundle);
  }

  async updateNotificationPreferences(
    values: NotificationPreferencesValues,
  ): Promise<AllSettingsBundle> {
    this.bundle.notifications = { ...values };
    auditLogsService.recordSimulatedEvent({
      actorId: "USR-001",
      actorName: "Elena Vance",
      actorEmail: "elena.vance@finflow.io",
      category: "settings",
      action: "settings.notifications.updated",
      targetType: "Settings",
      targetId: "SET-NOTIFICATIONS",
      targetLabel: "Notification Preferences",
      summary: `Updated simulated notification preferences (Digest: ${values.digestRecipientEmail}).`,
      metadata: {
        weeklyExecutiveDigest: String(values.weeklyExecutiveDigest),
      },
    });
    return structuredClone(this.bundle);
  }

  async updateFinancialPreferences(
    values: FinancialPreferencesValues,
  ): Promise<AllSettingsBundle> {
    this.bundle.financial = {
      ...this.bundle.financial,
      ...values,
    };
    auditLogsService.recordSimulatedEvent({
      actorId: "USR-001",
      actorName: "Elena Vance",
      actorEmail: "elena.vance@finflow.io",
      category: "settings",
      action: "settings.financial.updated",
      targetType: "Settings",
      targetId: "SET-FINANCIAL",
      targetLabel: "Financial Preferences",
      summary: `Updated financial preferences (${values.defaultCurrency}, Net ${values.defaultInvoiceTermsDays}, Dual Approval: ${values.dualPayoutApprovalRequired}, simulated).`,
      metadata: {
        defaultCurrency: values.defaultCurrency,
      },
    });
    return structuredClone(this.bundle);
  }
}

export const settingsService = new MockSettingsService();
export { MockSettingsService };
