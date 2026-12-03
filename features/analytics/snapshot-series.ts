import type { Granularity, MetricSeries, PlatformCode } from "@/lib/api-types";
import { addDays, endOfMonth, endOfQuarter, startOfMonth, startOfQuarter, weekdayIndex } from "@/lib/date-range";

/**
 * Charts of platforms that return current totals only (TikTok's Display API): the dashboard saves the totals once a
 * day, so a change is the difference between two saved days and an engagement rate is two totals of the same day.
 * Gaps are never bridged or estimated.
 */

/** Total: the saved totals. Change: day-to-day changes between saved totals. Rate: the engagement rate. */
export type SnapshotMode = "total" | "change" | "rate";

/** Engagements and the views they are divided by for the engagement rate (both summed over the same public videos). */
export const ENGAGEMENT_RATE: Partial<Record<PlatformCode, { engagements: string; views: string }>> = {
  TIKTOK: { engagements: "tiktok.total_engagements", views: "tiktok.total_video_views" },
};

/** Engagement rates move by hundredths of a percent from day to day; one decimal would repeat the same label. */
export const RATE_FORMAT = new Intl.NumberFormat(undefined, { style: "percent", minimumFractionDigits: 2, maximumFractionDigits: 2 });

export interface SnapshotBucket {
  from: string;
  to: string;
  value: number | null;
  /** Change mode: days with a measured change (a saved total on the day and the day before), of all days. */
  measured: number;
  days: number;
}

/** Saved values by day (YYYY-MM-DD) per metric, from daily series; days without a value are left out. */
export function dayValues(series: readonly MetricSeries[] | undefined): Map<string, Map<string, number>> {
  const byCode = new Map<string, Map<string, number>>();
  for (const s of series ?? []) {
    if (s.dimensionValue || byCode.has(s.metricCode)) continue;
    const values = new Map<string, number>();
    for (const point of s.points) if (point.value !== null) values.set(point.periodStart, point.value);
    byCode.set(s.metricCode, values);
  }
  return byCode;
}

export function bucketStart(day: string, granularity: Granularity): string {
  switch (granularity) {
    case "DAY":
      return day;
    case "WEEK":
      return addDays(day, -weekdayIndex(day));
    case "MONTH":
      return startOfMonth(day);
    case "QUARTER":
      return startOfQuarter(day);
  }
}

export function bucketEnd(start: string, granularity: Granularity): string {
  switch (granularity) {
    case "DAY":
      return start;
    case "WEEK":
      return addDays(start, 6);
    case "MONTH":
      return endOfMonth(start);
    case "QUARTER":
      return endOfQuarter(start);
  }
}

/**
 * The period grouped like every other chart (Daily, Weekly, Monthly, Quarterly; the first and last group can be
 * clipped). Total: the newest saved total in the group. Change: the sum of the days' measured changes (a day counts
 * only with a saved total on it and on the day before, so the day before the period is needed for its first day).
 */
export function snapshotBuckets(
  values: Map<string, number>,
  from: string,
  to: string,
  granularity: Granularity,
  mode: "total" | "change",
): SnapshotBucket[] {
  const result: SnapshotBucket[] = [];
  let day = from;
  while (day <= to) {
    const start = day;
    const end = [bucketEnd(bucketStart(day, granularity), granularity), to].sort()[0]!;
    let total: number | null = null;
    let change = 0;
    let measured = 0;
    let days = 0;
    for (let d = start; d <= end; d = addDays(d, 1)) {
      days++;
      const v = values.get(d);
      if (v === undefined) continue;
      total = v;
      const before = values.get(addDays(d, -1));
      if (before !== undefined) {
        change += v - before;
        measured++;
      }
    }
    result.push({ from: start, to: end, value: mode === "total" ? total : measured > 0 ? change : null, measured, days });
    day = addDays(end, 1);
  }
  return result;
}

/**
 * Engagement rate per group: engagements divided by views of the newest day in the group that has both saved (they
 * are summed over the same videos on the same day). Never calculated across different days.
 */
export function rateBuckets(
  engagements: Map<string, number>,
  views: Map<string, number>,
  from: string,
  to: string,
  granularity: Granularity,
): SnapshotBucket[] {
  return snapshotBuckets(engagements, from, to, granularity, "total").map((bucket) => {
    const rate = newestRate(engagements, views, bucket.from, bucket.to);
    return { ...bucket, value: rate?.value ?? null };
  });
}

/** The engagement rate of the newest day between from and to that has engagements and views saved, with that day. */
export function newestRate(
  engagements: Map<string, number> | undefined,
  views: Map<string, number> | undefined,
  from: string,
  to: string,
): { value: number; day: string } | null {
  if (!engagements || !views) return null;
  for (let d = to; d >= from; d = addDays(d, -1)) {
    const e = engagements.get(d);
    const v = views.get(d);
    if (e !== undefined && v !== undefined && v > 0) return { value: e / v, day: d };
  }
  return null;
}

/**
 * Round, evenly spaced ticks that include zero and cover the values (changes: gains above zero, losses below).
 * Recharts rounds ticks only for "auto" domains, and a change axis must always show zero.
 */
export function signedTicks(values: number[], integer: boolean): number[] {
  const lo = Math.min(0, ...values);
  const hi = Math.max(0, ...values);
  const raw = (hi - lo || 1) / 4;
  const magnitude = 10 ** Math.floor(Math.log10(raw));
  const multipliers = integer && magnitude < 10 ? [1, 2, 5, 10] : [1, 2, 2.5, 5, 10];
  let step = (multipliers.find((m) => m * magnitude >= raw) ?? 10) * magnitude;
  if (integer) step = Math.max(1, step);
  const start = Math.floor(lo / step) * step;
  // At least one step, so an axis of zero changes still has a scale.
  const end = Math.max(Math.ceil(hi / step) * step, start + step);
  const ticks: number[] = [];
  for (let t = start; t <= end + step / 2; t += step) ticks.push(Number(t.toPrecision(12)));
  return ticks;
}

/**
 * Daily counts added up per group (Daily, Weekly, Monthly, Quarterly; the first and last group can be clipped). A day
 * without a value counts as zero: used for what was published each day, where a day without videos is a real zero.
 */
export function sumBuckets(values: Map<string, number>, from: string, to: string, granularity: Granularity): SnapshotBucket[] {
  const result: SnapshotBucket[] = [];
  let day = from;
  while (day <= to) {
    const start = day;
    const end = [bucketEnd(bucketStart(day, granularity), granularity), to].sort()[0]!;
    let total = 0;
    let days = 0;
    for (let d = start; d <= end; d = addDays(d, 1)) {
      days++;
      total += values.get(d) ?? 0;
    }
    result.push({ from: start, to: end, value: total, measured: days, days });
    day = addDays(end, 1);
  }
  return result;
}
