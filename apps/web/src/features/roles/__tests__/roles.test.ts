import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { MockRolesService } from "../services/roles.service";

describe("Roles Service — RBAC Governance & Protection Rules", () => {
  it("prevents deletion of built-in system roles", async () => {
    const service = new MockRolesService();
    await assert.rejects(
      () => service.deleteRole("ROLE-SUPER-ADMIN"),
      /system roles cannot be deleted/i,
    );
  });

  it("prevents deletion of custom roles that still have assigned users", async () => {
    const service = new MockRolesService();
    await assert.rejects(
      () => service.deleteRole("ROLE-PARTNER-LEAD"),
      /still assigned/i,
    );
  });

  it("duplicates a role into a deletable custom role with zero assigned users", async () => {
    const service = new MockRolesService();
    const copy = await service.duplicateRole("ROLE-FIN-MGR");
    assert.equal(copy.isSystemRole, false);
    assert.equal(copy.assignedUserIds.length, 0);
    assert.ok(copy.permissions.includes("payouts.approve"));

    await service.deleteRole(copy.id);
    const found = await service.getRoleById(copy.id);
    assert.equal(found, null);
  });

  it("prevents removing admin permissions from the last active administrative role", async () => {
    const service = new MockRolesService();
    const superAdmin = await service.getRoleById("ROLE-SUPER-ADMIN");
    assert.ok(superAdmin);

    await assert.rejects(
      () =>
        service.updateRole("ROLE-SUPER-ADMIN", {
          name: superAdmin.name,
          description: superAdmin.description,
          permissions: ["customers.view"],
        }),
      /last active administrative role/i,
    );
  });
});
