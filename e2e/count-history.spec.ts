import { expect, test } from "@playwright/test";
import { countHistory } from "../features/analytics/count-history";
import { comparisonRange, resolveRange } from "../lib/date-range";

/**
 * Counts YouTube gives only for "now" (Total subscribers, Public videos): when the previous period ended before the
 * dashboard started recording them, the card, the Reports row and the Excel reports say since when they are recorded
 * and when the previous period will have a count. Pure function, no browser (`npx playwright test e2e/count-history.spec.ts`).
 * Scenario: Nov 17, 2026; recorded since Nov 16 (YouTube's date); dashboard time zone Phnom Penh.
 */

const base = {
  platformName: "YouTube",
  firstRecorded: "2026-11-16",
  compare: "PREVIOUS_PERIOD" as const,
  options: {},
  reportingDay: "2026-11-16",
  platformZone: "America/Los_Angeles",
};

test("Last 7 days: recorded since Nov 16, compared once YouTube has released Nov 22", () => {
  const previous = comparisonRange(resolveRange("last7", "2026-11-16"), "PREVIOUS_PERIOD"); // Nov 3 – Nov 9
  const note = countHistory({ ...base, preset: "last7", previous });
  // Presets end on the newest released day (decision #68), so the note names the day YouTube must release, not a time.
  expect(note).toEqual({
    line: "Recorded since Nov 16 · compared once Nov 22 is released",
    full: "YouTube gives only today's count, so the dashboard records it itself, since Nov 16, 2026. "
      + "The previous period has a count once YouTube has released its daily analytics for Nov 22, 2026 "
      + "(that day ends Mon, Nov 23, 3:00 PM Phnom Penh time).",
  });
  // Check: with Nov 22 released, Last 7 days is Nov 16–22 and the previous period ends Nov 15; the count recorded on
  // Nov 16 is within the day after it.
  expect(comparisonRange(resolveRange("last7", "2026-11-22"), "PREVIOUS_PERIOD")?.to).toBe("2026-11-15");
});

test("Last 1 month: compared once a day about a month later is released", () => {
  const previous = comparisonRange(resolveRange("last1m", "2026-11-16"), "PREVIOUS_PERIOD");
  const note = countHistory({ ...base, preset: "last1m", previous });
  expect(note?.line).toBe("Recorded since Nov 16 · compared once Dec 15 is released");
});

test("a custom range cannot move by itself: it says to choose a later period", () => {
  const previous = { from: "2026-10-01", to: "2026-10-31" };
  const note = countHistory({ ...base, preset: "custom", options: { from: "2026-11-01", to: "2026-11-16" }, previous });
  expect(note?.line).toBe("Recorded since Nov 16");
  expect(note?.full).toContain("Choose a period whose previous period ends after Nov 16, 2026 to compare.");
});

test("no note when the previous period reaches the recordings, without a first recording, or without comparison", () => {
  expect(countHistory({ ...base, preset: "last7", previous: { from: "2026-11-09", to: "2026-11-15" } })).toBeNull();
  expect(countHistory({ ...base, firstRecorded: null, preset: "last7", previous: { from: "2026-11-03", to: "2026-11-09" } })).toBeNull();
  expect(countHistory({ ...base, preset: "last7", previous: null })).toBeNull();
});

test("TikTok (current totals only): compared once the dashboard has saved a later day", () => {
  // Totals saved since Nov 30; on TikTok's pages the presets end on the newest saved day.
  const tiktok = { ...base, platformName: "TikTok", firstRecorded: "2026-11-30", reportingDay: "2026-11-30", platformZone: "UTC", snapshot: true };
  const previous = comparisonRange(resolveRange("last7", "2026-11-30"), "PREVIOUS_PERIOD"); // Nov 17 – Nov 23
  const note = countHistory({ ...tiktok, preset: "last7", previous });
  expect(note?.line).toBe("Recorded since Nov 30 · compared once Dec 6 is saved");
  expect(note?.full).toContain("TikTok gives only today's totals, so the dashboard saves them once a day, since Nov 30, 2026.");
  expect(note?.full).toContain("The previous period has a total once the dashboard has saved TikTok's totals for Dec 6, 2026");
});

test("a comparison that moves into a later year names the year", () => {
  const tiktok = { ...base, platformName: "TikTok", firstRecorded: "2026-11-30", reportingDay: "2026-11-30", platformZone: "UTC", snapshot: true };
  const previous = comparisonRange(resolveRange("last2y", "2026-11-30"), "PREVIOUS_PERIOD");
  expect(countHistory({ ...tiktok, preset: "last2y", previous })?.line).toMatch(/^Recorded since Nov 30 · compared once Nov \d+, 2028 is saved$/);
});
