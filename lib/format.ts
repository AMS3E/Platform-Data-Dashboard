import type { Granularity, MetricUnit } from "./api-types";
import { isPartialBucket, isoWeek } from "./date-range";
import { zonedFormat } from "./time-zone";

const integerFormat = new Intl.NumberFormat(undefined, { maximumFractionDigits: 0 });
const decimalFormat = new Intl.NumberFormat(undefined, { maximumFractionDigits: 2 });
const percentFormat = new Intl.NumberFormat(undefined, { style: "percent", maximumFractionDigits: 1 });
const compactFormat = new Intl.NumberFormat(undefined, { notation: "compact", maximumFractionDigits: 1 });

export const EM_DASH = "—";

function formatDuration(totalSeconds: number): string {
  const seconds = Math.round(totalSeconds);
  const h = Math.floor(seconds / 3600);
  const m = Math.floor((seconds % 3600) / 60);
  const s = seconds % 60;
  if (h > 0) return `${h}h ${m}m`;
  if (m > 0) return `${m}m ${s}s`;
  return `${s}s`;
}

/** Formats a metric value according to its unit. RATIO values are fractions (0.42 → 42%). */
export function formatMetricValue(value: number | null | undefined, unit: MetricUnit): string {
  if (value === null || value === undefined || Number.isNaN(value)) return EM_DASH;
  switch (unit) {
    case "COUNT":
      return integerFormat.format(value);
    case "SECONDS":
      return formatDuration(value);
    case "MINUTES":
      return value >= 600 ? `${decimalFormat.format(value / 60)} h` : `${integerFormat.format(value)} min`;
    case "RATIO":
      return percentFormat.format(value);
    case "CURRENCY":
      return decimalFormat.format(value);
  }
}

/** Short axis label for charts. */
export function formatAxisValue(value: number, unit: MetricUnit): string {
  if (unit === "RATIO") return percentFormat.format(value);
  return compactFormat.format(value);
}

export function formatSignedChange(value: number | null | undefined, unit: MetricUnit): string {
  if (value === null || value === undefined) return EM_DASH;
  const formatted = formatMetricValue(Math.abs(value), unit);
  if (value > 0) return `+${formatted}`;
  if (value < 0) return `−${formatted}`;
  return formatted;
}

export function formatPercentChange(value: number | null | undefined): string {
  if (value === null || value === undefined) return EM_DASH;
  const formatted = `${decimalFormat.format(Math.abs(value))}%`;
  if (value > 0) return `+${formatted}`;
  if (value < 0) return `−${formatted}`;
  return formatted;
}

export function formatInteger(value: number | null | undefined): string {
  return value === null || value === undefined ? EM_DASH : integerFormat.format(value);
}

const dateFormat = new Intl.DateTimeFormat(undefined, { dateStyle: "medium", timeZone: "UTC" });


/** Formats a calendar date (YYYY-MM-DD) without shifting it by the browser time zone. */
export function formatCalendarDate(value: string | null | undefined): string {
  if (!value) return EM_DASH;
  const date = new Date(`${value}T00:00:00Z`);
  return Number.isNaN(date.getTime()) ? value : dateFormat.format(date);
}

/** A timestamp in the dashboard time zone (Phnom Penh by default). */
export function formatDateTime(value: string | null | undefined): string {
  if (!value) return EM_DASH;
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? value : zonedFormat({ dateStyle: "medium", timeStyle: "short" }).format(date);
}

/** The date of a timestamp in the dashboard time zone, e.g. "Nov 26, 2026". */
export function formatTimestampDate(value: string | null | undefined): string {
  if (!value) return EM_DASH;
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? value : zonedFormat({ dateStyle: "medium" }).format(date);
}

/** A compact span of calendar dates, e.g. "Nov 14 – 16, 2026" (one date when both ends are the same day). */
export function formatDayRange(from: string, to: string): string {
  if (from === to) return formatCalendarDate(from);
  const start = new Date(`${from}T00:00:00Z`);
  const end = new Date(`${to}T00:00:00Z`);
  if (Number.isNaN(start.getTime()) || Number.isNaN(end.getTime())) return `${from} – ${to}`;
  return dateFormat.formatRange(start, end);
}

export function formatRange(from: string, to: string): string {
  return from === to ? formatCalendarDate(from) : `${formatCalendarDate(from)} – ${formatCalendarDate(to)}`;
}

export function humanize(value: string): string {
  const text = value.replace(/_/g, " ").toLowerCase();
  return text.charAt(0).toUpperCase() + text.slice(1);
}

const relativeFormat = new Intl.RelativeTimeFormat(undefined, { numeric: "auto" });

/** "5 minutes ago", "yesterday"… for timestamps; falls back to the date after a week. */
export function formatRelativeTime(value: string | null | undefined, now: number = Date.now()): string {
  if (!value) return EM_DASH;
  const time = new Date(value).getTime();
  if (Number.isNaN(time)) return value;
  const seconds = Math.round((time - now) / 1000);
  const abs = Math.abs(seconds);
  if (abs < 45) return "just now";
  if (abs < 3600) return relativeFormat.format(Math.round(seconds / 60), "minute");
  if (abs < 86_400) return relativeFormat.format(Math.round(seconds / 3600), "hour");
  if (abs < 7 * 86_400) return relativeFormat.format(Math.round(seconds / 86_400), "day");
  return formatDateTime(value);
}

const compactNumberFormat = new Intl.NumberFormat(undefined, { notation: "compact", maximumFractionDigits: 1 });

/** 12.3K, 4.5M — for dense places such as cards and content rows. */
export function formatCompact(value: number | null | undefined): string {
  return value === null || value === undefined || Number.isNaN(value) ? EM_DASH : compactNumberFormat.format(value);
}

const shortDayFormat = new Intl.DateTimeFormat(undefined, { month: "short", day: "numeric", timeZone: "UTC" });
const shortMonthFormat = new Intl.DateTimeFormat(undefined, { month: "short", year: "numeric", timeZone: "UTC" });
const longMonthFormat = new Intl.DateTimeFormat(undefined, { month: "long", year: "numeric", timeZone: "UTC" });

function utc(value: string): Date {
  return new Date(`${value}T00:00:00Z`);
}

function quarterOf(value: string): string {
  return `Q${Math.floor((Number(value.slice(5, 7)) - 1) / 3) + 1} ${value.slice(0, 4)}`;
}

/** Short axis label of a chart bucket: "Nov 10", "W46", "Aug 2026", "Q3 2026". */
export function formatBucketTick(from: string, granularity: Granularity): string {
  switch (granularity) {
    case "DAY":
      return shortDayFormat.format(utc(from));
    case "WEEK":
      return `W${isoWeek(from).week}`;
    case "MONTH":
      return shortMonthFormat.format(utc(from));
    case "QUARTER":
      return quarterOf(from);
  }
}

/**
 * Full label of a chart bucket for tooltips and tables: "Nov 10, 2026", "Week 46 · Nov 10, 2026 – Nov 16, 2026",
 * "August 2026", "Q3 2026"; a bucket clipped by the selected range says so.
 */
export function formatBucket(from: string, to: string, granularity: Granularity): string {
  const partial = isPartialBucket(from, to, granularity) ? ` (partial: ${formatRange(from, to)})` : "";
  switch (granularity) {
    case "DAY":
      return formatCalendarDate(from);
    case "WEEK":
      return `Week ${isoWeek(from).week} · ${formatRange(from, to)}`;
    case "MONTH":
      return `${longMonthFormat.format(utc(from))}${partial}`;
    case "QUARTER":
      return `${quarterOf(from)}${partial}`;
  }
}
