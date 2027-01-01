import { describe, it } from "node:test";
import assert from "node:assert/strict";
import {
  escapeCsvCell,
  renderReportPdf,
  serializeCsv,
} from "../report-export.service.js";

describe("Phase 11.7 — Report Export CSV & PDF Unit Tests", () => {
  it("neutralizes spreadsheet formula injection and applies RFC 4180 escaping", () => {
    assert.equal(escapeCsvCell("=SUM(A1:A2)"), "'=SUM(A1:A2)");
    assert.equal(escapeCsvCell("+123"), "'+123");
    assert.equal(escapeCsvCell("-100"), "'-100");
    assert.equal(escapeCsvCell("@cmd"), "'@cmd");
    assert.equal(escapeCsvCell('Acme, "Inc."'), '"Acme, ""Inc."""');
    assert.equal(escapeCsvCell("normal"), "normal");

    const buf = serializeCsv(
      ["Name", "Amount"],
      [["=EVIL()", "100.0000"]],
    );
    const text = buf.toString("utf8");
    assert.ok(text.includes("'=EVIL(),100.0000"));
  });

  it("renders valid PDF buffers with %PDF- magic header including empty reports", async () => {
    const pdf = await renderReportPdf({
      title: "Test Report",
      periodLabel: "2026-01-01 to 2026-12-31",
      generatedAt: "2026-12-31T10:00:00.000Z",
      headers: ["Currency", "Amount"],
      rows: [],
    });
    assert.ok(pdf.length > 100);
    assert.equal(pdf.subarray(0, 5).toString("ascii"), "%PDF-");
  });
});
