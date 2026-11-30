import type { CompareMode, Granularity } from "./api-types";
import { dateInZone, getDisplayTimeZone } from "./time-zone";

/**
 * The dashboard-wide date filter: presets, calendar arithmetic, chart grouping and comparison periods.
 *
 * All arithmetic works on calendar dates (YYYY-MM-DD) with UTC maths, so time zones and DST can never shift a day.
 * The presets end on the newest complete reporting day (decision #44): the platforms' "yesterday" in their own
 * reporting time zone (YouTube: Pacific Time), the earliest one when accounts use several zones. On Nov 17, 10:00 in
 * Phnom Penh it is still Nov 16 in Los Angeles, so "Last 7 days" is Nov 9–15. Quarters are calendar quarters, the
 * current one up to that day. "Today" (the dashboard time zone) still bounds custom ranges.
 */

/** The eight date ranges the dashboard offers (decisions #32, #38 and #39). */
export type RangePreset =
  | "last7"
  | "last1m"
  | "last3m"
  | "last1y"
  | "last2y"
  | "thisQuarter"
  | "lastQuarter"
  | "custom";

export type PresetGroup = "recent" | "quarters" | "custom";

export interface PresetInfo {
  value: RangePreset;
  label: string;
  /** Button text where space is short. */
  short: string;
  group: PresetGroup;
  /** What the preset covers, for tooltips and screen readers. */
  description: string;
}

export const RANGE_PRESETS: PresetInfo[] = [
  { value: "last7", label: "Last 7 days", short: "7 days", group: "recent", description: "The 7 days up to the newest day with released analytics, including it." },
  { value: "last1m", label: "Last 1 month", short: "1 month", group: "recent", description: "One calendar month back from the newest day with released analytics, including it." },
  { value: "last3m", label: "Last 3 months", short: "3 months", group: "recent", description: "Three calendar months back from the newest day with released analytics, including it." },
  { value: "last1y", label: "Last 1 year", short: "1 year", group: "recent", description: "One calendar year back from the newest day with released analytics, including it." },
  { value: "last2y", label: "Last 2 years", short: "2 years", group: "recent", description: "Two calendar years back from the newest day with released analytics, including it." },
  { value: "thisQuarter", label: "This quarter", short: "This quarter", group: "quarters", description: "From the first day of this quarter to the newest day with released analytics." },
  { value: "lastQuarter", label: "Last quarter", short: "Last quarter", group: "quarters", description: "The whole previous calendar quarter." },
  { value: "custom", label: "Custom range", short: "Custom", group: "custom", description: "Start and end dates you choose." },
];

export const PRESET_GROUPS: { group: PresetGroup; label: string }[] = [
  { group: "recent", label: "Up to the newest released day" },
  { group: "quarters", label: "Quarters" },
  { group: "custom", label: "Custom" },
];

export function presetInfo(preset: RangePreset): PresetInfo {
  return RANGE_PRESETS.find((p) => p.value === preset) ?? RANGE_PRESETS[RANGE_PRESETS.length - 1]!;
}

/**
 * Presets saved by earlier versions, mapped to the closest one still offered ("month"/"quarter" become a custom
 * range in the slice). Removed in decision #32: Yesterday, Last 28 days, This/Last month, This/Last year, All time;
 * in decision #38: Today; in decision #39: Last 30 days.
 */
export const LEGACY_PRESETS: Record<string, RangePreset> = {
  last90: "last3m",
  today: "last7",
  yesterday: "last7",
  last28: "last1m",
  last30: "last1m",
  thisMonth: "last1m",
  lastMonth: "last1m",
  thisYear: "last1y",
  lastYear: "last1y",
  all: "last2y",
};

export const DEFAULT_PRESET: RangePreset = "last1m";
export const DEFAULT_GRANULARITY: Granularity = "DAY";

export const GRANULARITIES: { value: Granularity; label: string; description: string }[] = [
  { value: "DAY", label: "Daily", description: "One value per calendar day." },
  { value: "WEEK", label: "Weekly", description: "One value per week, Monday to Sunday." },
  { value: "MONTH", label: "Monthly", description: "One value per calendar month." },
  { value: "QUARTER", label: "Quarterly", description: "One value per calendar quarter." },
];

/** "AUTO" compares with the previous equivalent period of the chosen preset (see autoCompareMode). */
export type CompareSetting = CompareMode | "AUTO";

export const COMPARE_MODES: { value: CompareSetting; label: string }[] = [
  { value: "AUTO", label: "Previous equivalent period" },
  { value: "PREVIOUS_PERIOD", label: "Previous period (same length)" },
  { value: "MONTH_OVER_MONTH", label: "Month over month" },
  { value: "QUARTER_OVER_QUARTER", label: "Quarter over quarter" },
  { value: "YEAR_OVER_YEAR", label: "Year over year" },
  { value: "NONE", label: "No comparison" },
];

export interface DateRange {
  from: string;
  to: string;
}

/**
 * The comparison for "previous equivalent period": quarters compare with the same part of the previous quarter
 * (This quarter Oct 1 – Nov 16 → Jul 1 – Aug 16; Last quarter → the whole quarter before); every other range with
 * the period of equal length just before it (Last 7 days → the 7 days before).
 */
export function autoCompareMode(preset: RangePreset): CompareMode {
  switch (preset) {
    case "thisQuarter":
    case "lastQuarter":
      return "QUARTER_OVER_QUARTER";
    default:
      return "PREVIOUS_PERIOD";
  }
}

export function resolveCompare(setting: CompareSetting, preset: RangePreset): CompareMode {
  return setting === "AUTO" ? autoCompareMode(preset) : setting;
}

export interface RangeOptions {
  /** Custom range (inclusive). */
  from?: string;
  to?: string;
}

/** 25 years: a YouTube channel's whole history fits (YouTube started in 2005). Matches the backend limit. */
export const MAX_RANGE_DAYS = 9132;
/** Earliest selectable day (YouTube's launch; no platform here has older data). */
export const EARLIEST_DATE = "2005-02-14";

interface CalendarDate {
  y: number;
  m: number; // 1-12
  d: number;
}

const DAY_MS = 86_400_000;
const DATE_PATTERN = /^\d{4}-\d{2}-\d{2}$/;

export function isIsoDate(value: unknown): value is string {
  return typeof value === "string" && DATE_PATTERN.test(value);
}

export function parseDate(value: string): CalendarDate {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value);
  if (!match) throw new Error(`Invalid date: ${value}`);
  return { y: Number(match[1]), m: Number(match[2]), d: Number(match[3]) };
}

export function formatIsoDate(date: CalendarDate): string {
  return `${String(date.y).padStart(4, "0")}-${String(date.m).padStart(2, "0")}-${String(date.d).padStart(2, "0")}`;
}

function toEpochDay(date: CalendarDate): number {
  return Date.UTC(date.y, date.m - 1, date.d) / DAY_MS;
}

function fromEpochDay(day: number): CalendarDate {
  const dt = new Date(day * DAY_MS);
  return { y: dt.getUTCFullYear(), m: dt.getUTCMonth() + 1, d: dt.getUTCDate() };
}

export function daysInMonth(year: number, month: number): number {
  return new Date(Date.UTC(year, month, 0)).getUTCDate();
}

export function addDays(value: string, days: number): string {
  return formatIsoDate(fromEpochDay(toEpochDay(parseDate(value)) + days));
}

/** Shift by whole calendar months, clamping the day (31 Mar − 1 month → 28/29 Feb). */
export function shiftMonths(value: string, months: number): string {
  const { y, m, d } = parseDate(value);
  const total = y * 12 + (m - 1) + months;
  const ny = Math.floor(total / 12);
  const nm = (total % 12 + 12) % 12 + 1;
  return formatIsoDate({ y: ny, m: nm, d: Math.min(d, daysInMonth(ny, nm)) });
}

export function daysBetweenInclusive(range: DateRange): number {
  return toEpochDay(parseDate(range.to)) - toEpochDay(parseDate(range.from)) + 1;
}

/** Day of the week, Monday = 0 … Sunday = 6. */
export function weekdayIndex(value: string): number {
  return (new Date(toEpochDay(parseDate(value)) * DAY_MS).getUTCDay() + 6) % 7;
}

/** Today's calendar date in the dashboard time zone (Phnom Penh by default), or in the given zone. */
export function localToday(now: Date = new Date(), zone: string = getDisplayTimeZone()): string {
  return dateInZone(now.getTime(), zone);
}

/**
 * The newest complete reporting day: "yesterday" in each platform reporting time zone, the earliest of them (so no
 * range includes a day still running anywhere); yesterday in the fallback zone when no account is known. YouTube's
 * days follow Pacific Time, so on Nov 17, 10:00 in Phnom Penh this is Nov 15.
 */
export function lastCompleteDay(zones: string[], fallbackZone: string, now: Date = new Date()): string {
  const list = zones.length > 0 ? zones : [fallbackZone];
  return list.map((zone) => addDays(localToday(now, zone), -1)).sort()[0]!;
}

/**
 * Where presets end (decision #68): the newest day for which the accounts' daily analytics are released (the newest
 * of them, so one account that is behind does not hold the others back), never after the newest complete day; the
 * newest complete day when no account has released daily analytics yet. On Nov 18, 10:00 in Phnom Penh YouTube has
 * released up to Nov 15, so "Last 7 days" is Nov 9–15, and it becomes Nov 10–16 once Nov 16 is released.
 */
export function newestReportingDay(lastComplete: string, releasedThrough: (string | null | undefined)[]): string {
  const released = releasedThrough.filter((d): d is string => isIsoDate(d)).sort().at(-1);
  return released && released < lastComplete ? released : lastComplete;
}

export function startOfMonth(value: string): string {
  const { y, m } = parseDate(value);
  return formatIsoDate({ y, m, d: 1 });
}

export function endOfMonth(value: string): string {
  const { y, m } = parseDate(value);
  return formatIsoDate({ y, m, d: daysInMonth(y, m) });
}

export function startOfQuarter(value: string): string {
  const { y, m } = parseDate(value);
  return formatIsoDate({ y, m: Math.floor((m - 1) / 3) * 3 + 1, d: 1 });
}

export function endOfQuarter(value: string): string {
  const { y, m } = parseDate(value);
  const last = Math.floor((m - 1) / 3) * 3 + 3;
  return formatIsoDate({ y, m: last, d: daysInMonth(y, last) });
}

/**
 * Resolve a preset into an inclusive [from, to] range ending on {@code today}: the dashboard passes the newest
 * complete reporting day ({@link lastCompleteDay}).
 */
export function resolveRange(preset: RangePreset, today: string, options: RangeOptions = {}): DateRange {
  switch (preset) {
    case "last7":
      return { from: addDays(today, -6), to: today };
    case "last1m":
      return { from: addDays(shiftMonths(today, -1), 1), to: today };
    case "last3m":
      return { from: addDays(shiftMonths(today, -3), 1), to: today };
    case "last1y":
      return { from: addDays(shiftMonths(today, -12), 1), to: today };
    case "last2y":
      return { from: addDays(shiftMonths(today, -24), 1), to: today };
    case "thisQuarter":
      return { from: startOfQuarter(today), to: today };
    case "lastQuarter": {
      const previous = shiftMonths(startOfQuarter(today), -3);
      return { from: previous, to: endOfQuarter(previous) };
    }
    case "custom": {
      const from = isIsoDate(options.from) ? options.from : addDays(today, -29);
      const to = isIsoDate(options.to) ? options.to : today;
      return { from, to };
    }
  }
}

/** Validation for custom ranges: from ≤ to ≤ today, not before 2005, at most 25 years. */
export function validateRange(range: DateRange, today: string): string | null {
  if (!isIsoDate(range.from) || !isIsoDate(range.to)) return "Choose a start and an end date.";
  if (range.from > range.to) return "The start date must be on or before the end date.";
  if (range.to > today) return "The end date cannot be in the future.";
  if (range.from < EARLIEST_DATE) return "Dates before February 2005 have no data on any platform.";
  if (daysBetweenInclusive(range) > MAX_RANGE_DAYS) return "The range cannot be longer than 25 years.";
  return null;
}

/** The preset whose range equals this one (so a custom selection of e.g. last quarter shows as "Last quarter"). */
export function matchingPreset(range: DateRange, today: string, options: RangeOptions = {}): RangePreset | null {
  for (const preset of RANGE_PRESETS) {
    if (preset.value === "custom") continue;
    const r = resolveRange(preset.value, today, options);
    if (r.from === range.from && r.to === range.to) return preset.value;
  }
  return null;
}

function isFullMonth(range: DateRange): boolean {
  const from = parseDate(range.from);
  const to = parseDate(range.to);
  return from.d === 1 && from.y === to.y && from.m === to.m && to.d === daysInMonth(to.y, to.m);
}

function isFullQuarter(range: DateRange): boolean {
  const from = parseDate(range.from);
  const to = parseDate(range.to);
  return (
    from.d === 1 &&
    (from.m - 1) % 3 === 0 &&
    to.y === from.y &&
    to.m === from.m + 2 &&
    to.d === daysInMonth(to.y, to.m)
  );
}

/**
 * The comparison range the backend uses for a given mode (used for labels such as
 * "vs 1–28 Feb"). The backend remains the source of truth for the values.
 */
export function comparisonRange(range: DateRange, mode: CompareMode): DateRange | null {
  switch (mode) {
    case "NONE":
      return null;
    case "PREVIOUS_PERIOD": {
      const length = daysBetweenInclusive(range);
      const to = addDays(range.from, -1);
      return { from: addDays(to, -(length - 1)), to };
    }
    case "MONTH_OVER_MONTH": {
      if (isFullMonth(range)) {
        const from = shiftMonths(range.from, -1);
        const { y, m } = parseDate(from);
        return { from, to: formatIsoDate({ y, m, d: daysInMonth(y, m) }) };
      }
      return { from: shiftMonths(range.from, -1), to: shiftMonths(range.to, -1) };
    }
    case "QUARTER_OVER_QUARTER": {
      if (isFullQuarter(range)) {
        const from = shiftMonths(range.from, -3);
        const { y, m } = parseDate(from);
        return { from, to: formatIsoDate({ y, m: m + 2, d: daysInMonth(y, m + 2) }) };
      }
      return { from: shiftMonths(range.from, -3), to: shiftMonths(range.to, -3) };
    }
    case "YEAR_OVER_YEAR":
      return { from: shiftMonths(range.from, -12), to: shiftMonths(range.to, -12) };
  }
}

/** ISO 8601 week number (weeks start on Monday; week 1 contains the year's first Thursday). */
export function isoWeek(value: string): { year: number; week: number } {
  const day = toEpochDay(parseDate(value));
  const thursday = day - weekdayIndex(value) + 3;
  const year = fromEpochDay(thursday).y;
  const firstThursdayOfYear = (() => {
    const jan4 = formatIsoDate({ y: year, m: 1, d: 4 });
    return toEpochDay(parseDate(jan4)) - weekdayIndex(jan4) + 3;
  })();
  return { year, week: Math.round((thursday - firstThursdayOfYear) / 7) + 1 };
}

/** Whether a chart bucket covers its whole period (the first and last bucket of a range can be clipped). */
export function isPartialBucket(from: string, to: string, granularity: Granularity): boolean {
  switch (granularity) {
    case "DAY":
      return false;
    case "WEEK":
      return weekdayIndex(from) !== 0 || weekdayIndex(to) !== 6;
    case "MONTH":
      return from !== startOfMonth(from) || to !== endOfMonth(from);
    case "QUARTER":
      return from !== startOfQuarter(from) || to !== endOfQuarter(from);
  }
}

/** Number of chart points a range has at a granularity (to warn about very dense daily charts). */
export function bucketCount(range: DateRange, granularity: Granularity): number {
  const days = daysBetweenInclusive(range);
  switch (granularity) {
    case "DAY":
      return days;
    case "WEEK":
      return Math.ceil((days + weekdayIndex(range.from)) / 7);
    case "MONTH": {
      const a = parseDate(range.from);
      const b = parseDate(range.to);
      return (b.y - a.y) * 12 + (b.m - a.m) + 1;
    }
    case "QUARTER": {
      const a = parseDate(range.from);
      const b = parseDate(range.to);
      return (b.y - a.y) * 4 + (Math.floor((b.m - 1) / 3) - Math.floor((a.m - 1) / 3)) + 1;
    }
  }
}
