import { z } from "zod";
import { Prisma } from "../../generated/prisma/client.js";

const Decimal = Prisma.Decimal;
const ZERO = new Decimal(0);

export const ISO_DATE_REGEX = /^\d{4}-\d{2}-\d{2}$/;

export const reportingDatePresetSchema = z.enum([
  "today",
  "yesterday",
  "this_week",
  "last_week",
  "this_month",
  "last_month",
  "this_quarter",
  "last_quarter",
  "this_year",
  "last_year",
  "custom",
]);

export const reportingComparisonTypeSchema = z.enum([
  "previous_period",
  "previous_month",
  "previous_quarter",
  "previous_year",
  "custom_comparison",
]);

export const reportingTimeGroupingSchema = z.enum([
  "day",
  "week",
  "month",
  "quarter",
  "year",
]);

export const isoDateParamSchema = z
  .string()
  .trim()
  .regex(ISO_DATE_REGEX, "Date must be in YYYY-MM-DD format")
  .refine((val) => !Number.isNaN(Date.parse(`${val}T00:00:00.000Z`)), {
    message: "Invalid calendar date",
  });

export const currencyCodeSchema = z
  .string()
  .trim()
  .toUpperCase()
  .regex(/^[A-Z]{3}$/, "Currency must be a 3-letter ISO-4217 code");

export type ReportingDatePreset = z.infer<typeof reportingDatePresetSchema>;
export type ReportingComparisonType = z.infer<
  typeof reportingComparisonTypeSchema
>;
export type ReportingTimeGrouping = z.infer<typeof reportingTimeGroupingSchema>;

export interface ResolvedDateRange {
  startDate: string;
  endDate: string;
  fromDate: Date;
  toDate: Date;
  timezone: string;
}

export interface ComparisonResult {
  currentPeriod: { startDate: string; endDate: string };
  previousPeriod: { startDate: string; endDate: string };
  currentValue: string;
  previousValue: string;
  absoluteChange: string;
  percentageChange: string | null;
  direction: "up" | "down" | "flat";
}

function toIsoDate(d: Date): string {
  return d.toISOString().slice(0, 10);
}

function startOfUtcDay(d: Date): Date {
  return new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate()));
}

function addUtcDays(d: Date, days: number): Date {
  return new Date(d.getTime() + days * 24 * 60 * 60 * 1000);
}

function lastDayOfUtcMonth(year: number, month0: number): number {
  return new Date(Date.UTC(year, month0 + 1, 0)).getUTCDate();
}

function shiftUtcMonthsClamped(d: Date, deltaMonths: number): Date {
  const totalMonths = d.getUTCFullYear() * 12 + d.getUTCMonth() + deltaMonths;
  const targetYear = Math.floor(totalMonths / 12);
  const targetMonth = ((totalMonths % 12) + 12) % 12;
  const maxDay = lastDayOfUtcMonth(targetYear, targetMonth);
  const targetDay = Math.min(d.getUTCDate(), maxDay);
  return new Date(Date.UTC(targetYear, targetMonth, targetDay));
}

function buildRange(
  start: Date,
  end: Date,
  timezone = "UTC",
): ResolvedDateRange {
  const startDate = toIsoDate(start);
  const endDate = toIsoDate(end);
  return {
    startDate,
    endDate,
    fromDate: new Date(`${startDate}T00:00:00.000Z`),
    toDate: new Date(`${endDate}T23:59:59.999Z`),
    timezone,
  };
}

/**
 * Deterministic UTC date-range resolver supporting presets and explicit custom ranges.
 */
export function resolveReportingDateRange(
  input: {
    preset?: ReportingDatePreset;
    startDate?: string;
    endDate?: string;
    timezone?: string;
  },
  referenceNow: Date = new Date(),
): ResolvedDateRange {
  const tz = input.timezone ?? "UTC";
  const today = startOfUtcDay(referenceNow);

  if (input.preset && input.preset !== "custom") {
    const y = today.getUTCFullYear();
    const m = today.getUTCMonth();

    switch (input.preset) {
      case "today":
        return buildRange(today, today, tz);
      case "yesterday": {
        const yday = addUtcDays(today, -1);
        return buildRange(yday, yday, tz);
      }
      case "this_week": {
        // ISO week: Monday = 1 .. Sunday = 7
        const dow = today.getUTCDay() || 7;
        const mon = addUtcDays(today, -(dow - 1));
        const sun = addUtcDays(mon, 6);
        return buildRange(mon, sun, tz);
      }
      case "last_week": {
        const dow = today.getUTCDay() || 7;
        const thisMon = addUtcDays(today, -(dow - 1));
        const lastMon = addUtcDays(thisMon, -7);
        const lastSun = addUtcDays(thisMon, -1);
        return buildRange(lastMon, lastSun, tz);
      }
      case "this_month": {
        const start = new Date(Date.UTC(y, m, 1));
        const end = new Date(Date.UTC(y, m, lastDayOfUtcMonth(y, m)));
        return buildRange(start, end, tz);
      }
      case "last_month": {
        const start = new Date(Date.UTC(y, m - 1, 1));
        const sy = start.getUTCFullYear();
        const sm = start.getUTCMonth();
        const end = new Date(Date.UTC(sy, sm, lastDayOfUtcMonth(sy, sm)));
        return buildRange(start, end, tz);
      }
      case "this_quarter": {
        const qStart = Math.floor(m / 3) * 3;
        const start = new Date(Date.UTC(y, qStart, 1));
        const end = new Date(
          Date.UTC(y, qStart + 2, lastDayOfUtcMonth(y, qStart + 2)),
        );
        return buildRange(start, end, tz);
      }
      case "last_quarter": {
        const qStart = Math.floor(m / 3) * 3 - 3;
        const start = new Date(Date.UTC(y, qStart, 1));
        const sy = start.getUTCFullYear();
        const sm = start.getUTCMonth();
        const end = new Date(
          Date.UTC(sy, sm + 2, lastDayOfUtcMonth(sy, sm + 2)),
        );
        return buildRange(start, end, tz);
      }
      case "this_year":
        return buildRange(
          new Date(Date.UTC(y, 0, 1)),
          new Date(Date.UTC(y, 11, 31)),
          tz,
        );
      case "last_year":
        return buildRange(
          new Date(Date.UTC(y - 1, 0, 1)),
          new Date(Date.UTC(y - 1, 11, 31)),
          tz,
        );
    }
  }

  const end = input.endDate
    ? new Date(`${input.endDate}T00:00:00.000Z`)
    : today;
  const start = input.startDate
    ? new Date(`${input.startDate}T00:00:00.000Z`)
    : addUtcDays(end, -365);

  return buildRange(start, end, tz);
}

/**
 * Computes deterministic comparison period respecting month lengths and leap years.
 */
export function resolveComparisonPeriod(
  current: ResolvedDateRange,
  type: ReportingComparisonType,
  custom?: { startDate?: string; endDate?: string },
): ResolvedDateRange {
  const cStart = new Date(`${current.startDate}T00:00:00.000Z`);
  const cEnd = new Date(`${current.endDate}T00:00:00.000Z`);

  switch (type) {
    case "previous_period": {
      const spanDays =
        Math.round((cEnd.getTime() - cStart.getTime()) / (24 * 60 * 60 * 1000)) +
        1;
      const pEnd = addUtcDays(cStart, -1);
      const pStart = addUtcDays(pEnd, -(spanDays - 1));
      return buildRange(pStart, pEnd, current.timezone);
    }
    case "previous_month":
      return buildRange(
        shiftUtcMonthsClamped(cStart, -1),
        shiftUtcMonthsClamped(cEnd, -1),
        current.timezone,
      );
    case "previous_quarter":
      return buildRange(
        shiftUtcMonthsClamped(cStart, -3),
        shiftUtcMonthsClamped(cEnd, -3),
        current.timezone,
      );
    case "previous_year":
      return buildRange(
        shiftUtcMonthsClamped(cStart, -12),
        shiftUtcMonthsClamped(cEnd, -12),
        current.timezone,
      );
    case "custom_comparison": {
      if (!custom?.startDate || !custom?.endDate) {
        throw new Error(
          "custom_comparison requires both comparisonStartDate and comparisonEndDate",
        );
      }
      return buildRange(
        new Date(`${custom.startDate}T00:00:00.000Z`),
        new Date(`${custom.endDate}T00:00:00.000Z`),
        current.timezone,
      );
    }
  }
}

/**
 * Decimal-safe comparison calculation. Never divides by zero (returns null percentageChange when previous == 0).
 */
export function computeDecimalComparison(
  currentPeriod: { startDate: string; endDate: string },
  previousPeriod: { startDate: string; endDate: string },
  currentValue: Prisma.Decimal,
  previousValue: Prisma.Decimal,
): ComparisonResult {
  const curr = currentValue.toDecimalPlaces(4, Decimal.ROUND_HALF_UP);
  const prev = previousValue.toDecimalPlaces(4, Decimal.ROUND_HALF_UP);
  const diff = curr.sub(prev).toDecimalPlaces(4, Decimal.ROUND_HALF_UP);

  let percentageChange: string | null = null;
  if (!prev.eq(ZERO)) {
    percentageChange = diff
      .div(prev)
      .mul(100)
      .toDecimalPlaces(2, Decimal.ROUND_HALF_UP)
      .toFixed(2);
  }

  const direction: "up" | "down" | "flat" = diff.gt(ZERO)
    ? "up"
    : diff.lt(ZERO)
      ? "down"
      : "flat";

  return {
    currentPeriod,
    previousPeriod,
    currentValue: curr.toFixed(4),
    previousValue: prev.toFixed(4),
    absoluteChange: diff.toFixed(4),
    percentageChange,
    direction,
  };
}

/**
 * Formats a UTC Date into a deterministic time bucket label for reporting.
 */
export function bucketDate(
  date: Date,
  granularity: ReportingTimeGrouping,
): string {
  const y = date.getUTCFullYear();
  const m = date.getUTCMonth() + 1;
  const d = date.getUTCDate();

  switch (granularity) {
    case "day":
      return `${y}-${String(m).padStart(2, "0")}-${String(d).padStart(2, "0")}`;
    case "month":
      return `${y}-${String(m).padStart(2, "0")}`;
    case "quarter":
      return `${y}-Q${Math.floor((m - 1) / 3) + 1}`;
    case "year":
      return `${y}`;
    case "week": {
      // ISO 8601 week number
      const target = new Date(Date.UTC(y, m - 1, d));
      const dayNr = (target.getUTCDay() + 6) % 7;
      target.setUTCDate(target.getUTCDate() - dayNr + 3);
      const firstThursday = new Date(Date.UTC(target.getUTCFullYear(), 0, 4));
      const firstDayNr = (firstThursday.getUTCDay() + 6) % 7;
      firstThursday.setUTCDate(firstThursday.getUTCDate() - firstDayNr + 3);
      const weekNo =
        1 +
        Math.round(
          (target.getTime() - firstThursday.getTime()) /
            (7 * 24 * 60 * 60 * 1000),
        );
      return `${target.getUTCFullYear()}-W${String(weekNo).padStart(2, "0")}`;
    }
  }
}
