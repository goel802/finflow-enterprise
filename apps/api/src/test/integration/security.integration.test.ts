import "../test-env.js";
import { after, before, describe, it } from "node:test";
import assert from "node:assert/strict";
import { app } from "../../app.js";
import { env } from "../../config/env.js";
import { ORGANIZATION_ID_HEADER } from "../../middleware/organization-context.js";
import {
  createMultiTenantFixtures,
  startTestServer,
  type MultiTenantFixture,
} from "../fixtures/multi-tenant.fixture.js";

const FORBIDDEN_SECRET_KEYS = [
  "passwordHash",
  "refreshTokenHash",
  "invitationTokenHash",
  "tokenHash",
  "JWT_ACCESS_SECRET",
  "DATABASE_URL",
];

function assertNoSensitiveLeakage(payload: unknown, label: string) {
  const serialized = JSON.stringify(payload);
  for (const forbidden of FORBIDDEN_SECRET_KEYS) {
    assert.equal(
      serialized.includes(forbidden),
      false,
      `${label} leaked forbidden key "${forbidden}"`,
    );
  }
  assert.equal(
    serialized.includes(env.JWT_ACCESS_SECRET),
    false,
    `${label} leaked JWT_ACCESS_SECRET value`,
  );
  assert.equal(
    serialized.includes("$argon2id$"),
    false,
    `${label} leaked Argon2id hash`,
  );
}

describe("Phase 4.7 — API Response & Data Leakage Security Tests", () => {
  let fx: MultiTenantFixture;
  let apiBase: string;
  let closeServer: () => Promise<void>;

  before(async () => {
    fx = await createMultiTenantFixtures();
    const srv = await startTestServer(app);
    apiBase = srv.apiBase;
    closeServer = srv.close;
  });

  after(async () => {
    await closeServer();
    await fx.cleanup();
  });

  it("never exposes passwordHash, token hashes, secrets, or internal credentials across API responses", async () => {
    const { ownerA } = fx.actors;
    const headers = {
      "Content-Type": "application/json",
      Authorization: `Bearer ${ownerA.accessToken}`,
      [ORGANIZATION_ID_HEADER]: fx.orgA.id,
    };

    // /auth/login
    const loginRes = await fetch(`${apiBase}/auth/login`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        email: ownerA.email,
        password: ownerA.password,
      }),
    });
    assert.equal(loginRes.status, 200);
    assertNoSensitiveLeakage(await loginRes.json(), "POST /auth/login");

    // /auth/user
    const meRes = await fetch(`${apiBase}/auth/user`, {
      headers: { Authorization: `Bearer ${ownerA.accessToken}` },
    });
    assert.equal(meRes.status, 200);
    assertNoSensitiveLeakage(await meRes.json(), "GET /auth/user");

    // /auth/sessions
    const sessionsRes = await fetch(`${apiBase}/auth/sessions`, {
      headers: { Authorization: `Bearer ${ownerA.accessToken}` },
    });
    assert.equal(sessionsRes.status, 200);
    assertNoSensitiveLeakage(await sessionsRes.json(), "GET /auth/sessions");

    // /organizations/:id/members
    const membersRes = await fetch(
      `${apiBase}/organizations/${fx.orgA.id}/members`,
      { headers },
    );
    assert.equal(membersRes.status, 200);
    assertNoSensitiveLeakage(await membersRes.json(), "GET /members");

    // /organizations/:id/invitations (create & list)
    const invCreateRes = await fetch(
      `${apiBase}/organizations/${fx.orgA.id}/invitations`,
      {
        method: "POST",
        headers,
        body: JSON.stringify({
          email: `leak-check-${fx.runId}@finflow.test`,
          roleIds: [fx.rolesA.VIEWER.id],
        }),
      },
    );
    assert.equal(invCreateRes.status, 201);
    assertNoSensitiveLeakage(await invCreateRes.json(), "POST /invitations");

    const invListRes = await fetch(
      `${apiBase}/organizations/${fx.orgA.id}/invitations`,
      { headers },
    );
    assert.equal(invListRes.status, 200);
    assertNoSensitiveLeakage(await invListRes.json(), "GET /invitations");
  });

  it("uses non-disclosing error responses for cross-tenant and non-existent resources", async () => {
    const { ownerA, ownerB } = fx.actors;

    const nonExistentOrgRes = await fetch(
      `${apiBase}/organizations/nonexistent-org-${fx.runId}`,
      {
        headers: {
          Authorization: `Bearer ${ownerA.accessToken}`,
          [ORGANIZATION_ID_HEADER]: `nonexistent-org-${fx.runId}`,
        },
      },
    );

    const otherTenantOrgRes = await fetch(
      `${apiBase}/organizations/${fx.orgB.id}`,
      {
        headers: {
          Authorization: `Bearer ${ownerA.accessToken}`,
          [ORGANIZATION_ID_HEADER]: fx.orgB.id,
        },
      },
    );

    // Both non-existent and unauthorized tenant return 403 without disclosing existence
    assert.equal(nonExistentOrgRes.status, 403);
    assert.equal(otherTenantOrgRes.status, 403);

    const body1 = (await nonExistentOrgRes.json()) as { message: string };
    const body2 = (await otherTenantOrgRes.json()) as { message: string };
    assert.equal(body1.message, body2.message);

    // Cross-tenant member lookup using Org A context returns 404 (not Org B leak)
    const crossMemberRes = await fetch(
      `${apiBase}/organizations/${fx.orgA.id}/members/${ownerB.membershipId}`,
      {
        headers: {
          Authorization: `Bearer ${ownerA.accessToken}`,
          [ORGANIZATION_ID_HEADER]: fx.orgA.id,
        },
      },
    );
    assert.equal(crossMemberRes.status, 404);
  });
});
