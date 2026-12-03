import { expect, test } from "@playwright/test";
import { newestRate, rateBuckets, signedTicks, snapshotBuckets } from "../features/analytics/snapshot-series";

/**
 * TikTok returns current totals only; the dashboard saves them once a day. Its Change and Rate charts are built from
 * those saved days: a change needs a saved total on a day and on the day before, a rate needs engagements and views of
 * the same day. Gaps are never bridged. Pure functions, no browser (`npx playwright test e2e/snapshot-series.spec.ts`).
 */

// Followers saved on Nov 29, Nov 30, Dec 1 and Dec 3 (no sync on Dec 2).
const followers = new Map([
  ["2026-11-29", 1000],
  ["2026-11-30", 1010],
  ["2026-12-01", 1004],
  ["2026-12-03", 1030],
]);

test("daily change: only days with a saved total on the day and the day before", () => {
  const rows = snapshotBuckets(followers, "2026-11-30", "2026-12-03", "DAY", "change");
  expect(rows.map((r) => r.value)).toEqual([10, -6, null, null]);
  expect(rows.map((r) => r.measured)).toEqual([1, 1, 0, 0]);
});

test("weekly change adds up the measured days and says how many were measured", () => {
  // Week of Monday Nov 30: Nov 30 (+10) and Dec 1 (−6) are measured; Dec 2–3 are not (no total on Dec 2).
  const [week] = snapshotBuckets(followers, "2026-11-30", "2026-12-06", "WEEK", "change");
  expect(week).toEqual({ from: "2026-11-30", to: "2026-12-06", value: 4, measured: 2, days: 7 });
});

test("weekly total: the newest saved total of each week", () => {
  const rows = snapshotBuckets(followers, "2026-11-23", "2026-12-06", "WEEK", "total");
  expect(rows.map((r) => [r.from, r.value])).toEqual([
    ["2026-11-23", 1000],
    ["2026-11-30", 1030],
  ]);
});

test("engagement rate: engagements and views of the same day only", () => {
  const engagements = new Map([
    ["2026-11-30", 7_000],
    ["2026-12-01", 7_200],
  ]);
  const views = new Map([
    ["2026-11-30", 100_000],
    // No views total on Dec 1: that day has no rate, the newest rate is Nov 30's.
  ]);
  expect(newestRate(engagements, views, "2026-11-30", "2026-12-01")).toEqual({ value: 0.07, day: "2026-11-30" });
  expect(rateBuckets(engagements, views, "2026-11-30", "2026-12-01", "DAY").map((r) => r.value)).toEqual([0.07, null]);
  expect(newestRate(engagements, new Map([["2026-11-30", 0]]), "2026-11-30", "2026-11-30")).toBeNull();
});

test("change axis: round steps that always include zero", () => {
  expect(signedTicks([170, 92, -163], true)).toEqual([-200, -100, 0, 100, 200]);
  expect(signedTicks([535, 220, 45], true)).toEqual([0, 200, 400, 600]);
  expect(signedTicks([3, 1], true)).toEqual([0, 1, 2, 3]);
  expect(signedTicks([0], true)).toEqual([0, 1]);
  expect(signedTicks([-40, -12], true)).toEqual([-40, -30, -20, -10, 0]);
});
