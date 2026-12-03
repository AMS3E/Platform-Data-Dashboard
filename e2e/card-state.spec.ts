import { expect, test } from "@playwright/test";
import { cardState, pendingSince } from "../features/analytics/components/channel/metric-state";
import { KPI_GROUPS, withoutHidden } from "../features/analytics/components/channel/kpi-preferences";
import type { Comparison, MetricCapability, MetricDefinition, MetricSeries } from "../lib/api-types";

/**
 * What a metric card says for each data state (Available, Pending, Syncing, Unsupported, Permission required, Failed,
 * No activity). Pure functions: no browser and no running stack (`npx playwright test e2e/card-state.spec.ts`).
 * The scenario is the one from 16 November 2026: YouTube has published daily analytics up to 13 November.
 */

const definition = (code: string, aggregation: MetricDefinition["aggregation"] = "SUM"): MetricDefinition => ({
  code,
  platform: "YOUTUBE",
  displayName: code,
  description: "",
  category: "VIEWS",
  scope: "ACCOUNT",
  kind: aggregation === "LAST" ? "GAUGE" : "FLOW",
  aggregation,
  unit: "COUNT",
  supportedPeriods: ["DAY"],
  accessRequirement: "AUTHORIZED",
  derived: false,
  dimensionKey: null,
  deprecatedOn: null,
  notes: null,
});

const capability = (overrides: Partial<MetricCapability> = {}): MetricCapability => ({
  metricCode: "youtube.views",
  available: true,
  reason: null,
  state: "AVAILABLE",
  firstDate: "2021-08-09",
  latestDate: "2026-11-13",
  expectedBy: null,
  ...overrides,
});

const comparison = (value: number | null, from: string, to: string): Comparison => ({
  accountId: "a",
  accountName: "AMS Infotainment",
  metricCode: "youtube.views",
  metricName: "Views",
  platform: "YOUTUBE",
  unit: "COUNT",
  mode: "NONE",
  current: { from, to, value, coverage: 1, flags: [] },
  previous: null,
  absoluteChange: null,
  percentChange: null,
  changeSuppressedReason: null,
});

const series = (points: [string, number | null][]): MetricSeries => ({
  accountId: "a",
  metricCode: "youtube.views",
  unit: "COUNT",
  aggregation: "SUM",
  granularity: "DAY",
  dimensionKey: null,
  dimensionValue: null,
  points: points.map(([day, value]) => ({ periodStart: day, periodEnd: day, value, flags: [] })),
});

const oneDay = { from: "2026-11-16", to: "2026-11-16" };
const last7 = { from: "2026-11-10", to: "2026-11-16" };
const base = { compareOn: false, latestValue: null, syncing: false, loading: false };

test("A one-day custom range YouTube has not published yet: pending, with the newest published day's value, never zero", () => {
  const state = cardState({
    ...base,
    definition: definition("youtube.views"),
    capability: capability(),
    comparison: comparison(null, oneDay.from, oneDay.to),
    series: series([["2026-11-16", null]]),
    range: oneDay,
    latestValue: 1132,
  });
  expect(state).toEqual({ kind: "pending", latestDay: "2026-11-13", latestValue: 1132 });
  expect(pendingSince(capability(), oneDay)).toBe("2026-11-13");
});

test("Last 7 days covers the published days only and says through which day", () => {
  const state = cardState({
    ...base,
    definition: definition("youtube.views"),
    capability: capability(),
    comparison: comparison(4658, "2026-11-10", "2026-11-13"),
    series: undefined,
    range: last7,
  });
  expect(state).toMatchObject({ kind: "value", value: 4658, partialThrough: "2026-11-13", noActivity: false });
  expect(pendingSince(capability(), last7)).toBeNull();
});

test("each metric uses its own newest day: impressions published later than views are not pending", () => {
  const impressions = capability({ metricCode: "youtube.impressions", latestDate: "2026-11-15" });
  const state = cardState({
    ...base,
    definition: definition("youtube.impressions"),
    capability: impressions,
    comparison: comparison(null, "2026-11-14", "2026-11-14"),
    series: undefined,
    range: { from: "2026-11-14", to: "2026-11-14" },
  });
  expect(state).toEqual({ kind: "no-data", reason: null });
  expect(pendingSince(impressions, { from: "2026-11-14", to: "2026-11-14" })).toBeNull();
});

test("a metric whose first report has not arrived waits for it, with the expected day", () => {
  const impressions = capability({
    metricCode: "youtube.impressions",
    state: "PENDING",
    firstDate: null,
    latestDate: null,
    expectedBy: "2026-11-18",
    reason: "YouTube delivers impressions as daily report files.",
  });
  const state = cardState({ ...base, definition: definition("youtube.impressions"), capability: impressions, comparison: undefined, series: undefined, range: last7 });
  expect(state).toEqual({ kind: "awaiting", reason: "YouTube delivers impressions as daily report files.", expectedBy: "2026-11-18" });
  // A running sync does not bring a report file: the card keeps waiting for it.
  expect(cardState({ ...base, syncing: true, definition: definition("youtube.impressions"), capability: impressions, comparison: undefined, series: undefined, range: last7 }))
    .toEqual({ kind: "awaiting", reason: "YouTube delivers impressions as daily report files.", expectedBy: "2026-11-18" });
  // A metric read for the first time by the running sync (the history import) says it is syncing.
  const importing = capability({ state: "PENDING", firstDate: null, latestDate: null, reason: "Importing the history from YouTube." });
  expect(cardState({ ...base, syncing: true, definition: definition("youtube.views"), capability: importing, comparison: undefined, series: undefined, range: last7 }))
    .toEqual({ kind: "syncing" });
});

test("permission required and unsupported come with their reason, even while loading", () => {
  const permission = capability({ state: "PERMISSION_REQUIRED", available: false, reason: "Sign in as the owner." });
  expect(cardState({ ...base, loading: true, definition: definition("youtube.impressions"), capability: permission, comparison: undefined, series: undefined, range: last7 }))
    .toEqual({ kind: "permission", reason: "Sign in as the owner." });
  const unsupported = capability({ state: "UNSUPPORTED", available: false, reason: "Not for this account type." });
  expect(cardState({ ...base, definition: definition("x"), capability: unsupported, comparison: undefined, series: undefined, range: last7 }))
    .toEqual({ kind: "unsupported", reason: "Not for this account type." });
});

test("a failed read shows the failure for days not stored, and stored values stay visible", () => {
  const failed = capability({ state: "FAILED", reason: "YouTube Analytics answered HTTP 500." });
  expect(cardState({ ...base, definition: definition("youtube.views"), capability: failed, comparison: comparison(null, oneDay.from, oneDay.to), series: undefined, range: oneDay }))
    .toEqual({ kind: "failed", reason: "YouTube Analytics answered HTTP 500." });
  expect(cardState({ ...base, definition: definition("youtube.views"), capability: failed, comparison: comparison(1132, "2026-11-13", "2026-11-13"), series: undefined, range: { from: "2026-11-13", to: "2026-11-13" } }))
    .toMatchObject({ kind: "value", value: 1132 });
});

test("a reported zero is a value with no activity; a missing value is not", () => {
  const comments = capability({ metricCode: "youtube.comments" });
  expect(cardState({ ...base, definition: definition("youtube.comments"), capability: comments, comparison: comparison(0, "2026-11-11", "2026-11-13"), series: undefined, range: { from: "2026-11-11", to: "2026-11-13" } }))
    .toMatchObject({ kind: "value", value: 0, noActivity: true });
  const noData = capability({ metricCode: "youtube.dislikes", state: "NO_DATA", firstDate: null, latestDate: null, reason: "YouTube has not returned any value for this metric yet." });
  expect(cardState({ ...base, definition: definition("youtube.dislikes"), capability: noData, comparison: comparison(null, last7.from, last7.to), series: undefined, range: last7 }))
    .toEqual({ kind: "no-data", reason: "YouTube has not returned any value for this metric yet." });
});

test("averages are never taken from a single day of a longer period, counts use the latest recording", () => {
  const average = definition("youtube.average_view_duration", "NON_ADDITIVE");
  expect(cardState({ ...base, definition: average, capability: capability(), comparison: comparison(null, last7.from, last7.to), series: series([["2026-11-13", 333]]), range: last7 }))
    .toEqual({ kind: "no-data", reason: null });
  const subscribers = definition("youtube.channel.subscribers", "LAST");
  expect(cardState({ ...base, definition: subscribers, capability: capability({ latestDate: "2026-11-16" }), comparison: undefined, series: series([["2026-11-16", 23900]]), range: oneDay }))
    .toMatchObject({ kind: "value", value: 23900, partialThrough: null, noActivity: false });
});

test("a card waiting for its first report file is hidden and the next row's first card takes its place", () => {
  const rows = withoutHidden(KPI_GROUPS.YOUTUBE, new Set(["youtube.impressions"]))!;
  expect(rows[0]).toEqual({
    label: "Performance",
    codes: ["youtube.views", "youtube.watch_time", "youtube.average_view_duration", "youtube.engaged_views"],
  });
  expect(rows[1]).toEqual({ label: "Engagement", codes: ["youtube.average_view_percentage", "youtube.likes", "youtube.comments"] });
  // Once impressions have data, nothing is hidden and the rows are the recommended ones.
  expect(withoutHidden(KPI_GROUPS.YOUTUBE, new Set())).toBe(KPI_GROUPS.YOUTUBE);
});

test("Facebook Viewers (unique per day) show the newest day of the period, never a summed or missing total", () => {
  const viewers = definition("facebook.viewers", "NON_ADDITIVE");
  const notForRange = (from: string, to: string): Comparison => ({
    ...comparison(null, from, to),
    metricCode: "facebook.viewers",
    current: { from, to, value: null, coverage: 1, flags: ["NOT_AVAILABLE_FOR_RANGE"] },
  });
  const daily = cardState({
    ...base,
    definition: viewers,
    capability: capability({ metricCode: "facebook.viewers", latestDate: "2026-11-15" }),
    comparison: notForRange(last7.from, last7.to),
    series: series([["2026-11-14", 640], ["2026-11-15", 702], ["2026-11-16", null]]),
    range: last7,
  });
  expect(daily).toEqual({ kind: "per-day", day: "2026-11-15", value: 702 });

  // Weekly buckets carry no unique total: the newest stored day's value is used when it falls in the period.
  const weekly = cardState({
    ...base,
    definition: viewers,
    capability: capability({ metricCode: "facebook.viewers", latestDate: "2026-11-15" }),
    comparison: notForRange(last7.from, last7.to),
    series: undefined,
    range: last7,
    latestValue: 702,
  });
  expect(weekly).toEqual({ kind: "per-day", day: "2026-11-15", value: 702 });
});

test("a new range keeps loading until its period value arrives, even when its daily series came first", () => {
  // The daily series of a new range usually arrives before the period totals (YouTube's are read live): the card waits
  // instead of saying "no data" (or showing the previous range's value, as it did before 2026-12-01).
  const views = definition("youtube.views");
  expect(cardState({ ...base, loading: true, definition: views, capability: capability(), comparison: undefined, series: series([["2026-11-13", 900]]), range: last7 }))
    .toEqual({ kind: "loading" });
  // A recorded count can be read from the series meanwhile.
  const subscribers = definition("youtube.channel.subscribers", "LAST");
  expect(cardState({ ...base, loading: true, definition: subscribers, capability: capability({ latestDate: "2026-11-16" }), comparison: undefined, series: series([["2026-11-16", 23900]]), range: last7 }))
    .toMatchObject({ kind: "value", value: 23900 });
});

test("an account that stopped sending data: later periods are empty, not pending", () => {
  // AMS Sports (Google Analytics 4): nothing since Jun 19, 2026. Last 7 days in November is not "pending".
  const sessions = definition("ga4.sessions");
  const stoppedCapability = capability({ firstDate: "2026-05-22", latestDate: "2026-06-19" });
  const november = { from: "2026-11-23", to: "2026-11-29" };
  expect(cardState({ ...base, stopped: true, definition: sessions, capability: stoppedCapability, comparison: comparison(null, november.from, november.to), series: undefined, range: november }))
    .toEqual({ kind: "no-data", reason: "No data since Jun 19, 2026." });
  // An account still sending data waits for the platform as before.
  expect(cardState({ ...base, definition: sessions, capability: stoppedCapability, comparison: comparison(null, november.from, november.to), series: undefined, range: november }))
    .toMatchObject({ kind: "pending", latestDay: "2026-06-19" });
});
