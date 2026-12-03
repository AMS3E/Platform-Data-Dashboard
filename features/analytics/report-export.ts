import type { Comparison, ContentType, Granularity, MetricDefinition, MetricSeries, MetricUnit } from "@/lib/api-types";
import type { DateRange } from "@/lib/date-range";
import { formatCalendarDate, formatRange } from "@/lib/format";
import { excelDate, excelDuration, type XlsxCell, type XlsxSheet, type XlsxStyle } from "@/lib/xlsx";
import type { ContentColumn } from "./content-columns";
import { CARD_LABELS } from "./components/channel/kpi-preferences";
import type { CardState } from "./components/channel/metric-state";

/** Column title: the card's name, with the unit when it is not obvious ("Watch time (hours)"). */
export function metricHeader(definition: MetricDefinition): string {
  const name = CARD_LABELS[definition.code] ?? definition.displayName;
  return definition.unit === "MINUTES" ? `${name} (hours)` : name;
}

/** One row per day, week, month or quarter, with one value per metric (the series the chart and table use). */
export function periodRows(columns: MetricDefinition[], series: Map<string, MetricSeries>) {
  const base = columns.map((c) => series.get(c.code)).find((s) => s && s.points.length > 0);
  if (!base) return [];
  return base.points.map((point, index) => {
    const values: Record<string, number | null> = {};
    let provisional = false;
    for (const column of columns) {
      const p = series.get(column.code)?.points[index];
      values[column.code] = p && p.periodStart === point.periodStart ? p.value : null;
      if (p?.flags.includes("PROVISIONAL")) provisional = true;
    }
    return { from: point.periodStart, to: point.periodEnd, provisional, values };
  });
}

/** The period rows without empty days and without metrics that have no value at all. */
export function periodTable(columns: MetricDefinition[], series: Map<string, MetricSeries>) {
  const rows = periodRows(columns, series).sort((a, b) => a.from.localeCompare(b.from));
  const has = (v: number | null | undefined) => v !== null && v !== undefined;
  const used = columns.filter((c) => rows.some((r) => has(r.values[c.code])));
  return { columns: used, rows: rows.filter((r) => used.some((c) => has(r.values[c.code]))) };
}

const PERIOD_HEADERS: Record<Granularity, string> = { DAY: "Date", WEEK: "Week starting", MONTH: "Month", QUARTER: "Quarter" };
export const PERIOD_SHEETS: Record<Granularity, string> = {
  DAY: "Day by day",
  WEEK: "Week by week",
  MONTH: "Month by month",
  QUARTER: "Quarter by quarter",
};

const quarterLabel = (from: string) => `${from.slice(0, 4)} Q${Math.floor((Number(from.slice(5, 7)) - 1) / 3) + 1}`;

// ---- Summary lines -------------------------------------------------------------------------------------------

interface SummaryLine {
  definition: MetricDefinition;
  value: number | null;
  previous: number | null;
  /** The change in percent as the backend calculated it (platforms whose policy allows it); null for YouTube. */
  changePercent: number | null;
  note: string;
}

type ReportCard = {
  definition: MetricDefinition;
  state: CardState;
  comparison: Comparison | undefined;
  /** For a count recorded only from a later day than the previous period: the sentence saying so (count-history.ts). */
  history?: string | null;
};

function summaryLine({ definition, state, history }: ReportCard, platform: string, current: DateRange, comparing: boolean): SummaryLine {
  const count = definition.aggregation === "LAST";
  const line: SummaryLine = { definition, value: null, previous: null, changePercent: null, note: "" };
  const notes: string[] = [];
  switch (state.kind) {
    case "value": {
      line.value = state.value;
      if (count && !history) notes.push("Count at the end of the period (the latest retrieved count when the period ends on the newest released day)");
      else if (state.partialThrough && state.partialThrough !== current.to) notes.push(`Through ${formatCalendarDate(state.partialThrough)}`);
      const c = state.comparison;
      if (c.kind === "change" || c.kind === "previous-only") {
        line.previous = c.previous;
        if (c.kind === "change" && c.percent !== null) line.changePercent = c.percent;
      } else if (comparing && (c.kind === "no-history" || c.kind === "unavailable")) {
        notes.push(count ? (history ?? "No count recorded for the previous period") : "No data for the previous period");
      }
      break;
    }
    case "pending":
      notes.push(`Not released by ${platform} yet (newest day: ${formatCalendarDate(state.latestDay)})`);
      break;
    case "awaiting":
      notes.push(`Waiting for ${platform}'s first report`);
      break;
    case "syncing":
      notes.push("Being imported right now");
      break;
    case "failed":
      notes.push("Could not be read; retried automatically");
      break;
    case "permission":
      notes.push("Needs more permissions");
      break;
    case "unsupported":
      notes.push(`Not provided by ${platform} for this account`);
      break;
    case "not-recorded":
      notes.push(state.since ? `Recorded from ${formatCalendarDate(state.since)}` : "Not recorded in this period");
      break;
    case "per-day":
      line.value = state.value;
      notes.push(
        state.day
          ? `${platform}'s count for ${formatCalendarDate(state.day)}; counted per day, so no total for the period`
          : `Counted per day by ${platform}; no total for the period`,
      );
      break;
    case "no-data":
      notes.push(state.reason ?? "No data for this period");
      break;
    case "loading":
      notes.push("Still loading");
      break;
  }
  line.note = notes.join(". ");
  return line;
}

// ---- Cells -----------------------------------------------------------------------------------------------------

/** A value as a typed Excel cell: real numbers with the format the cards use (1,234 · hours · 5m 1s · 27.6%). */
export function excelValue(value: number | null | undefined, unit: MetricUnit): XlsxCell {
  if (value === null || value === undefined || !Number.isFinite(value)) return null;
  const typed: Record<MetricUnit, [number, XlsxStyle]> = {
    COUNT: [Math.round(value), "integer"],
    MINUTES: [Math.round((value / 60) * 100) / 100, "decimal"],
    SECONDS: [excelDuration(value), "duration"],
    RATIO: [value, "percent"],
    CURRENCY: [value, "decimal"],
  };
  const [v, style] = typed[unit];
  return { value: v, style };
}

function excelPeriod(from: string, granularity: Granularity): XlsxCell {
  if (granularity === "QUARTER") return quarterLabel(from);
  return { value: excelDate(from), style: granularity === "MONTH" ? "month" : "date" };
}

export const changeText = (percent: number | null) => (percent === null ? null : `${percent > 0 ? "+" : ""}${Math.round(percent * 1000) / 10}%`);
export const title = (text: string): XlsxCell => ({ value: text, style: "title" });
export const label = (text: string): XlsxCell => ({ value: text, style: "label" });
export const section = (text: string): XlsxCell => ({ value: text, style: "section" });
export const note = (text: string): XlsxCell => ({ value: text, style: "note" });
export const header = (text: string, numbers = false): XlsxCell => ({ value: text, style: numbers ? "headerNumber" : "header" });

const SHOWN_AS: Record<MetricUnit, string> = {
  COUNT: "Number",
  MINUTES: "Hours",
  SECONDS: "Minutes and seconds",
  RATIO: "Percent",
  CURRENCY: "Amount",
};
const PERIOD_VALUE: Record<MetricDefinition["aggregation"], string> = {
  SUM: "Total for the period",
  LAST: "Count at the end of the period (the latest retrieved count when the period ends on the newest released day)",
  NON_ADDITIVE: "The platform's own value for the period",
  RATIO: "The platform's own value for the period",
};

const CONTENT_TYPES: Record<ContentType, string> = {
  VIDEO: "Video",
  SHORT: "Short",
  LIVE: "Live",
  POST: "Post",
  REEL: "Reel",
  WEB_PAGE: "Page",
};

/** A video column's title with what it covers: "Views in period", "Likes (all time)", "Watch time in period (hours)". */
function videoHeader(column: ContentColumn): string {
  const base = column.label.replace(/^Subs /, "Subscribers ").replace(/^Avg\. duration$/, "Avg. view duration").replace(/^Avg\. % viewed$/, "Avg. viewed %");
  const covered = column.kind === "period"
    ? (/in period$/.test(base) ? base : `${base} in period`)
    : column.kind === "day" ? `${base} (latest day)` : `${base} (all time)`;
  return column.unit === "MINUTES" ? `${covered} (hours)` : covered;
}

// ---- Workbook --------------------------------------------------------------------------------------------------

export interface ReportVideo {
  title: string;
  type: ContentType;
  /** The day it was published, in the dashboard's time zone (ISO date). */
  publishedOn: string | null;
  link: string | null;
  values: Record<string, number | null>;
}

export interface ReportExport {
  platformName: string;
  channelName: string;
  /** "@handle", when the channel has one. */
  handle: string | null;
  /** The date filter's name ("Last 7 days", "Custom range"). */
  filterLabel: string;
  /** The whole selected period. */
  range: DateRange;
  /** The days the cards' daily values cover (the released days of the selected period). */
  current: DateRange;
  /** The days they are compared with, or null without comparison. */
  previous: DateRange | null;
  /** Newest day the platform has released daily analytics for, when the period runs past it. */
  releasedThrough: string | null;
  /** When the file was made, in the dashboard's time zone ("Nov 17, 2026, 3:30 PM Phnom Penh time"). */
  exportedAt: string;
  /** Whether the platform's policy allows calculated changes (YouTube: no, so no change column). */
  derivedAllowed: boolean;
  /** The overview cards in their order, as shown, and the page's rows of cards (Performance, Engagement, …). */
  cards: ReportCard[];
  groups: { label: string; codes: string[] }[] | undefined;
  granularity: Granularity;
  /** Metrics of the period sheet, and their series. */
  columns: MetricDefinition[];
  series: Map<string, MetricSeries>;
  /** The videos of the channel page's Top videos table (most viewed first), or null when they could not be loaded. */
  videos: ReportVideo[] | null;
  videoColumns: ContentColumn[];
}

/**
 * The Excel report of the selected date filter, in four sheets:
 * - Summary: title, channel, period, comparison, then the cards' values in the page's rows (Performance, Engagement, …);
 * - Day by day (or week, month, quarter): one row per period, one column per metric;
 * - Top videos: the videos of the Top videos table with their numbers;
 * - Metric guide: what each metric means and how it is shown.
 * Bold headers, column widths, frozen header rows, real dates and numbers in the cards' formats, printable on landscape
 * pages. Values are the platform's own; nothing is estimated, and for YouTube no change is calculated.
 */
export function reportWorkbook(x: ReportExport): XlsxSheet[] {
  const channel = x.handle ? `${x.channelName} (${x.handle})` : x.channelName;
  const released = x.releasedThrough
    ? `${x.platformName} has released daily analytics through ${formatCalendarDate(x.releasedThrough)}; later days are not released yet`
    : null;
  const info: XlsxCell[][] = [
    [label("Channel"), channel],
    [label("Date filter"), x.filterLabel],
    [label("Period"), formatRange(x.range.from, x.range.to)],
    ...(released ? [[label("Released"), released]] : []),
  ];
  return [summarySheet(x, channel, info), periodSheet(x, info), videosSheet(x, info), guideSheet(x)];
}

function summarySheet(x: ReportExport, channel: string, info: XlsxCell[][]): XlsxSheet {
  const comparing = !!x.previous;
  const withChange = comparing && x.derivedAllowed;
  const lines = x.cards.map((card) => summaryLine(card, x.platformName, x.current, comparing));
  const withNote = lines.some((l) => l.note !== "");
  const top: XlsxCell[][] = [
    [title(`${x.channelName} · ${x.platformName} report`)],
    [],
    ...info,
    ...(x.previous ? [[label("Compared with"), formatRange(x.previous.from, x.previous.to)]] : []),
    [label("Exported"), x.exportedAt],
    ...(!x.derivedAllowed
      ? [[label("Note"), `Values are ${x.platformName}'s own. ${x.platformName}'s API policy does not allow calculated changes, so none are shown.`]]
      : []),
    [],
  ];
  const head: XlsxCell[] = [header("Metric"), header(`This period\n${formatRange(x.current.from, x.current.to)}`, true)];
  if (x.previous) head.push(header(`Previous period\n${formatRange(x.previous.from, x.previous.to)}`, true));
  if (withChange) head.push(header("Change", true));
  if (withNote) head.push(header("Note"));

  const lineRow = (l: SummaryLine): XlsxCell[] => {
    const row: XlsxCell[] = [metricHeader(l.definition), excelValue(l.value, l.definition.unit)];
    if (x.previous) row.push(excelValue(l.previous, l.definition.unit));
    if (withChange) row.push(changeText(l.changePercent));
    if (withNote) row.push(l.note ? note(l.note) : null);
    return row;
  };
  // The page's rows of cards (Performance, Engagement, Audience, Content), then the other chosen cards.
  const byCode = new Map(lines.map((l) => [l.definition.code, l]));
  const body: XlsxCell[][] = [];
  const placed = new Set<string>();
  for (const group of x.groups ?? []) {
    const groupLines = group.codes.map((c) => byCode.get(c)).filter((l): l is SummaryLine => !!l);
    if (groupLines.length === 0) continue;
    body.push([section(group.label)], ...groupLines.map(lineRow));
    groupLines.forEach((l) => placed.add(l.definition.code));
  }
  const rest = lines.filter((l) => !placed.has(l.definition.code));
  if (rest.length > 0) body.push(...(placed.size > 0 ? [[section("More")]] : []), ...rest.map(lineRow));

  const metricWidth = Math.max(20, ...lines.map((l) => metricHeader(l.definition).length + 3));
  return {
    name: "Summary",
    rows: [...top, head, ...body],
    widths: [metricWidth, 26, ...(x.previous ? [26] : []), ...(withChange ? [10] : []), ...(withNote ? [62] : [])],
    freezeBelowRow: top.length + 2,
    rowHeights: { 1: 24, [top.length + 1]: 32 },
    landscape: true,
  };
}

function periodSheet(x: ReportExport, info: XlsxCell[][]): XlsxSheet {
  const name = PERIOD_SHEETS[x.granularity];
  const table = periodTable(x.columns, x.series);
  const top: XlsxCell[][] = [[title(`${x.channelName} · ${name.toLowerCase()}`)], [], ...info, []];
  const rows: XlsxCell[][] = table.rows.length === 0
    ? [...top, [note(`No ${name.toLowerCase()} values in this period yet.`)]]
    : [
        ...top,
        [header(PERIOD_HEADERS[x.granularity]), ...table.columns.map((c) => header(metricHeader(c), true))],
        ...table.rows.map((r) => [excelPeriod(r.from, x.granularity), ...table.columns.map((c) => excelValue(r.values[c.code], c.unit))]),
      ];
  return {
    name,
    rows,
    widths: [14, ...table.columns.map((c) => Math.min(22, Math.max(11, metricHeader(c).length + 2)))],
    freezeBelowRow: table.rows.length ? top.length + 2 : undefined,
    rowHeights: { 1: 24, ...(table.rows.length ? { [top.length + 1]: 32 } : {}) },
    landscape: true,
  };
}

function videosSheet(x: ReportExport, info: XlsxCell[][]): XlsxSheet {
  const videos = x.videos ?? [];
  const has = (v: number | null | undefined) => v !== null && v !== undefined;
  const columns = x.videoColumns.filter((c) => videos.some((v) => has(v.values[c.code])));
  const periodColumns = columns.some((c) => c.kind === "period");
  const top: XlsxCell[][] = [
    [title(`${x.channelName} · top videos`)],
    [],
    ...info,
    [
      label("Videos"),
      x.videos === null
        ? "The videos could not be loaded. Export again to include them."
        : `${videos.length === 1 ? "The most-viewed video" : `The ${videos.length} most-viewed videos`} of all time, as under Top videos on the channel page.`
          + (periodColumns ? ` "In period" columns count the selected period, up to the newest day ${x.platformName} has released.` : ""),
    ],
    [],
  ];
  if (videos.length === 0) {
    return { name: "Top videos", rows: [...top, ...(x.videos ? [[note("No videos in this period.")]] : [])], widths: [60], landscape: true };
  }
  const rows: XlsxCell[][] = [
    ...top,
    [header("Video"), header("Type"), header("Published"), ...columns.map((c) => header(videoHeader(c), true)), header("Link")],
    ...videos.map((v) => [
      { value: v.title, style: "wrap" as const },
      CONTENT_TYPES[v.type] ?? v.type,
      v.publishedOn ? { value: excelDate(v.publishedOn), style: "date" as const } : null,
      ...columns.map((c) => excelValue(v.values[c.code], c.unit ?? "COUNT")),
      v.link,
    ]),
  ];
  return {
    name: "Top videos",
    rows,
    widths: [56, 8, 14, ...columns.map((c) => Math.min(20, Math.max(11, Math.ceil(videoHeader(c).length / 2) + 3))), 44],
    freezeBelowRow: top.length + 2,
    rowHeights: { 1: 24, [top.length + 1]: 46 },
    landscape: true,
  };
}

function guideSheet(x: ReportExport): XlsxSheet {
  return metricGuideSheet([...x.cards.map((c) => c.definition), ...x.columns], x.platformName);
}

/** What each metric means, how a period's value is made and how it is shown, then how the report's values are made. */
export function metricGuideSheet(definitions: MetricDefinition[], platformName: string): XlsxSheet {
  const seen = new Set<string>();
  const metrics = definitions.filter((d) => !seen.has(d.code) && seen.add(d.code));
  return {
    name: "Metric guide",
    rows: [
      [title("Metric guide")],
      [],
      [header("Metric"), header("What it means"), header("For a period"), header("Shown as")],
      ...metrics.map((d) => [
        label(metricHeader(d)),
        { value: d.description || d.displayName, style: "wrap" as const },
        PERIOD_VALUE[d.aggregation],
        SHOWN_AS[d.unit],
      ]),
      [],
      [label("About this report")],
      [`Values are ${platformName}'s own, as the dashboard stored them; nothing is estimated.`],
      [`${platformName} releases each day's analytics a few days after the day ends; days not released yet are left out.`],
      [`${platformName}'s days follow its own reporting time zone; dates in this report are those days.`],
    ],
    widths: [24, 70, 30, 20],
    freezeBelowRow: 4,
    rowHeights: { 1: 24 },
    landscape: true,
  };
}
