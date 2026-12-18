import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { MockUsersService } from "../services/users.service";
import { inviteUserWizardSchema, updateUserSchema } from "../schemas/users.schema";

describe("Users Service — Lifecycle, Invitations, and Last-Admin Protection", () => {
  it("validates multi-step invite and edit user schemas", () => {
    const badInvite = inviteUserWizardSchema.safeParse({
      firstName: "A",
      lastName: "B",
      email: "not-an-email",
      jobTitle: "",
      department: "",
      location: "",
      roleId: "",
    });
    assert.equal(badInvite.success, false);

    const badEdit = updateUserSchema.safeParse({
      firstName: "Elena",
      lastName: "Vance",
      jobTitle: "VP",
      department: "Executive",
      location: "NYC",
      roleId: "",
      mfaEnabled: true,
    });
    assert.equal(badEdit.success, false);
  });

  it("creates, resends, and revokes simulated invitations cleanly", async () => {
    const service = new MockUsersService();
    const created = await service.createInvitation({
      firstName: "Aarav",
      lastName: "Patel",
      email: "aarav.patel@finflow.io",
      jobTitle: "Billing Specialist",
      department: "Operations",
      location: "Austin, US",
      roleId: "ROLE-OPS",
    });
    assert.equal(created.status, "pending");

    const resent = await service.resendInvitation(created.id);
    assert.equal(resent.status, "pending");

    const revoked = await service.revokeInvitation(created.id);
    assert.equal(revoked.status, "revoked");

    await assert.rejects(() => service.resendInvitation(created.id), /revoked/i);
  });

  it("requires suspension reason and protects the last active admin", async () => {
    const service = new MockUsersService();
    await assert.rejects(
      () => service.updateUserStatus("USR-003", "suspended", " "),
      /reason is required/i,
    );

    // Suspend USR-002 (second Super Admin) succeeds, then suspending USR-001 (last active Super Admin) is blocked
    await service.updateUserStatus("USR-002", "suspended", "Sabbatical");
    await assert.rejects(
      () => service.updateUserStatus("USR-001", "suspended", "Test"),
      /last active administrative user/i,
    );
  });

  it("filters and paginates the 22+ mock users", async () => {
    const service = new MockUsersService();
    const all = await service.listUsers({ page: 1, pageSize: 50 });
    assert.ok(all.total >= 20);

    const suspendedOnly = await service.listUsers({ status: "suspended" });
    assert.ok(suspendedOnly.items.every((u) => u.status === "suspended"));
  });
});
