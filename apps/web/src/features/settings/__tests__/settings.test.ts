import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { MockAuditLogsService } from "@/features/audit-logs/services/audit-logs.service";
import {
  financialPreferencesSchema,
  securitySettingsSchema,
} from "../schemas/settings.schema";

describe("Settings Validation & Read-Only Audit Logs", () => {
  it("validates security and financial settings schemas", () => {
    const badSecurity = securitySettingsSchema.safeParse({
      enforceMfa: true,
      sessionTimeoutMinutes: 5,
      ssoEnabled: false,
      ssoProviderLabel: "",
      ssoDomain: "",
      ipAllowlistEnabled: false,
      ipAllowlistCidr: "",
    });
    assert.equal(badSecurity.success, false);

    const badFinancial = financialPreferencesSchema.safeParse({
      defaultCurrency: "USD",
      fiscalYearStartMonth: "January",
      defaultInvoiceTermsDays: 0,
      dualPayoutApprovalRequired: true,
      payoutApprovalThresholdUsd: -10,
      webhookEndpointUrl: "not-a-url",
    });
    assert.equal(badFinancial.success, false);
  });

  it("filters audit logs by category and date range", async () => {
    const audit = new MockAuditLogsService();
    const roleLogs = await audit.listAuditLogs({ category: "role" });
    assert.ok(roleLogs.items.length > 0);
    assert.ok(roleLogs.items.every((e) => e.category === "role"));

    const ranged = await audit.listAuditLogs({
      dateFrom: "2026-12-16",
      dateTo: "2026-12-18",
    });
    assert.ok(
      ranged.items.every(
        (e) =>
          e.timestamp.slice(0, 10) >= "2026-12-16" &&
          e.timestamp.slice(0, 10) <= "2026-12-18",
      ),
    );
  });
});
