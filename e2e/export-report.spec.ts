import { expect, test } from "@playwright/test";
import { YOUTUBE_ANALYTICS_COLUMNS } from "../features/analytics/content-columns";
import { reportWorkbook, type ReportExport } from "../features/analytics/report-export";
import { reportsWorkbook } from "../features/reports/report-workbook";
import type { MetricDefinition, MetricSeries, MetricUnit } from "../lib/api-types";
import { buildXlsx } from "../lib/xlsx";

/**
 * The channel page's Excel report: what each sheet holds and how values are written. Pure functions plus an XML
 * parser in the browser: no running stack (`npx playwright test e2e/export-report.spec.ts`). Scenario: Last 7 days on
 * Nov 17, 2026, with YouTube's daily analytics released through Nov 14.
 */

const definition = (code: string, displayName: string, unit: MetricUnit = "COUNT", aggregation: MetricDefinition["aggregation"] = "SUM", description = ""): MetricDefinition => ({
  code,
  platform: "YOUTUBE",
  displayName,
  description,
  category: "VIEWS",
  scope: "ACCOUNT",
  kind: aggregation === "LAST" ? "GAUGE" : "FLOW",
  aggregation,
  unit,
  supportedPeriods: ["DAY"],
  accessRequirement: "AUTHORIZED",
  derived: false,
  dimensionKey: null,
  deprecatedOn: null,
  notes: null,
});

const views = definition("youtube.views", "Views", "COUNT", "SUM", "Number of times videos were viewed in the period.");
const watchTime = definition("youtube.watch_time", "Watch time", "MINUTES", "SUM", "Estimated minutes watched in the period.");
const duration = definition("youtube.average_view_duration", "Average view duration", "SECONDS", "NON_ADDITIVE");
const likes = definition("youtube.likes", "Likes");
const subscribers = definition("youtube.channel.subscribers", "Subscribers", "COUNT", "LAST");
const shares = definition("youtube.shares", "Shares");

const series = (code: string, points: [string, number | null][]): MetricSeries => ({
  accountId: "a",
  metricCode: code,
  unit: "COUNT",
  aggregation: "SUM",
  granularity: "DAY",
  dimensionKey: null,
  dimensionValue: null,
  points: points.map(([day, value]) => ({ periodStart: day, periodEnd: day, value, flags: [] })),
});

const days = ["2026-11-09", "2026-11-10", "2026-11-11", "2026-11-12", "2026-11-13", "2026-11-14", "2026-11-15"];
const current = { from: "2026-11-09", to: "2026-11-14" };
const previous = { from: "2026-11-03", to: "2026-11-08" };
const value = (v: number, prev: number | null) => ({
  kind: "value" as const,
  value: v,
  partialThrough: null,
  noActivity: false,
  comparison: prev === null ? { kind: "no-history" as const, range: previous } : { kind: "previous-only" as const, previous: prev, range: previous, reason: null },
});

const input: ReportExport = {
  platformName: "YouTube",
  channelName: "AMS Infotainment",
  handle: "@amsinfotainment",
  filterLabel: "Last 7 days",
  range: { from: "2026-11-09", to: "2026-11-15" },
  current,
  previous,
  releasedThrough: "2026-11-14",
  exportedAt: "Nov 17, 2026, 3:30 PM Phnom Penh time",
  derivedAllowed: false,
  cards: [
    { definition: views, comparison: undefined, state: value(7094, 6325) },
    { definition: watchTime, comparison: undefined, state: value(23715, 23068.2) },
    { definition: duration, comparison: undefined, state: value(301, 317) },
    { definition: likes, comparison: undefined, state: value(54, 48) },
    { definition: subscribers, comparison: undefined, state: value(23900, null) },
    { definition: shares, comparison: undefined, state: { kind: "pending", latestDay: "2026-11-13", latestValue: 4 } },
  ],
  groups: [
    { label: "Performance", codes: ["youtube.views", "youtube.watch_time", "youtube.average_view_duration"] },
    { label: "Engagement", codes: ["youtube.likes"] },
    { label: "Audience", codes: ["youtube.channel.subscribers"] },
  ],
  granularity: "DAY",
  columns: [views, watchTime],
  series: new Map<string, MetricSeries>([
    ["youtube.views", series("youtube.views", days.map((d, i) => [d, d <= "2026-11-14" ? 1000 + i : null]))],
    ["youtube.watch_time", series("youtube.watch_time", days.map((d) => [d, d <= "2026-11-14" ? 3390 : null]))],
  ]),
  videos: [
    {
      title: "KPOP LIFE — episode 12",
      type: "SHORT",
      publishedOn: "2026-11-15",
      link: "https://www.youtube.com/shorts/abc",
      values: { "youtube.video.views": 1520, "youtube.video.period_views": 830, "youtube.video.period_watch_time": 120, "youtube.video.average_view_duration": 45 },
    },
  ],
  videoColumns: YOUTUBE_ANALYTICS_COLUMNS,
};

/** The files of an .xlsx written with stored (uncompressed) ZIP entries. */
function unzipStored(bytes: Uint8Array): Map<string, string> {
  const files = new Map<string, string>();
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  let at = 0;
  while (view.getUint32(at, true) === 0x04034b50) {
    const size = view.getUint32(at + 18, true);
    const nameLength = view.getUint16(at + 26, true);
    const name = new TextDecoder().decode(bytes.subarray(at + 30, at + 30 + nameLength));
    files.set(name, new TextDecoder().decode(bytes.subarray(at + 30 + nameLength, at + 30 + nameLength + size)));
    at += 30 + nameLength + size;
  }
  return files;
}

const unescape = (xml: string) => xml.replace(/&quot;/g, '"').replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&amp;/g, "&");
const text = (sheet: string, ref: string) => {
  const raw = sheet.match(new RegExp(`<c r="${ref}"[^>]*t="inlineStr"><is><t xml:space="preserve">([^<]*)</t>`))?.[1];
  return raw === undefined ? undefined : unescape(raw);
};
const number = (sheet: string, ref: string) => sheet.match(new RegExp(`<c r="${ref}"[^>]*><v>([^<]*)</v>`))?.[1];
const style = (sheet: string, ref: string) => sheet.match(new RegExp(`<c r="${ref}" s="(\\d+)"`))?.[1];

const files = unzipStored(buildXlsx(reportWorkbook(input), new Date(2026, 10, 17, 15, 30)));

test("the workbook has four sheets: Summary, Day by day, Top videos and Metric guide", () => {
  expect([...files.keys()]).toEqual([
    "[Content_Types].xml", "_rels/.rels", "xl/workbook.xml", "xl/_rels/workbook.xml.rels", "xl/styles.xml",
    "xl/worksheets/sheet1.xml", "xl/worksheets/sheet2.xml", "xl/worksheets/sheet3.xml", "xl/worksheets/sheet4.xml",
  ]);
  expect(files.get("xl/workbook.xml")).toContain(
    '<sheet name="Summary" sheetId="1" r:id="rId1"/><sheet name="Day by day" sheetId="2" r:id="rId2"/>'
      + '<sheet name="Top videos" sheetId="3" r:id="rId3"/><sheet name="Metric guide" sheetId="4" r:id="rId4"/>',
  );
});

test("Summary: title, channel, period and comparison, then the cards in the page's rows", () => {
  const s = files.get("xl/worksheets/sheet1.xml")!;
  expect(text(s, "A1")).toBe("AMS Infotainment · YouTube report");
  expect(text(s, "B3")).toBe("AMS Infotainment (@amsinfotainment)");
  expect(text(s, "B4")).toBe("Last 7 days");
  expect(text(s, "B5")).toBe("Nov 9, 2026 – Nov 15, 2026");
  expect(text(s, "B6")).toBe("YouTube has released daily analytics through Nov 14, 2026; later days are not released yet");
  expect(text(s, "B7")).toBe("Nov 3, 2026 – Nov 8, 2026");
  expect(text(s, "B8")).toBe("Nov 17, 2026, 3:30 PM Phnom Penh time");
  expect(text(s, "A11")).toBe("Metric");
  expect(text(s, "B11")).toBe("This period\nNov 9, 2026 – Nov 14, 2026");
  expect(text(s, "C11")).toBe("Previous period\nNov 3, 2026 – Nov 8, 2026");
  expect(s).toContain('<pane ySplit="11" topLeftCell="A12" activePane="bottomLeft" state="frozen"/>');
  // Performance
  expect(text(s, "A12")).toBe("Performance");
  expect(style(s, "A12")).toBe("12");
  expect([text(s, "A13"), number(s, "B13"), number(s, "C13")]).toEqual(["Views", "7094", "6325"]);
  expect([text(s, "A14"), number(s, "B14"), number(s, "C14")]).toEqual(["Watch time (hours)", "395.25", "384.47"]);
  expect(text(s, "A15")).toBe("Avg. view duration");
  expect(Number(number(s, "B15"))).toBeCloseTo(301 / 86400, 10); // shown as 5m 1s
  // Engagement, Audience, then the other cards under More
  expect([text(s, "A16"), text(s, "A17"), number(s, "B17")]).toEqual(["Engagement", "Likes", "54"]);
  expect([text(s, "A18"), text(s, "A19"), number(s, "B19")]).toEqual(["Audience", "Total subscribers", "23900"]);
  expect(text(s, "D19")).toBe("Count at the end of the period (the latest retrieved count when the period ends on the newest released day). No count recorded for the previous period");
  expect([text(s, "A20"), text(s, "A21"), text(s, "D21")]).toEqual(["More", "Shares", "Not released by YouTube yet (newest day: Nov 13, 2026)"]);
  expect(s).toContain('<pageSetup orientation="landscape" fitToWidth="1" fitToHeight="0"/>');
});

test("Day by day: real dates and numbers, released days only", () => {
  const s = files.get("xl/worksheets/sheet2.xml")!;
  expect(text(s, "A1")).toBe("AMS Infotainment · day by day");
  expect([text(s, "A8"), text(s, "B8"), text(s, "C8")]).toEqual(["Date", "Views", "Watch time (hours)"]);
  expect(number(s, "A9")).toBe("46335"); // Nov 9, 2026 as an Excel date
  expect([number(s, "B9"), number(s, "C9")]).toEqual(["1000", "56.5"]);
  expect(number(s, "A14")).toBe("46340"); // Nov 14
  expect(s).not.toContain('r="A15"'); // Nov 15 is not released: no row
});

test("Top videos: each video with what every column covers, only columns with values", () => {
  const s = files.get("xl/worksheets/sheet3.xml")!;
  expect(text(s, "B7")).toBe("The most-viewed video of all time, as under Top videos on the channel page. \"In period\" columns count the selected period, up to the newest day YouTube has released.");
  expect(["A9", "B9", "C9", "D9", "E9", "F9", "G9", "H9"].map((r) => text(s, r))).toEqual([
    "Video", "Type", "Published", "Views (all time)", "Views in period", "Watch time in period (hours)", "Avg. view duration (all time)", "Link",
  ]);
  expect([text(s, "A10"), text(s, "B10"), number(s, "C10"), number(s, "D10"), number(s, "E10"), number(s, "F10")])
    .toEqual(["KPOP LIFE — episode 12", "Short", "46341", "1520", "830", "2"]);
  expect(text(s, "H10")).toBe("https://www.youtube.com/shorts/abc");
});

test("Metric guide: what each metric means, how a period's value is made and how it is shown", () => {
  const s = files.get("xl/worksheets/sheet4.xml")!;
  expect(["A3", "B3", "C3", "D3"].map((r) => text(s, r))).toEqual(["Metric", "What it means", "For a period", "Shown as"]);
  expect(["A4", "B4", "C4", "D4"].map((r) => text(s, r))).toEqual(["Views", "Number of times videos were viewed in the period.", "Total for the period", "Number"]);
  expect(["A5", "C5", "D5"].map((r) => text(s, r))).toEqual(["Watch time (hours)", "Total for the period", "Hours"]);
  expect(["A6", "C6", "D6"].map((r) => text(s, r))).toEqual(["Avg. view duration", "The platform's own value for the period", "Minutes and seconds"]);
  expect(["A8", "C8"].map((r) => text(s, r))).toEqual(["Total subscribers", "Count at the end of the period (the latest retrieved count when the period ends on the newest released day)"]);
});

test("without videos the Top videos sheet says why, and every other sheet is still there", () => {
  const sheets = reportWorkbook({ ...input, videos: null });
  expect(sheets.map((s) => s.name)).toEqual(["Summary", "Day by day", "Top videos", "Metric guide"]);
  expect(sheets[2]!.rows.flat()).toContain("The videos could not be loaded. Export again to include them.");
});

test("every part of the workbook is well-formed XML", async ({ page }) => {
  const errors = await page.evaluate((xml) => xml.map((x) => new DOMParser().parseFromString(x, "application/xml")
    .getElementsByTagName("parsererror").length), [...files.values()]);
  expect(errors).toEqual([...files.values()].map(() => 0));
});

// ---- Reports page ----------------------------------------------------------------------------------------------

test("Reports: one section per account, YouTube without a change, a side-by-side sheet for two accounts", () => {
  const account = (id: string, displayName: string, handle: string) => ({
    id, platform: "YOUTUBE" as const, accountType: "YOUTUBE_CHANNEL" as const, accessMode: "AUTHORIZED" as const,
    externalAccountId: id, displayName, handle, avatarUrl: null, status: "ACTIVE" as const, statusReason: null,
    availablePermissions: [], connectionId: null, reportingTimezone: "America/Los_Angeles", lastSuccessfulSyncAt: null,
    historyAvailableFrom: null, dataAvailableThrough: null, createdAt: "2026-11-17T00:00:00Z", owner: null,
    description: null, countryCode: null, platformCreatedOn: null,
  }) as unknown as import("../lib/api-types").Account;
  const ams = account("a", "AMS Infotainment", "@amsinfotainment");
  const visal = account("b", "Soeurn Visal8", "@visalsoeurn8");
  const row = (accountId: string, metricCode: string, unit: MetricUnit, current: number, prev: number) => ({
    accountId, accountName: null, metricCode, metricName: metricCode, platform: "YOUTUBE" as const, unit, mode: "PREVIOUS_PERIOD" as const,
    current: { from: "2026-10-17", to: "2026-11-16", value: current, coverage: 1, flags: ["DERIVED_VALUE_SUPPRESSED" as const] },
    previous: { from: "2026-09-16", to: "2026-10-16", value: prev, coverage: 1, flags: [] },
    absoluteChange: null, percentChange: null, changeSuppressedReason: "YouTube policy",
  }) as unknown as import("../lib/api-types").Comparison;
  const input = {
    accounts: [ams, visal],
    rows: [
      row("a", "youtube.views", "COUNT", 25000, 24000),
      row("a", "youtube.watch_time", "MINUTES", 90000, 85000),
      row("b", "youtube.views", "COUNT", 300, 250),
    ],
    definitions: new Map([[views.code, views], [watchTime.code, watchTime]]),
    filterLabel: "Last 1 month",
    range: { from: "2026-10-17", to: "2026-11-16" },
    previous: { from: "2026-09-16", to: "2026-10-16" },
    exportedAt: "Nov 17, 2026, 3:30 PM Phnom Penh time",
    notes: () => ["Change hidden (YouTube policy)"],
  };
  const sheets = reportsWorkbook(input);
  expect(sheets.map((s) => s.name)).toEqual(["Report", "Side by side", "Metric guide"]);

  const reportFiles = unzipStored(buildXlsx(sheets));
  const s = reportFiles.get("xl/worksheets/sheet1.xml")!;
  expect(text(s, "A1")).toBe("Platform Data report");
  expect(text(s, "B3")).toBe("AMS Infotainment (@amsinfotainment), YouTube; Soeurn Visal8 (@visalsoeurn8), YouTube");
  expect(text(s, "B4")).toBe("Last 1 month");
  expect(text(s, "B5")).toBe("Oct 17, 2026 – Nov 16, 2026");
  expect(text(s, "B6")).toBe("Sep 16, 2026 – Oct 16, 2026");
  expect(text(s, "B8")).toBe("YouTube's API policy does not allow calculated changes, so YouTube rows show both periods' values without a change.");
  expect(["A10", "B10", "C10", "D10"].map((r) => text(s, r))).toEqual([
    "Metric", "This period\nOct 17, 2026 – Nov 16, 2026", "Previous period\nSep 16, 2026 – Oct 16, 2026", undefined,
  ]); // no Change column for YouTube, no Note column when the only note is the policy
  expect(text(s, "A11")).toBe("AMS Infotainment · YouTube");
  expect([text(s, "A12"), number(s, "B12"), number(s, "C12")]).toEqual(["Views", "25000", "24000"]);
  expect([text(s, "A13"), number(s, "B13"), number(s, "C13")]).toEqual(["Watch time (hours)", "1500", "1416.67"]);
  expect(text(s, "A14")).toBe("Soeurn Visal8 · YouTube");
  expect([text(s, "A15"), number(s, "B15")]).toEqual(["Views", "300"]);

  const side = reportFiles.get("xl/worksheets/sheet2.xml")!;
  expect(["A5", "B5", "C5"].map((r) => text(side, r))).toEqual(["Metric", "AMS Infotainment", "Soeurn Visal8"]);
  expect([text(side, "A6"), number(side, "B6"), number(side, "C6")]).toEqual(["Views", "25000", "300"]);
  expect([text(side, "A7"), number(side, "B7"), number(side, "C7")]).toEqual(["Watch time (hours)", "1500", undefined]);

  const single = reportsWorkbook({ ...input, accounts: [ams], rows: input.rows.slice(0, 2) });
  expect(single.map((x) => x.name)).toEqual(["Report", "Metric guide"]);
  expect(single[0]!.rows[0]).toEqual([{ value: "AMS Infotainment · report", style: "title" }]);
});
