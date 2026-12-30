import "../../../test/test-env.js";
import { after, before, describe, it } from "node:test";
import assert from "node:assert/strict";
import { app } from "../../../app.js";
import { prisma } from "../../../infrastructure/database/prisma.js";
import { ORGANIZATION_ID_HEADER } from "../../../middleware/organization-context.js";
import {
  createMultiTenantFixtures,
  startTestServer,
  type MultiTenantFixture,
} from "../../../test/fixtures/multi-tenant.fixture.js";

describe("Phase 6.7 — Partner KYC Documents & Verification API Tests", () => {
  let fixtures: MultiTenantFixture;
  let apiBase: string;
  let closeServer: () => Promise<void>;

  let partnerA1Id: string;
  let partnerA2Id: string;
  let partnerNoDocsId: string;
  let orgBPartnerId: string;

  before(async () => {
    fixtures = await createMultiTenantFixtures();
    const server = await startTestServer(app);
    apiBase = server.apiBase;
    closeServer = server.close;

    const p1 = await prisma.partner.create({
      data: {
        organizationId: fixtures.orgA.id,
        partnerCode: "PTR-000401",
        partnerType: "BUSINESS",
        businessName: "KYC Verification Partner 1",
        status: "PENDING",
        verificationStatus: "PENDING",
      },
    });
    partnerA1Id = p1.id;

    const p2 = await prisma.partner.create({
      data: {
        organizationId: fixtures.orgA.id,
        partnerCode: "PTR-000402",
        partnerType: "INDIVIDUAL",
        firstName: "Asha",
        lastName: "Verma",
        status: "PENDING",
        verificationStatus: "PENDING",
      },
    });
    partnerA2Id = p2.id;

    const pNoDocs = await prisma.partner.create({
      data: {
        organizationId: fixtures.orgA.id,
        partnerCode: "PTR-000403",
        partnerType: "BUSINESS",
        businessName: "No Docs Partner",
        status: "PENDING",
        verificationStatus: "PENDING",
      },
    });
    partnerNoDocsId = pNoDocs.id;

    const orgB = await prisma.partner.create({
      data: {
        organizationId: fixtures.orgB.id,
        partnerCode: "PTR-000401",
        partnerType: "BUSINESS",
        businessName: "Org B KYC Partner",
        status: "PENDING",
        verificationStatus: "PENDING",
      },
    });
    orgBPartnerId = orgB.id;
  });

  after(async () => {
    await closeServer();
    const orgIds = [fixtures.orgA.id, fixtures.orgB.id];
    await prisma.partnerActivity.deleteMany({
      where: { organizationId: { in: orgIds } },
    });
    await prisma.partnerVerification.deleteMany({
      where: { organizationId: { in: orgIds } },
    });
    await prisma.partnerBankAccount.deleteMany({
      where: { organizationId: { in: orgIds } },
    });
    await prisma.partnerDocument.deleteMany({
      where: { organizationId: { in: orgIds } },
    });
    await prisma.partnerContact.deleteMany({
      where: { organizationId: { in: orgIds } },
    });
    await prisma.partnerAddress.deleteMany({
      where: { organizationId: { in: orgIds } },
    });
    await prisma.partner.deleteMany({
      where: { organizationId: { in: orgIds } },
    });
    await fixtures.cleanup();
  });

  it("manages document metadata, prevents storageKey leakage, enforces MIME/size validation, and archives safely", async () => {
    const updateHeaders = {
      "Content-Type": "application/json",
      Authorization: `Bearer ${fixtures.actors.salesManagerA.accessToken}`,
      [ORGANIZATION_ID_HEADER]: fixtures.orgA.id,
    };
    const readHeaders = {
      Authorization: `Bearer ${fixtures.actors.viewerA.accessToken}`,
      [ORGANIZATION_ID_HEADER]: fixtures.orgA.id,
    };

    // Register document metadata
    const regRes = await fetch(`${apiBase}/partners/${partnerA1Id}/documents`, {
      method: "POST",
      headers: updateHeaders,
      body: JSON.stringify({
        documentType: "BUSINESS_REGISTRATION",
        name: "gst-certificate.pdf",
        mimeType: "application/pdf",
        fileSize: 204800,
      }),
    });
    assert.equal(regRes.status, 201);
    const regBody = (await regRes.json()) as {
      data: Record<string, unknown> & { id: string; name: string };
    };
    assert.equal(regBody.data.name, "gst-certificate.pdf");
    assert.equal("storageKey" in regBody.data, false);

    // Reject unsupported MIME type and oversized file
    assert.equal(
      (
        await fetch(`${apiBase}/partners/${partnerA1Id}/documents`, {
          method: "POST",
          headers: updateHeaders,
          body: JSON.stringify({
            documentType: "OTHER",
            name: "script.exe",
            mimeType: "application/x-msdownload",
            fileSize: 1024,
          }),
        })
      ).status,
      400,
    );
    assert.equal(
      (
        await fetch(`${apiBase}/partners/${partnerA1Id}/documents`, {
          method: "POST",
          headers: updateHeaders,
          body: JSON.stringify({
            documentType: "OTHER",
            name: "huge.pdf",
            mimeType: "application/pdf",
            fileSize: 20 * 1024 * 1024,
          }),
        })
      ).status,
      400,
    );

    // List & get document metadata without storageKey
    const listRes = await fetch(
      `${apiBase}/partners/${partnerA1Id}/documents`,
      { headers: readHeaders },
    );
    assert.equal(listRes.status, 200);
    const listBody = (await listRes.json()) as {
      data: { items: Array<Record<string, unknown>> };
    };
    assert.equal(listBody.data.items.length, 1);
    assert.equal("storageKey" in listBody.data.items[0], false);

    const getRes = await fetch(
      `${apiBase}/partners/${partnerA1Id}/documents/${regBody.data.id}`,
      { headers: readHeaders },
    );
    assert.equal(getRes.status, 200);

    // Update permitted metadata (name), reject arbitrary status manipulation
    const patchRes = await fetch(
      `${apiBase}/partners/${partnerA1Id}/documents/${regBody.data.id}`,
      {
        method: "PATCH",
        headers: updateHeaders,
        body: JSON.stringify({ name: "updated-gst-certificate.pdf" }),
      },
    );
    assert.equal(patchRes.status, 200);

    assert.equal(
      (
        await fetch(
          `${apiBase}/partners/${partnerA1Id}/documents/${regBody.data.id}`,
          {
            method: "PATCH",
            headers: updateHeaders,
            body: JSON.stringify({ verificationStatus: "VERIFIED" }),
          },
        )
      ).status,
      400,
    );

    // Download URL returns 501 (private object storage not configured) after auth/RBAC/ownership checks
    const dlRes = await fetch(
      `${apiBase}/partners/${partnerA1Id}/documents/${regBody.data.id}/download-url`,
      { method: "POST", headers: readHeaders },
    );
    assert.equal(dlRes.status, 501);

    // Register a second doc to archive safely
    const tempDocRes = await fetch(
      `${apiBase}/partners/${partnerA1Id}/documents`,
      {
        method: "POST",
        headers: updateHeaders,
        body: JSON.stringify({
          documentType: "OTHER",
          name: "temp.png",
          mimeType: "image/png",
          fileSize: 1024,
        }),
      },
    );
    const tempDocId = ((await tempDocRes.json()) as { data: { id: string } })
      .data.id;

    const archRes = await fetch(
      `${apiBase}/partners/${partnerA1Id}/documents/${tempDocId}`,
      { method: "DELETE", headers: updateHeaders },
    );
    assert.equal(archRes.status, 200);

    // Archived doc is no longer returned in active list/get, but row still exists in DB
    assert.equal(
      (
        await fetch(
          `${apiBase}/partners/${partnerA1Id}/documents/${tempDocId}`,
          { headers: readHeaders },
        )
      ).status,
      404,
    );
    const dbRow = await prisma.partnerDocument.findUnique({
      where: { id: tempDocId },
    });
    assert.ok(dbRow?.deletedAt);
  });

  it("enforces document review transitions, rejection reasons, and concurrent review safety", async () => {
    const verifyHeaders = {
      "Content-Type": "application/json",
      Authorization: `Bearer ${fixtures.actors.financeManagerA.accessToken}`,
      [ORGANIZATION_ID_HEADER]: fixtures.orgA.id,
    };

    const doc = await prisma.partnerDocument.findFirstOrThrow({
      where: { partnerId: partnerA1Id, deletedAt: null },
    });

    // Cannot jump PENDING -> VERIFIED directly -> 409
    assert.equal(
      (
        await fetch(
          `${apiBase}/partners/${partnerA1Id}/documents/${doc.id}/review`,
          {
            method: "POST",
            headers: verifyHeaders,
            body: JSON.stringify({ status: "VERIFIED" }),
          },
        )
      ).status,
      409,
    );

    // PENDING -> IN_REVIEW
    assert.equal(
      (
        await fetch(
          `${apiBase}/partners/${partnerA1Id}/documents/${doc.id}/review`,
          {
            method: "POST",
            headers: verifyHeaders,
            body: JSON.stringify({ status: "IN_REVIEW" }),
          },
        )
      ).status,
      200,
    );

    // Reject without reason -> 400
    assert.equal(
      (
        await fetch(
          `${apiBase}/partners/${partnerA1Id}/documents/${doc.id}/review`,
          {
            method: "POST",
            headers: verifyHeaders,
            body: JSON.stringify({ status: "REJECTED" }),
          },
        )
      ).status,
      400,
    );

    // Concurrent review: one succeeds (VERIFIED), the other gets 409 conflict
    const [r1, r2] = await Promise.all([
      fetch(`${apiBase}/partners/${partnerA1Id}/documents/${doc.id}/review`, {
        method: "POST",
        headers: verifyHeaders,
        body: JSON.stringify({ status: "VERIFIED" }),
      }),
      fetch(`${apiBase}/partners/${partnerA1Id}/documents/${doc.id}/review`, {
        method: "POST",
        headers: verifyHeaders,
        body: JSON.stringify({
          status: "REJECTED",
          rejectionReason: "Blurry scan",
        }),
      }),
    ]);
    const statuses = [r1.status, r2.status].sort();
    assert.deepEqual(statuses, [200, 409]);
  });

  it("executes full partner verification lifecycle: submit, reject, resubmit, approve, and preserves history", async () => {
    const updateHeaders = {
      "Content-Type": "application/json",
      Authorization: `Bearer ${fixtures.actors.salesManagerA.accessToken}`,
      [ORGANIZATION_ID_HEADER]: fixtures.orgA.id,
    };
    const verifyHeaders = {
      "Content-Type": "application/json",
      Authorization: `Bearer ${fixtures.actors.financeManagerA.accessToken}`,
      [ORGANIZATION_ID_HEADER]: fixtures.orgA.id,
    };
    const readHeaders = {
      Authorization: `Bearer ${fixtures.actors.viewerA.accessToken}`,
      [ORGANIZATION_ID_HEADER]: fixtures.orgA.id,
    };

    // Submit without mandatory docs -> 409
    assert.equal(
      (
        await fetch(`${apiBase}/partners/${partnerNoDocsId}/verification/submit`, {
          method: "POST",
          headers: updateHeaders,
          body: JSON.stringify({}),
        })
      ).status,
      409,
    );

    // Ensure partnerA1Id has a clean VERIFIED mandatory doc regardless of concurrent race outcome above
    await prisma.partnerDocument.updateMany({
      where: { partnerId: partnerA1Id, deletedAt: null },
      data: { verificationStatus: "VERIFIED", rejectionReason: null },
    });

    // Submit partnerA1Id (has verified BUSINESS_REGISTRATION doc)
    const subRes = await fetch(
      `${apiBase}/partners/${partnerA1Id}/verification/submit`,
      {
        method: "POST",
        headers: updateHeaders,
        body: JSON.stringify({ remarks: "Initial KYB submission" }),
      },
    );
    assert.equal(subRes.status, 200);
    assert.equal(
      ((await subRes.json()) as { data: { verificationStatus: string } }).data
        .verificationStatus,
      "IN_REVIEW",
    );

    // Duplicate concurrent submission -> 409
    assert.equal(
      (
        await fetch(`${apiBase}/partners/${partnerA1Id}/verification/submit`, {
          method: "POST",
          headers: updateHeaders,
          body: JSON.stringify({}),
        })
      ).status,
      409,
    );

    // Reject without reason -> 400
    assert.equal(
      (
        await fetch(`${apiBase}/partners/${partnerA1Id}/verification/review`, {
          method: "POST",
          headers: verifyHeaders,
          body: JSON.stringify({ decision: "REJECTED" }),
        })
      ).status,
      400,
    );

    // Reject with reason -> REJECTED
    const rejRes = await fetch(
      `${apiBase}/partners/${partnerA1Id}/verification/review`,
      {
        method: "POST",
        headers: verifyHeaders,
        body: JSON.stringify({
          decision: "REJECTED",
          rejectionReason: "Need signatory proof",
        }),
      },
    );
    assert.equal(rejRes.status, 200);
    assert.equal(
      ((await rejRes.json()) as { data: { verificationStatus: string } }).data
        .verificationStatus,
      "REJECTED",
    );

    // Resubmit -> IN_REVIEW
    const resubRes = await fetch(
      `${apiBase}/partners/${partnerA1Id}/verification/resubmit`,
      {
        method: "POST",
        headers: updateHeaders,
        body: JSON.stringify({ remarks: "Resubmitted with verified docs" }),
      },
    );
    assert.equal(resubRes.status, 200);

    // Approve -> VERIFIED (without auto-activating Partner.status!)
    const appRes = await fetch(
      `${apiBase}/partners/${partnerA1Id}/verification/review`,
      {
        method: "POST",
        headers: verifyHeaders,
        body: JSON.stringify({
          decision: "VERIFIED",
          remarks: "All KYB checks passed",
        }),
      },
    );
    assert.equal(appRes.status, 200);
    const appBody = (await appRes.json()) as {
      data: { verificationStatus: string; history: unknown[] };
    };
    assert.equal(appBody.data.verificationStatus, "VERIFIED");
    assert.equal(appBody.data.history.length, 4);

    // Partner operational status remains PENDING (not auto-activated)
    const partnerRow = await prisma.partner.findUniqueOrThrow({
      where: { id: partnerA1Id },
    });
    assert.equal(partnerRow.status, "PENDING");
    assert.equal(partnerRow.verificationStatus, "VERIFIED");

    // GET /verification returns preserved history
    const getVerif = await fetch(
      `${apiBase}/partners/${partnerA1Id}/verification`,
      { headers: readHeaders },
    );
    assert.equal(getVerif.status, 200);
  });

  it("enforces authentication, permissions (partners.verify / partners.update), and cross-tenant/cross-partner isolation", async () => {
    // 401 unauthenticated
    assert.equal(
      (
        await fetch(`${apiBase}/partners/${partnerA2Id}/verification`, {
          headers: { [ORGANIZATION_ID_HEADER]: fixtures.orgA.id },
        })
      ).status,
      401,
    );

    // VIEWER lacks partners.verify -> 403
    assert.equal(
      (
        await fetch(`${apiBase}/partners/${partnerA2Id}/verification/review`, {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            Authorization: `Bearer ${fixtures.actors.viewerA.accessToken}`,
            [ORGANIZATION_ID_HEADER]: fixtures.orgA.id,
          },
          body: JSON.stringify({ decision: "VERIFIED" }),
        })
      ).status,
      403,
    );

    // FINANCE_EXECUTIVE lacks partners.verify -> 403
    assert.equal(
      (
        await fetch(`${apiBase}/partners/${partnerA2Id}/verification/review`, {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            Authorization: `Bearer ${fixtures.actors.financeExecutiveA.accessToken}`,
            [ORGANIZATION_ID_HEADER]: fixtures.orgA.id,
          },
          body: JSON.stringify({ decision: "VERIFIED" }),
        })
      ).status,
      403,
    );

    // Cross-organization access -> 404
    const orgAHeaders = {
      "Content-Type": "application/json",
      Authorization: `Bearer ${fixtures.actors.ownerA.accessToken}`,
      [ORGANIZATION_ID_HEADER]: fixtures.orgA.id,
    };
    assert.equal(
      (
        await fetch(`${apiBase}/partners/${orgBPartnerId}/documents`, {
          headers: orgAHeaders,
        })
      ).status,
      404,
    );
    assert.equal(
      (
        await fetch(`${apiBase}/partners/${orgBPartnerId}/verification`, {
          headers: orgAHeaders,
        })
      ).status,
      404,
    );

    // Cross-partner document access -> 404
    const docA1 = await prisma.partnerDocument.findFirstOrThrow({
      where: { partnerId: partnerA1Id, deletedAt: null },
    });
    assert.equal(
      (
        await fetch(
          `${apiBase}/partners/${partnerA2Id}/documents/${docA1.id}`,
          { headers: orgAHeaders },
        )
      ).status,
      404,
    );
  });
});
