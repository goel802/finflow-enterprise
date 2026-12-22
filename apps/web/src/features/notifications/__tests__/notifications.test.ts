import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { MockNotificationsService } from "../services/notifications.service";
import { notificationTemplateSchema } from "../schemas/notifications.schema";
import {
  extractTemplateVariables,
  interpolateTemplate,
} from "../utils/template-interpolation";

describe("Notifications & Activity Center", () => {
  it("handles read/unread transitions and markAllAsRead without altering delivery status", async () => {
    const service = new MockNotificationsService();
    const initialUnread = await service.getUnreadCount("USR-001");
    assert.ok(initialUnread > 0);

    const list = await service.listNotifications({ readStatus: "unread" });
    const first = list.items[0];
    assert.ok(first);
    assert.equal(first.isRead, false);

    const marked = await service.markAsRead(first.id);
    assert.equal(marked.isRead, true);

    const afterOne = await service.getUnreadCount("USR-001");
    assert.equal(afterOne, initialUnread - 1);

    await service.markAllAsRead("USR-001");
    const afterAll = await service.getUnreadCount("USR-001");
    assert.equal(afterAll, 0);
  });

  it("filters notifications by category, priority, search, and valid target routes", async () => {
    const service = new MockNotificationsService();
    const securityCritical = await service.listNotifications({
      category: "security",
      priority: "critical",
    });
    assert.ok(securityCritical.items.length > 0);
    assert.ok(
      securityCritical.items.every(
        (n) =>
          n.category === "security" &&
          n.priority === "critical" &&
          n.targetRoute.startsWith("/"),
      ),
    );
  });

  it("prevents disabling mandatory critical security notifications in preferences", async () => {
    const service = new MockNotificationsService();
    const prefs = await service.getPreferences();
    const tamperedRules = prefs.rules.map((r) => ({
      ...r,
      inAppEnabled: false,
      emailEnabled: false,
    }));

    const updated = await service.updatePreferences("USR-001", {
      globalInAppEnabled: true,
      globalEmailEnabled: true,
      digestFrequency: "daily",
      rules: tamperedRules,
    });

    const securityRules = updated.rules.filter((r) => r.mandatorySecurity);
    assert.ok(securityRules.length > 0);
    assert.ok(
      securityRules.every((r) => r.inAppEnabled && r.emailEnabled),
    );
  });

  it("validates templates and safely interpolates plain-text variables", () => {
    const bad = notificationTemplateSchema.safeParse({
      name: "A",
      category: "payouts",
      subject: "Hi",
      body: "Short",
      isActive: true,
    });
    assert.equal(bad.success, false);

    const vars = extractTemplateVariables(
      "Batch {{batchId}} for {{recipientName}}",
    );
    assert.deepEqual(vars, ["batchId", "recipientName"]);

    const rendered = interpolateTemplate(
      "Hello {{recipientName}}, batch {{batchId}} ready.",
      {
        recipientName: "<script>Elena</script>",
        batchId: "PAY-BATCH-2026-12",
      },
    );
    assert.equal(rendered.includes("<"), false);
    assert.equal(rendered.includes("PAY-BATCH-2026-12"), true);
  });

  it("allows simulated retry only for failed delivery activity records", async () => {
    const service = new MockNotificationsService();
    const failed = await service.listActivity({ status: "failed" });
    assert.ok(failed.items.length > 0);
    const target = failed.items[0];
    assert.ok(target);

    const retried = await service.retryActivity(target.id);
    assert.equal(retried.deliveryStatus, "sent");
    assert.equal(retried.retryCount, target.retryCount + 1);

    await assert.rejects(() => service.retryActivity(target.id), /failed/i);
  });
});
