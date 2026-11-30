import { expect, test } from "@playwright/test";
import {
  DEFAULT_PRESET,
  LEGACY_PRESETS,
  RANGE_PRESETS,
  autoCompareMode,
  comparisonRange,
  daysBetweenInclusive,
  lastCompleteDay,
  newestReportingDay,
  localToday,
  resolveRange,
  validateRange,
  type RangePreset,
} from "../lib/date-range";

/**
 * Date calculations of the eight presets (decisions #32, #38 and #39). Pure functions: no browser and no running stack
 * needed (`npx playwright test e2e/date-presets.spec.ts`).
 */

const range = (preset: RangePreset, today: string) => resolveRange(preset, today);

test("the filter offers exactly the eight requested ranges, in order", () => {
  expect(RANGE_PRESETS.map((p) => p.label)).toEqual([
    "Last 7 days",
    "Last 1 month",
    "Last 3 months",
    "Last 1 year",
    "Last 2 years",
    "This quarter",
    "Last quarter",
    "Custom range",
  ]);
});

test("every preset on an ordinary day (Nov 16, 2026)", () => {
  const today = "2026-11-16";
  expect(range("last7", today)).toEqual({ from: "2026-11-10", to: "2026-11-16" });
  expect(range("last1m", today)).toEqual({ from: "2026-10-17", to: "2026-11-16" });
  expect(range("last3m", today)).toEqual({ from: "2026-08-17", to: "2026-11-16" });
  expect(range("last1y", today)).toEqual({ from: "2025-11-17", to: "2026-11-16" });
  expect(range("last2y", today)).toEqual({ from: "2024-11-17", to: "2026-11-16" });
  expect(range("thisQuarter", today)).toEqual({ from: "2026-10-01", to: "2026-11-16" });
  expect(range("lastQuarter", today)).toEqual({ from: "2026-07-01", to: "2026-09-30" });
  expect(daysBetweenInclusive(range("last7", today))).toBe(7);
  expect(daysBetweenInclusive(range("last1y", today))).toBe(365);
  expect(daysBetweenInclusive(range("last2y", today))).toBe(730);
});

test("leap day (Feb 29, 2028): months and years clamp to the month's length", () => {
  const today = "2028-02-29";
  expect(range("last7", today)).toEqual({ from: "2028-02-23", to: "2028-02-29" });
  expect(range("last1m", today)).toEqual({ from: "2028-01-30", to: "2028-02-29" });
  expect(range("last1y", today)).toEqual({ from: "2027-03-01", to: "2028-02-29" });
  expect(range("last2y", today)).toEqual({ from: "2026-03-01", to: "2028-02-29" });
  expect(range("thisQuarter", today)).toEqual({ from: "2028-01-01", to: "2028-02-29" });
  expect(range("lastQuarter", today)).toEqual({ from: "2027-10-01", to: "2027-12-31" });
  // The year before a leap year's March 1 includes Feb 29.
  expect(daysBetweenInclusive(range("last1y", "2028-03-01"))).toBe(366);
  expect(daysBetweenInclusive(range("last1y", "2029-03-01"))).toBe(365);
});

test("month ends and quarter edges", () => {
  // Mar 31 − 1 month clamps to Feb 28, so the month is March itself.
  expect(range("last1m", "2026-03-31")).toEqual({ from: "2026-03-01", to: "2026-03-31" });
  expect(range("last3m", "2026-03-31")).toEqual({ from: "2026-01-01", to: "2026-03-31" });
  expect(range("last1m", "2026-05-31")).toEqual({ from: "2026-05-01", to: "2026-05-31" });
  expect(range("thisQuarter", "2026-03-31")).toEqual({ from: "2026-01-01", to: "2026-03-31" });
  // First day of a quarter and of a year.
  expect(range("thisQuarter", "2026-01-01")).toEqual({ from: "2026-01-01", to: "2026-01-01" });
  expect(range("lastQuarter", "2026-01-01")).toEqual({ from: "2025-10-01", to: "2025-12-31" });
  expect(range("lastQuarter", "2026-04-01")).toEqual({ from: "2026-01-01", to: "2026-03-31" });
  expect(range("lastQuarter", "2026-07-15")).toEqual({ from: "2026-04-01", to: "2026-06-30" });
  expect(range("last1y", "2026-01-01")).toEqual({ from: "2025-01-02", to: "2026-01-01" });
});

test("custom range: inclusive, never in the future", () => {
  const today = "2026-11-16";
  expect(resolveRange("custom", today, { from: "2026-01-01", to: "2026-01-31" })).toEqual({ from: "2026-01-01", to: "2026-01-31" });
  expect(daysBetweenInclusive({ from: "2026-01-01", to: "2026-01-31" })).toBe(31);
  expect(validateRange({ from: "2026-11-01", to: "2026-11-16" }, today)).toBeNull();
  expect(validateRange({ from: "2026-11-01", to: "2026-11-17" }, today)).toContain("future");
  expect(validateRange({ from: "2026-02-01", to: "2026-01-01" }, today)).toContain("start date");
});

test("previous period of each preset", () => {
  const today = "2026-11-16";
  const previous = (preset: RangePreset, options = {}) =>
    comparisonRange(resolveRange(preset, today, options), autoCompareMode(preset));
  expect(previous("last7")).toEqual({ from: "2026-11-03", to: "2026-11-09" });
  expect(previous("last1m")).toEqual({ from: "2026-09-16", to: "2026-10-16" });
  expect(previous("last3m")).toEqual({ from: "2026-05-17", to: "2026-08-16" });
  expect(previous("last1y")).toEqual({ from: "2024-11-17", to: "2025-11-16" });
  // The same number of days (730) just before; Feb 29, 2024 falls inside, so it starts a day after Nov 17.
  expect(previous("last2y")).toEqual({ from: "2022-11-18", to: "2024-11-16" });
  expect(previous("thisQuarter")).toEqual({ from: "2026-07-01", to: "2026-08-16" });
  expect(previous("lastQuarter")).toEqual({ from: "2026-04-01", to: "2026-06-30" });
  expect(previous("custom", { from: "2026-01-01", to: "2026-01-31" })).toEqual({ from: "2025-12-01", to: "2025-12-31" });
});

test("today is the calendar day in Phnom Penh", () => {
  // 23:59 and 00:30 in Phnom Penh (UTC+7).
  expect(localToday(new Date("2026-11-16T16:59:00Z"), "Asia/Phnom_Penh")).toBe("2026-11-16");
  expect(localToday(new Date("2026-11-16T17:30:00Z"), "Asia/Phnom_Penh")).toBe("2026-11-17");
  // A New York browser still gets Phnom Penh's day when that is the dashboard time zone.
  expect(localToday(new Date("2026-11-17T02:00:00Z"), "Asia/Phnom_Penh")).toBe("2026-11-17");
});

test("presets end on the newest complete reporting day: YouTube's yesterday in Pacific Time", () => {
  // Nov 17, 10:41 in Phnom Penh = Nov 16, 19:41 in Los Angeles: YouTube's newest complete day is Nov 15.
  const now = new Date("2026-11-17T03:41:00Z");
  const youtube = lastCompleteDay(["America/Los_Angeles"], "Asia/Phnom_Penh", now);
  expect(youtube).toBe("2026-11-15");
  expect(range("last7", youtube)).toEqual({ from: "2026-11-09", to: "2026-11-15" });
  // After 3:00 PM in Phnom Penh, Nov 16 has ended in Los Angeles too.
  expect(lastCompleteDay(["America/Los_Angeles"], "Asia/Phnom_Penh", new Date("2026-11-17T08:00:00Z"))).toBe("2026-11-16");
  // Several zones: the earliest yesterday, so no range includes a day still running somewhere.
  expect(lastCompleteDay(["Etc/UTC", "America/Los_Angeles"], "Asia/Phnom_Penh", now)).toBe("2026-11-15");
  expect(lastCompleteDay(["Etc/UTC"], "Asia/Phnom_Penh", now)).toBe("2026-11-16");
  // No account yet: yesterday in the dashboard time zone.
  expect(lastCompleteDay([], "Asia/Phnom_Penh", now)).toBe("2026-11-16");
});

test("presets end on the newest day with released analytics, never after the newest complete day", () => {
  // Nov 18, 10:19 in Phnom Penh: YouTube's newest complete day is Nov 16, but it has released analytics up to Nov 15.
  const complete = lastCompleteDay(["America/Los_Angeles"], "Asia/Phnom_Penh", new Date("2026-11-18T03:19:00Z"));
  expect(complete).toBe("2026-11-16");
  const end = newestReportingDay(complete, ["2026-11-15"]);
  expect(end).toBe("2026-11-15");
  expect(range("last7", end)).toEqual({ from: "2026-11-09", to: "2026-11-15" });
  // Once Nov 16 is released the range moves on by itself.
  expect(range("last7", newestReportingDay(complete, ["2026-11-16"]))).toEqual({ from: "2026-11-10", to: "2026-11-16" });
  // Several accounts: the newest released day among them (one account behind does not hold the others back).
  expect(newestReportingDay(complete, ["2026-11-02", "2026-11-15", null])).toBe("2026-11-15");
  // A platform with partial values for today never moves the end past the newest complete day.
  expect(newestReportingDay(complete, ["2026-11-18"])).toBe("2026-11-16");
  // No account with released daily analytics (public tracking only, or nothing synced yet): the newest complete day.
  expect(newestReportingDay(complete, [])).toBe("2026-11-16");
  expect(newestReportingDay(complete, [null, undefined])).toBe("2026-11-16");
});

test("removed presets saved by earlier versions map to the closest remaining one", () => {
  expect(DEFAULT_PRESET).toBe("last1m");
  expect(LEGACY_PRESETS).toMatchObject({
    today: "last7",
    yesterday: "last7",
    last28: "last1m",
    last30: "last1m",
    thisMonth: "last1m",
    lastMonth: "last1m",
    thisYear: "last1y",
    lastYear: "last1y",
    all: "last2y",
  });
  const offered = new Set(RANGE_PRESETS.map((p) => p.value));
  for (const target of Object.values(LEGACY_PRESETS)) expect(offered.has(target)).toBe(true);
});
