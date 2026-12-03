import type { DateRange } from "@/lib/date-range";
import { isoWeek } from "@/lib/date-range";
import { bucketEnd, bucketStart } from "@/features/analytics/snapshot-series";
import type { Ga4MetricSpec } from "./report-specs";
import type { Ga4ReportResult } from "./types";

/** Column of each metric in a report (by Data API name). */
export function metricColumns(result: Ga4ReportResult | undefined): Map<string, number> {
  return new Map((result?.metrics ?? []).map((h, i) => [h.name, i]));
}

/** A metric spec's value in one row of values (a ratio from its two parts; null when unknown or divided by zero). */
export function specValue(
  spec: Ga4MetricSpec,
  values: readonly (number | null)[] | null | undefined,
  columns: Map<string, number>,
): number | null {
  if (!values) return null;
  const read = (name: string) => {
    const i = columns.get(name);
    return i === undefined ? null : (values[i] ?? null);
  };
  if (spec.ratio) {
    const top = read(spec.ratio.numerator);
    const bottom = read(spec.ratio.denominator);
    return top === null || bottom === null || bottom === 0 ? null : top / bottom;
  }
  return spec.apiName ? read(spec.apiName) : null;
}

/** The Data API type of a spec's values (TYPE_INTEGER, TYPE_SECONDS, TYPE_CURRENCY…). */
export function specType(spec: Ga4MetricSpec, result: Ga4ReportResult | undefined): string | null {
  if (spec.ratio) return spec.ratio.type;
  return result?.metrics.find((h) => h.name === spec.apiName)?.type ?? null;
}

/** Counts and sums are zero when Google omits a row (no activity); averages and rates are then unknown. */
const ADDITIVE_FLOATS = new Set(["keyEvents", "userEngagementDuration"]);
export function zeroWhenMissing(spec: Ga4MetricSpec, type: string | null): boolean {
  if (spec.ratio) return false;
  return type === "TYPE_INTEGER" || type === "TYPE_CURRENCY" || ADDITIVE_FLOATS.has(spec.apiName ?? "");
}

/** Change in percent, null without a comparison value or from zero. */
export function change(current: number | null, previous: number | null | undefined): number | null {
  if (current === null || previous === null || previous === undefined || previous === 0) return null;
  return ((current - previous) / Math.abs(previous)) * 100;
}

// ---- time buckets of the overview chart ------------------------------------------------------------------------

/** A Google Analytics date value as an ISO day: 20261101 → 2026-11-01. */
export function isoDay(key: string): string {
  return `${key.slice(0, 4)}-${key.slice(4, 6)}-${key.slice(6, 8)}`;
}

export type Ga4Grain = "DAY" | "WEEK" | "MONTH";

/** Google Analytics' own time dimensions, so averages and rates are Google's per period, never re-added here. */
export const GRAIN_DIMENSION: Record<Ga4Grain, string> = { DAY: "date", WEEK: "isoYearIsoWeek", MONTH: "yearMonth" };

export function autoGrain(range: DateRange): Ga4Grain {
  const days = Math.round((Date.parse(range.to) - Date.parse(range.from)) / 86_400_000) + 1;
  return days <= 92 ? "DAY" : days <= 366 ? "WEEK" : "MONTH";
}

export interface Ga4Bucket {
  from: string;
  to: string;
  /** The time dimension's value for this bucket: 20261101, 202645 (ISO year and week), 202611. */
  key: string;
}

/** The range's days, ISO weeks (Monday to Sunday) or months; the first and last one can be clipped by the range. */
export function timeBuckets(range: DateRange, grain: Ga4Grain): Ga4Bucket[] {
  const result: Ga4Bucket[] = [];
  let day = range.from;
  while (day <= range.to) {
    const end = [bucketEnd(bucketStart(day, grain), grain), range.to].sort()[0]!;
    result.push({ from: day, to: end, key: bucketKey(day, grain) });
    const next = new Date(`${end}T00:00:00Z`);
    next.setUTCDate(next.getUTCDate() + 1);
    day = next.toISOString().slice(0, 10);
  }
  return result;
}

function bucketKey(day: string, grain: Ga4Grain): string {
  switch (grain) {
    case "DAY":
      return day.replaceAll("-", "");
    case "WEEK": {
      const { year, week } = isoWeek(day);
      return `${year}${String(week).padStart(2, "0")}`;
    }
    case "MONTH":
      return day.slice(0, 7).replace("-", "");
  }
}
