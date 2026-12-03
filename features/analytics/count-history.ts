import type { CompareMode } from "@/lib/api-types";
import { addDays, comparisonRange, resolveRange, type DateRange, type RangeOptions, type RangePreset } from "@/lib/date-range";
import { formatCalendarDate } from "@/lib/format";
import { getDisplayTimeZone, platformDayWindow, timeZoneLabel, zonedFormat } from "@/lib/time-zone";

/**
 * A period's count (subscribers, videos) is the one recorded at its end or up to this many days after it
 * (AnalyticsAggregationServiceImpl.lastSnapshot: range.to + 1).
 */
const RECORDED_AFTER_END_DAYS = 1;

export interface CountHistoryInput {
  platformName: string;
  /** The first day the dashboard recorded the count (the metric's first stored day), if any. */
  firstRecorded: string | null | undefined;
  /** The comparison period whose count is missing. */
  previous: DateRange | null;
  /** The date filter in use, to work out when its comparison period reaches the first recording. */
  preset: RangePreset;
  compare: CompareMode;
  options: RangeOptions;
  /** Where presets end today: the newest day with released daily analytics. */
  reportingDay: string;
  /** The platform's reporting time zone: a new day becomes complete when it ends there. */
  platformZone: string;
  /**
   * The platform returns current totals only (TikTok): the dashboard saves them once a day, so the previous period has
   * a total once a day is saved, not released.
   */
  snapshot?: boolean;
}

const monthDay = (isoDate: string) =>
  new Intl.DateTimeFormat("en-US", { month: "short", day: "numeric", timeZone: "UTC" }).format(Date.parse(`${isoDate}T00:00:00Z`));

/**
 * Why a count has no value for the previous period, when that period ended before the dashboard started recording it:
 * the platform gives only today's count (no history), so the dashboard records it itself. Says since when, and for a
 * preset filter which day must be released for its comparison period to reach a recorded count (presets end on the
 * newest released day, decision #68, so the moment depends on the platform and is not predicted), with the moment that
 * day ends on the platform's clock. Null when the previous period does reach the recordings.
 */
export function countHistory(x: CountHistoryInput): { line: string; full: string } | null {
  if (!x.firstRecorded || !x.previous) return null;
  const reachable = addDays(x.firstRecorded, -RECORDED_AFTER_END_DAYS);
  if (x.previous.to >= reachable) return null;

  let releaseDay: string | null = null;
  if (x.preset !== "custom" && x.compare !== "NONE") {
    for (let i = 1, day = addDays(x.reportingDay, 1); i <= 800; i++, day = addDays(day, 1)) {
      const previous = comparisonRange(resolveRange(x.preset, day, x.options), x.compare);
      if (previous && previous.to >= reachable) {
        releaseDay = day;
        break;
      }
    }
  }
  const zone = getDisplayTimeZone();
  const since = formatCalendarDate(x.firstRecorded);
  const intro = x.snapshot
    ? `${x.platformName} gives only today's totals, so the dashboard saves them once a day, since ${since}.`
    : `${x.platformName} gives only today's count, so the dashboard records it itself, since ${since}.`;
  if (releaseDay === null) {
    return {
      line: `Recorded since ${monthDay(x.firstRecorded)}`,
      full: `${intro} Choose a period whose previous period ends after ${since} to compare.`,
    };
  }
  const ends = platformDayWindow(releaseDay, x.platformZone).end; // the day is complete when it ends on the platform's clock
  const when = zonedFormat({ weekday: "short", month: "short", day: "numeric", hour: "numeric", minute: "2-digit" }, zone).format(ends);
  return {
    // A day in a later year says which (Last 2 years compares two years later: "Nov 29, 2028", not "Nov 29").
    line: `Recorded since ${monthDay(x.firstRecorded)} · compared once ${
      releaseDay.slice(0, 4) === x.reportingDay.slice(0, 4) ? monthDay(releaseDay) : formatCalendarDate(releaseDay)
    } is ${x.snapshot ? "saved" : "released"}`,
    full: x.snapshot
      ? `${intro} The previous period has a total once the dashboard has saved ${x.platformName}'s totals for `
        + `${formatCalendarDate(releaseDay)} (that day ends ${when} ${timeZoneLabel(zone).split(" (")[0]} time).`
      : `${intro} The previous period has a count once ${x.platformName} has released its daily analytics for `
        + `${formatCalendarDate(releaseDay)} (that day ends ${when} ${timeZoneLabel(zone).split(" (")[0]} time).`,
  };
}
