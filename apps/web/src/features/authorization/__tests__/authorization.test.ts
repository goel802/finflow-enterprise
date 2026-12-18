import { describe, it } from "node:test";
import assert from "node:assert/strict";
import {
  hasAllPermissions,
  hasAnyPermission,
  hasPermission,
  summarizePermissions,
} from "../utils/permissions";
import type { PermissionKey } from "../types/authorization.types";

describe("Authorization permission utilities", () => {
  const sample: PermissionKey[] = [
    "customers.view",
    "customers.create",
    "payouts.view",
    "reports.export",
  ];

  it("checks single permission accurately", () => {
    assert.equal(hasPermission(sample, "customers.view"), true);
    assert.equal(hasPermission(sample, "users.manage"), false);
  });

  it("checks hasAnyPermission and hasAllPermissions", () => {
    assert.equal(
      hasAnyPermission(sample, ["users.manage", "payouts.view"]),
      true,
    );
    assert.equal(
      hasAnyPermission(sample, ["users.manage", "roles.manage"]),
      false,
    );
    assert.equal(
      hasAllPermissions(sample, ["customers.view", "customers.create"]),
      true,
    );
    assert.equal(
      hasAllPermissions(sample, ["customers.view", "payouts.approve"]),
      false,
    );
  });

  it("summarizes granted permissions per module", () => {
    const summary = summarizePermissions(sample);
    assert.equal(summary.totalGranted, 4);
    assert.ok(summary.totalAvailable > 4);
    const customersSummary = summary.modules.find(
      (m) => m.moduleId === "customers",
    );
    assert.equal(customersSummary?.grantedCount, 2);
  });
});
