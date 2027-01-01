import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { Prisma } from "../../../generated/prisma/client.js";
import {
  bucketDate,
  computeDecimalComparison,
  resolveComparisonPeriod,
  resolveReportingDateRange,
} from "../reporting-filters.js";

const Decimal = Prisma.Decimal;

describe("Phase 11.5 — Reporting Filters, Presets, Comparisons & Time Bucketing", () => {
  const ref = new Date("2026-12-16T10:30:00.000Z"); // Wednesday

  it("resolves all date presets deterministically in UTC", () => {
    assert.deepEqual(
      (() => {
        const r = resolveReportingDateRange({ preset: "today" }, ref);
        return [r.startDate, r.endDate];
      })(),
      ["2026-12-16", "2026-12-16"],
    );

    assert.deepEqual(
      (() => {
        const r = resolveReportingDateRange({ preset: "yesterday" }, ref);
        return [r.startDate, r.endDate];
      })(),
      ["2026-12-15", "2026-12-15"],
    );

    assert.deepEqual(
      (() => {
        const r = resolveReportingDateRange({ preset: "this_week" }, ref);
        return [r.startDate, r.endDate];
      })(),
      ["2026-12-14", "2026-12-20"],
    );

    assert.deepEqual(
      (() => {
        const r = resolveReportingDateRange({ preset: "last_week" }, ref);
        return [r.startDate, r.endDate];
      })(),
      ["2026-12-07", "2026-12-13"],
    );

    assert.deepEqual(
      (() => {
        const r = resolveReportingDateRange({ preset: "this_month" }, ref);
        return [r.startDate, r.endDate];
      })(),
      ["2026-12-01", "2026-12-31"],
    );

    assert.deepEqual(
      (() => {
        const r = resolveReportingDateRange({ preset: "last_month" }, ref);
        return [r.startDate, r.endDate];
      })(),
      ["2026-11-01", "2026-11-30"],
    );

    assert.deepEqual(
      (() => {
        const r = resolveReportingDateRange({ preset: "this_quarter" }, ref);
        return [r.startDate, r.endDate];
      })(),
      ["2026-10-01", "2026-12-31"],
    );

    assert.deepEqual(
      (() => {
        const r = resolveReportingDateRange({ preset: "last_quarter" }, ref);
        return [r.startDate, r.endDate];
      })(),
      ["2026-07-01", "2026-09-30"],
    );

    assert.deepEqual(
      (() => {
        const r = resolveReportingDateRange({ preset: "this_year" }, ref);
        return [r.startDate, r.endDate];
      })(),
      ["2026-01-01", "2026-12-31"],
    );

    assert.deepEqual(
      (() => {
        const r = resolveReportingDateRange({ preset: "last_year" }, ref);
        return [r.startDate, r.endDate];
      })(),
      ["2025-01-01", "2025-12-31"],
    );
  });

  it("handles comparison periods including leap years and month-end clamping", () => {
    const leap = resolveReportingDateRange({
      preset: "custom",
      startDate: "2024-02-01",
      endDate: "2024-02-29",
    });

    const prevPeriod = resolveComparisonPeriod(leap, "previous_period");
    assert.equal(prevPeriod.startDate, "2024-01-03");
    assert.equal(prevPeriod.endDate, "2024-01-31");

    const prevYear = resolveComparisonPeriod(leap, "previous_year");
    assert.equal(prevYear.startDate, "2023-02-01");
    assert.equal(prevYear.endDate, "2023-02-28");

    const prevMonth = resolveComparisonPeriod(leap, "previous_month");
    assert.equal(prevMonth.startDate, "2024-01-01");
    assert.equal(prevMonth.endDate, "2024-01-29");

    const custom = resolveComparisonPeriod(leap, "custom_comparison", {
      startDate: "2023-12-01",
      endDate: "2023-12-29",
    });
    assert.equal(custom.startDate, "2023-12-01");
    assert.equal(custom.endDate, "2023-12-29");
  });

  it("computes decimal-safe comparison metrics without divide-by-zero", () => {
    const curr = { startDate: "2026-12-01", endDate: "2026-12-31" };
    const prev = { startDate: "2026-11-01", endDate: "2026-11-30" };

    const up = computeDecimalComparison(
      curr,
      prev,
      new Decimal("150000"),
      new Decimal("120000"),
    );
    assert.equal(up.absoluteChange, "30000.0000");
    assert.equal(up.percentageChange, "25.00");
    assert.equal(up.direction, "up");

    const down = computeDecimalComparison(
      curr,
      prev,
      new Decimal("80"),
      new Decimal("100"),
    );
    assert.equal(down.absoluteChange, "-20.0000");
    assert.equal(down.percentageChange, "-20.00");
    assert.equal(down.direction, "down");

    const flat = computeDecimalComparison(
      curr,
      prev,
      new Decimal("50"),
      new Decimal("50"),
    );
    assert.equal(flat.percentageChange, "0.00");
    assert.equal(flat.direction, "flat");

    const zeroPrev = computeDecimalComparison(
      curr,
      prev,
      new Decimal("100"),
      new Decimal("0"),
    );
    assert.equal(zeroPrev.absoluteChange, "100.0000");
    assert.equal(zeroPrev.percentageChange, null);
    assert.equal(zeroPrev.direction, "up");
  });

  it("buckets dates deterministically across day, week, month, quarter, and year", () => {
    const d = new Date("2026-12-16T15:00:00.000Z");
    assert.equal(bucketDate(d, "day"), "2026-12-16");
    assert.equal(bucketDate(d, "week"), "2026-W51");
    assert.equal(bucketDate(d, "month"), "2026-12");
    assert.equal(bucketDate(d, "quarter"), "2026-Q4");
    assert.equal(bucketDate(d, "year"), "2026");
  });
});
