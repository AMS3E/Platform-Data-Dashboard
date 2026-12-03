import type { Comparison, MetricCapability, MetricDefinition, MetricSeries, SeriesPoint } from "@/lib/api-types";
import type { DateRange } from "@/lib/date-range";
import { formatCalendarDate } from "@/lib/format";

/** What a card or chart can say about the comparison period. */
export type ComparisonInfo =
  | { kind: "off" }
  /** Change calculated by the backend (platforms whose policies allow it); percent is null when the previous value is 0. */
  | { kind: "change"; percent: number | null; absolute: number; previous: number; range: DateRange }
  /** Both values as reported, no calculated change (YouTube policy, or periods too incomplete to compare). */
  | { kind: "previous-only"; previous: number; range: DateRange; reason: string | null }
  /** The comparison period starts before any stored history. */
  | { kind: "no-history"; range: DateRange }
  | { kind: "unavailable"; range: DateRange | null; reason: string };

export type CardState =
  | { kind: "loading" }
  /**
   * partialThrough: the period runs past this metric's newest published day, so the value covers days up to that date.
   * noActivity: the platform reported zero for the period (a real value, not missing data).
   */
  | { kind: "value"; value: number; partialThrough: string | null; noActivity: boolean; comparison: ComparisonInfo }
  /** The platform has not published this metric for the period yet; the newest published day's value instead. */
  | { kind: "pending"; latestDay: string; latestValue: number | null }
  /** Nothing stored yet, as expected: a platform's first report (expectedBy) or the first sync has not arrived. */
  | { kind: "awaiting"; reason: string | null; expectedBy: string | null }
  /** Nothing stored yet and a sync is reading it right now. */
  | { kind: "syncing" }
  /** The last read failed and nothing is stored for the period. */
  | { kind: "failed"; reason: string | null }
  /** The account's authorization does not cover this metric. */
  | { kind: "permission"; reason: string | null }
  /** The platform does not provide this metric for this account. */
  | { kind: "unsupported"; reason: string | null }
  /** A count (subscribers, lifetime views) that was not recorded in this period: tracking started later. */
  | { kind: "not-recorded"; since: string | null }
  /**
   * A unique count the platform gives per day only (Facebook Viewers): days cannot be added into a period total, so
   * the newest day of the period is shown with that day (day null: no day value at the selected granularity).
   */
  | { kind: "per-day"; day: string | null; value: number | null }
  | { kind: "no-data"; reason: string | null };

/** Metrics where a decrease is the good direction (colours the change accordingly). */
const LOWER_IS_BETTER = ["subscribers_lost", "unfollows", "bounce_rate", "dislikes", "videos_removed_from_playlists"];

export function lowerIsBetter(code: string): boolean {
  return LOWER_IS_BETTER.some((suffix) => code.endsWith(suffix));
}

export function numericPoints(points: SeriesPoint[] | undefined): SeriesPoint[] {
  return (points ?? []).filter((p) => p.value !== null);
}

/** Whether a metric is a daily flow (views, watch time) rather than a recorded count (subscribers). */
export function isDailyMetric(definition: MetricDefinition): boolean {
  return definition.aggregation !== "LAST";
}

function comparisonInfo(comparison: Comparison | undefined, compareOn: boolean, definition: MetricDefinition): ComparisonInfo {
  if (!compareOn || !comparison || comparison.mode === "NONE") return { kind: "off" };
  const previous = comparison.previous;
  if (!previous) return { kind: "unavailable", range: null, reason: "No comparison period." };
  const range = { from: previous.from, to: previous.to };
  if (previous.flags.includes("PREVIOUS_PERIOD_BEFORE_HISTORY")) return { kind: "no-history", range };
  if (previous.value === null) {
    return {
      kind: "unavailable",
      range,
      reason: isDailyMetric(definition) ? "No data for the comparison period." : "No count was recorded in the comparison period.",
    };
  }
  if (comparison.absoluteChange !== null) {
    return { kind: "change", percent: comparison.percentChange, absolute: comparison.absoluteChange, previous: previous.value, range };
  }
  return { kind: "previous-only", previous: previous.value, range, reason: comparison.changeSuppressedReason };
}

/**
 * The state of one metric for the selected period, from the backend's period value (platform totals for YouTube),
 * the series, and the metric's own availability: its data state and the newest day stored for it. Missing, pending
 * and failed values are never turned into zero; a zero is shown only when the platform reported it.
 */
export function cardState({
  definition,
  capability,
  comparison,
  series,
  range,
  compareOn,
  latestValue,
  syncing,
  loading,
  stopped = false,
}: {
  definition: MetricDefinition;
  capability: MetricCapability | undefined;
  comparison: Comparison | undefined;
  series: MetricSeries | undefined;
  range: DateRange;
  compareOn: boolean;
  /** The value of the metric's newest stored day (shown while the period is pending). */
  latestValue: number | null;
  /** A sync of this account is running. */
  syncing: boolean;
  loading: boolean;
  /** The account sent nothing in 90 days (a Google Analytics property no longer tracked): later days are not pending. */
  stopped?: boolean;
}): CardState {
  if (capability?.state === "PERMISSION_REQUIRED") return { kind: "permission", reason: capability.reason };
  if (capability?.state === "UNSUPPORTED") return { kind: "unsupported", reason: capability.reason };
  const daily = isDailyMetric(definition);
  const latest = capability?.latestDate ?? null;
  // The backend's period value comes first. Only recorded counts (subscribers) or a one-day period may fall back to
  // the series: an average of one day is not the average of a longer period.
  const singleDay = range.from === range.to;
  const fromSeries = definition.aggregation === "LAST" || singleDay ? (numericPoints(series?.points).at(-1)?.value ?? null) : null;
  // Still loading while the period value has not arrived and the series cannot stand in for it (the daily series
  // usually arrives first; "no data" then would be wrong).
  if (loading && !comparison && fromSeries === null) return { kind: "loading" };
  const value = comparison?.current.value ?? fromSeries;
  if (value !== null) {
    const partialThrough = daily && latest && range.to > latest && range.from <= latest ? latest : null;
    const noActivity = daily && definition.aggregation === "SUM" && value === 0;
    return { kind: "value", value, partialThrough, noActivity, comparison: comparisonInfo(comparison, compareOn, definition) };
  }
  if (definition.aggregation === "NON_ADDITIVE" && daily && comparison?.current.flags.includes("NOT_AVAILABLE_FOR_RANGE")) {
    // Unique per day: never summed. The newest day of the period, as the platform reported it.
    const lastDay = numericPoints(series?.points).filter((p) => p.periodStart === p.periodEnd).at(-1);
    if (lastDay) return { kind: "per-day", day: lastDay.periodStart, value: lastDay.value };
    const inRange = latest && latest >= range.from && latest <= range.to ? latest : null;
    return { kind: "per-day", day: inRange && latestValue !== null ? inRange : null, value: inRange ? latestValue : null };
  }
  if (capability?.state === "FAILED" && (!latest || range.to > latest)) return { kind: "failed", reason: capability.reason };
  if (capability?.state === "PENDING") {
    // A running sync brings metrics read for the first time; a platform report file (expectedBy) comes on its own schedule.
    return syncing && !capability.expectedBy
      ? { kind: "syncing" }
      : { kind: "awaiting", reason: capability.reason, expectedBy: capability.expectedBy };
  }
  if (daily && latest && range.from > latest) {
    return stopped
      ? { kind: "no-data", reason: `No data since ${formatCalendarDate(latest)}.` }
      : { kind: "pending", latestDay: latest, latestValue };
  }
  if (capability?.state === "NO_DATA") return { kind: "no-data", reason: capability.reason };
  if (daily && capability?.firstDate && range.to < capability.firstDate) {
    return { kind: "no-data", reason: `Stored history starts on ${formatCalendarDate(capability.firstDate)}.` };
  }
  // A count recorded only from a later day (TikTok, YouTube subscribers): says from when.
  const since = capability?.firstDate && range.to < capability.firstDate ? capability.firstDate : null;
  return daily ? { kind: "no-data", reason: null } : { kind: "not-recorded", since };
}

/** The newest day stored for a metric that is older than the period, i.e. days the platform has not published yet. */
export function pendingSince(capability: MetricCapability | undefined, range: DateRange): string | null {
  const latest = capability?.latestDate ?? null;
  return latest && range.from > latest ? latest : null;
}

/** Chart rows: the current period's buckets with the comparison period aligned by position (day 1 with day 1). */
export interface ChartRow {
  date: string;
  end: string;
  current: number | null;
  previous: number | null;
  previousDate: string | null;
  previousEnd: string | null;
  provisional: boolean;
  /** A line for the tooltip (TikTok changes: "Measured on 5 of 7 days"). */
  detail?: string | null;
}

export function chartRows(current: SeriesPoint[], previous: SeriesPoint[] | null): ChartRow[] {
  return current.map((point, index) => {
    const before = previous?.[index];
    return {
      date: point.periodStart,
      end: point.periodEnd,
      current: point.value,
      previous: before?.value ?? null,
      previousDate: before?.periodStart ?? null,
      previousEnd: before?.periodEnd ?? null,
      provisional: point.flags.includes("PROVISIONAL"),
    };
  });
}
