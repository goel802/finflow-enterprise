import "../test-env.js";
import { after, before, describe, it } from "node:test";
import assert from "node:assert/strict";
import { app } from "../../app.js";
import { ORGANIZATION_ID_HEADER } from "../../middleware/organization-context.js";
import {
  createMultiTenantFixtures,
  startTestServer,
  type MultiTenantFixture,
} from "../fixtures/multi-tenant.fixture.js";

describe("Phase 11.7 — Report Export API (POST /api/v1/reports/exports)", () => {
  let fixtures: MultiTenantFixture;
  let apiBase: string;
  let closeServer: () => Promise<void>;

  before(async () => {
    fixtures = await createMultiTenantFixtures();
    const server = await startTestServer(app);
    apiBase = server.apiBase;
    closeServer = server.close;
  });

  after(async () => {
    await closeServer();
    await fixtures.cleanup();
  });

  it("exports CSV and PDF with secure headers, rejects unsupported XLSX, and enforces RBAC", async () => {
    const post = async (
      body: unknown,
      options?: { token?: string; orgId?: string },
    ) => {
      const headers: Record<string, string> = {
        "content-type": "application/json",
      };
      if (options?.token) headers.authorization = `Bearer ${options.token}`;
      if (options?.orgId) headers[ORGANIZATION_ID_HEADER] = options.orgId;
      return fetch(`${apiBase}/reports/exports`, {
        method: "POST",
        headers,
        body: JSON.stringify(body),
      });
    };

    const ownerAuth = {
      token: fixtures.actors.ownerA.accessToken,
      orgId: fixtures.orgA.id,
    };

    // CSV export
    const csvRes = await post(
      {
        reportType: "COLLECTIONS",
        format: "CSV",
        filters: { startDate: "2026-01-01", endDate: "2026-12-31" },
      },
      ownerAuth,
    );
    assert.equal(csvRes.status, 200);
    assert.match(csvRes.headers.get("content-type") ?? "", /text\/csv/);
    assert.equal(csvRes.headers.get("x-content-type-options"), "nosniff");
    assert.ok(csvRes.headers.get("x-report-checksum"));
    const csvText = await csvRes.text();
    assert.ok(csvText.includes("Gross Collections"));

    // PDF export
    const pdfRes = await post(
      {
        reportType: "INVOICE_FINANCIAL",
        format: "PDF",
        filters: { startDate: "2026-01-01", endDate: "2026-12-31" },
      },
      ownerAuth,
    );
    assert.equal(pdfRes.status, 200);
    assert.equal(pdfRes.headers.get("content-type"), "application/pdf");
    const pdfBuf = Buffer.from(await pdfRes.arrayBuffer());
    assert.equal(pdfBuf.subarray(0, 5).toString("ascii"), "%PDF-");

    // XLSX rejected (exceljs not installed)
    const xlsxRes = await post(
      { reportType: "INVOICE_FINANCIAL", format: "XLSX" },
      ownerAuth,
    );
    assert.equal(xlsxRes.status, 400);

    // Unauthenticated -> 401
    const unauthRes = await post({ reportType: "DASHBOARD", format: "CSV" });
    assert.equal(unauthRes.status, 401);

    // Viewer lacks reports.export -> 403
    const viewerRes = await post(
      { reportType: "DASHBOARD", format: "CSV" },
      {
        token: fixtures.actors.viewerA.accessToken,
        orgId: fixtures.orgA.id,
      },
    );
    assert.equal(viewerRes.status, 403);
  });
});
