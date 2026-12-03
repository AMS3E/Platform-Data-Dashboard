"use client";

import { BarChart3, FileSpreadsheet, Table2 } from "lucide-react";
import { useId, useState } from "react";
import { Button } from "@/components/ui/button";
import { SectionHeader } from "@/components/ui/section-header";
import { SegmentedControl } from "@/components/ui/segmented-control";
import { Skeleton } from "@/components/ui/skeleton";
import { EmptyState, ErrorState } from "@/components/ui/states";
import {
  accountsApi,
  useGetAccountMetricsQuery,
  useGetAccountPublishedContentQuery,
  useGetAudienceQuery,
} from "@/features/accounts/api/accounts-api";
import { GranularityControl } from "@/features/filters/components/granularity-control";
import type { Account, MetricCapability, MetricDefinition, MetricSeries, SyncState } from "@/lib/api-types";
import { downloadXlsx } from "@/lib/xlsx";
import { RANGE_PRESETS, addDays, comparisonRange, type DateRange } from "@/lib/date-range";
import { dateInZone, getDisplayTimeZone, nowInDisplayZone, timeZoneLabel, zonedFormat } from "@/lib/time-zone";
import { formatCalendarDate, formatMetricValue, formatRange, formatSignedChange } from "@/lib/format";
import { HIDDEN_METRICS } from "@/lib/hidden-metrics";
import { awaiting } from "@/lib/query-state";
import { platformByCode } from "@/lib/platforms";
import { cn } from "@/lib/utils";
import { useGetComparisonsQuery } from "../../api/analytics-api";
import { useAppDispatch } from "@/store/hooks";
import { CONTENT_COLUMNS, YOUTUBE_ANALYTICS_COLUMNS } from "../../content-columns";
import { countHistory } from "../../count-history";
import { reportWorkbook, type ReportVideo } from "../../report-export";
import {
  ENGAGEMENT_RATE,
  RATE_FORMAT,
  dayValues,
  newestRate,
  rateBuckets,
  snapshotBuckets,
  sumBuckets,
  type SnapshotMode,
} from "../../snapshot-series";
import { useDateFilters } from "../../use-date-filters";
import { Insights } from "./insights";
import { KpiCustomizer, KpiGrid } from "./kpi-grid";
import { DEFAULT_KPIS, KPI_GROUPS, TABLE_METRICS, UNSUPPORTED_KPIS, useKpiSelection, withoutHidden } from "./kpi-preferences";
import { ChartNotice, MetricChart } from "./metric-chart";
import {
  cardState,
  chartRows,
  isDailyMetric,
  numericPoints,
  pendingSince,
  type CardState,
  type ChartRow,
  type ComparisonInfo,
} from "./metric-state";
import { MetricTable } from "./metric-table";
import { MonthlyOverview } from "./monthly-overview";
import {
  PublishedInPeriod,
  isPublishedKey,
  publishedCardKeys,
  publishedLabel,
  publishedTableKeys,
  publishedValue,
  PUBLISHED_COUNT,
  PUBLISHED_ENGAGEMENT,
  publishedWindow,
} from "./published-in-period";
import { NoTotalsBeforeFirstSave, newestSavedDay } from "./current-totals";

/** Metrics the insights use (views; audience gained and lost, with the platform's wording). */
/** Current-totals platforms: the totals whose change during the period the "Gained" row shows, and the cards' names. */
const GAINED_PREFIX = "gained:";
const GAINED_TOTALS: Partial<Record<Account["platform"], string[]>> = {
  TIKTOK: ["tiktok.followers", "tiktok.total_video_views", "tiktok.total_likes"],
};
const GAINED_LABELS: Record<string, string> = {
  "tiktok.followers": "Followers gained",
  "tiktok.total_video_views": "Views gained",
  "tiktok.total_likes": "Likes gained",
};

const INSIGHT_METRICS: Partial<
  Record<
    Account["platform"],
    { views: string; gained?: string; lost?: string; labels?: { title: string; gained: string; lost: string } }
  >
> = {
  YOUTUBE: { views: "youtube.views", gained: "youtube.subscribers_gained", lost: "youtube.subscribers_lost" },
  // Meta's daily unique follows and unfollows, added up over the period.
  FACEBOOK: {
    views: "facebook.views",
    gained: "facebook.follows",
    lost: "facebook.unfollows",
    labels: { title: "Follows", gained: "new", lost: "unfollows" },
  },
  TIKTOK: { views: "tiktok.video_views" },
  GOOGLE_ANALYTICS: { views: "ga4.page_views" },
};

/**
 * Analytics of one account: the performance overview (chosen metric cards), the selected metric's chart or the
 * period table, and insights. Everything follows the dashboard-wide date range, comparison and granularity.
 * Values come from the backend as the platform reported them; for YouTube no change is calculated (policy).
 * Platforms that return current totals only (TikTok) use the same layout: each card is the total saved at the end of
 * the period, and the chart can also show the day-to-day change of a total and the engagement rate.
 */
export function AnalyticsWorkspace({
  account,
  definitions,
  capabilities,
  derivedAllowed,
  currentTotalsOnly = false,
  syncState = null,
}: {
  account: Account;
  definitions: MetricDefinition[];
  capabilities: MetricCapability[];
  derivedAllowed: boolean;
  /** The platform returns current totals only (TikTok): its history is the totals the dashboard saved each day. */
  currentTotalsOnly?: boolean;
  /** The account's sync state: cards of metrics that are being read for the first time say so. */
  syncState?: SyncState | null;
}) {
  const panelId = useId();
  const filters = useDateFilters();
  const { range, compare, granularity } = filters;
  const platformName = platformByCode(account.platform).name;
  const [view, setView] = useState<"chart" | "table">("chart");
  const [chosenCode, setChosenCode] = useState<string | null>(null);
  const [snapshotMode, setSnapshotMode] = useState<SnapshotMode>("total");
  const [exporting, setExporting] = useState(false);
  const dispatch = useAppDispatch();

  const capabilityByCode = new Map(capabilities.map((c) => [c.metricCode, c]));
  // Metrics the account can provide, plus (for connected accounts) the ones its authorization or the platform does
  // not cover: those are shown with the reason instead of disappearing. Public accounts explain it in one notice.
  // Metrics without any activity in 90 days (cards on a channel that does not use them) are left out (decision #51),
  // and so are the metrics the dashboard does not show (decision #61). An inactive metric still shows for a period it
  // has stored days in, and when every metric is inactive (the account stopped sending data, like a Google Analytics
  // property no longer tracked) they all show: hiding them would leave the page empty for every period.
  const offerable = (c: MetricCapability) =>
    !HIDDEN_METRICS.has(c.metricCode)
    && (c.available || (account.accessMode === "AUTHORIZED" && (c.state === "PERMISSION_REQUIRED" || c.state === "UNSUPPORTED")));
  // Only metrics with stored days count (per-page metrics that never had a value are not marked inactive).
  const offered = capabilities.filter((c) => offerable(c) && !!c.latestDate);
  const allInactive = offered.length > 0 && offered.every((c) => c.inactive);
  const storedInRange = (c: MetricCapability) =>
    !!c.firstDate && !!c.latestDate && c.firstDate <= range.to && c.latestDate >= range.from;
  const shown = (c: MetricCapability | undefined) =>
    !!c && offerable(c) && (!c.inactive || allInactive || storedInRange(c));
  // The newest day the account sent anything, when it stopped (every metric inactive).
  const stoppedAfter = allInactive
    ? (offered.map((c) => c.latestDate).filter((d): d is string => !!d).sort().at(-1) ?? null)
    : null;
  const queryable = (code: string) => capabilityByCode.get(code)?.available ?? false;
  const available = definitions.filter(
    (d) => d.scope === "ACCOUNT" && !d.dimensionKey && !d.deprecatedOn && shown(capabilityByCode.get(d.code)),
  );
  const byCode = new Map(available.map((d) => [d.code, d]));
  const unsupported = account.accessMode === "AUTHORIZED" ? (UNSUPPORTED_KPIS[account.platform] ?? []) : [];
  const kpis = useKpiSelection(account.platform, available.map((d) => d.code));
  // Metrics delivered as platform report files whose first file has not arrived (YouTube impressions before its first
  // report): their cards and table columns are left out until data exists, then appear by themselves (decision #49).
  const awaitingFirstReport = new Set(
    capabilities
      .filter((c) => c.state === "PENDING" && !!c.expectedBy && !c.latestDate)
      .map((c) => c.metricCode),
  );
  const kpiCodes = kpis.codes.filter((code) => !awaitingFirstReport.has(code));
  const groups = withoutHidden(KPI_GROUPS[account.platform], awaitingFirstReport);
  // The customizer lists the recommended cards first, in their arrangement, then the other metrics.
  const recommended = DEFAULT_KPIS[account.platform] ?? [];
  const rank = (code: string) => (recommended.includes(code) ? recommended.indexOf(code) : recommended.length);
  const customizerOptions = [...available].sort((a, b) => rank(a.code) - rank(b.code));
  const kpiDefinitions = kpiCodes.map((c) => byCode.get(c)).filter((d): d is MetricDefinition => !!d);
  const tableColumns = (TABLE_METRICS[account.platform] ?? kpiDefinitions.filter(isDailyMetric).map((d) => d.code))
    .filter((c) => !awaitingFirstReport.has(c))
    .map((c) => byCode.get(c))
    .filter((d): d is MetricDefinition => !!d && queryable(d.code));
  const insight = INSIGHT_METRICS[account.platform];
  const insightCodes = [insight?.views, insight?.gained, insight?.lost].filter((c): c is string => !!c && byCode.has(c));

  const seriesCodes = [...new Set([...kpiDefinitions.map((d) => d.code), ...tableColumns.map((d) => d.code)])].filter(queryable);
  const comparisonCodes = [...new Set([...kpiDefinitions.map((d) => d.code), ...insightCodes])].filter(queryable);
  // Current-totals platforms (TikTok) keep no history: their videos' lifetime counts are read up to the newest saved
  // day whatever the period (a past period shows the videos published in it, with their newest counts), and a period
  // that ended before the first saved totals has no account totals and no gains at all.
  const contentThrough = currentTotalsOnly ? (newestSavedDay(capabilities) ?? undefined) : undefined;
  const firstTotalsDay = currentTotalsOnly
    ? (kpiCodes.map((c) => capabilityByCode.get(c)?.firstDate).filter((d): d is string => !!d).sort()[0] ?? null)
    : null;
  const beforeTotals = !!firstTotalsDay && range.to < firstTotalsDay;
  // Current-totals platforms (TikTok): a "Gained" card charts the day-to-day change of its total ("gained:<code>").
  const gainedCode = currentTotalsOnly && !beforeTotals && chosenCode?.startsWith(GAINED_PREFIX)
    ? chosenCode.slice(GAINED_PREFIX.length)
    : null;
  // The views card is charted first when it is shown (TikTok's measured views gained are not a card: its first card).
  const selected =
    (gainedCode && byCode.get(gainedCode))
    || (chosenCode && byCode.get(chosenCode))
    || (insight && kpiCodes.includes(insight.views) ? byCode.get(insight.views) : undefined)
    || kpiDefinitions[0]
    || available[0]
    || null;
  // Current-totals platforms (TikTok) open on what was published each day: the only daily values they have (their
  // totals start with the first saved day). A published card keeps the metric cards' selection unchanged.
  const publishedDefault = currentTotalsOnly ? publishedCardKeys(account.platform)[1] : undefined;
  // Before the first saved totals only the published cards remain, so the chart shows one of them.
  const publishedSelection = !publishedDefault
    ? null
    : isPublishedKey(chosenCode) ? chosenCode : chosenCode === null || beforeTotals ? publishedDefault : null;
  // The totals whose change during the period the "Gained" row shows (measured between saved days).
  const gainedCodes = currentTotalsOnly ? (GAINED_TOTALS[account.platform] ?? []).filter((c) => byCode.has(c) && queryable(c)) : [];
  const published = account.dataAvailableThrough;
  // When the period runs past the newest published day, daily metrics are measured (and compared) only over the
  // published days, so 25 published days are never compared with 28 complete ones.
  const partial = !!published && range.to > published && range.from <= published;
  const dailyRange = partial ? { from: range.from, to: published! } : range;
  const dailyPrevious = compare === "NONE" ? null : comparisonRange(dailyRange, compare);
  // The previous period of the whole range (as in the date filter); counts are compared over it.
  const fullPrevious = compare === "NONE" ? null : comparisonRange(range, compare);
  const previousRange = compare === "NONE" ? null : selected && !isDailyMetric(selected) ? fullPrevious : dailyPrevious;
  const isDaily = (code: string) => {
    const d = byCode.get(code);
    return !!d && isDailyMetric(d);
  };
  const dailyCodes = comparisonCodes.filter(isDaily);
  const countCodes = comparisonCodes.filter((c) => !isDaily(c));

  const dailyComparisons = useGetComparisonsQuery(
    { from: dailyRange.from, to: dailyRange.to, compare, accountIds: [account.id], metrics: dailyCodes },
    { skip: dailyCodes.length === 0 },
  );
  const countComparisons = useGetComparisonsQuery(
    { from: range.from, to: range.to, compare, accountIds: [account.id], metrics: countCodes },
    { skip: countCodes.length === 0 },
  );
  const series = useGetAccountMetricsQuery(
    { accountId: account.id, from: range.from, to: range.to, metrics: seriesCodes, granularity },
    { skip: seriesCodes.length === 0 },
  );
  const previousSeries = useGetAccountMetricsQuery(
    {
      accountId: account.id,
      from: previousRange?.from ?? range.from,
      to: previousRange?.to ?? range.to,
      metrics: selected ? [selected.code] : [],
      granularity,
    },
    { skip: !selected || !previousRange || !!publishedSelection },
  );
  // Metrics whose newest published day is older than the period: that day's value is shown instead. Each metric has
  // its own newest day (YouTube's impressions arrive on another schedule than its views); one request covers them,
  // limited to the 62 days before the newest of those days.
  const pendingDays = new Map<string, string>();
  for (const code of seriesCodes) {
    const day = pendingSince(capabilityByCode.get(code), range);
    if (day) pendingDays.set(code, day);
  }
  const newestPending = [...pendingDays.values()].sort().at(-1) ?? null;
  const pendingFloor = newestPending ? addDays(newestPending, -62) : null;
  const latestCodes = [...pendingDays].filter(([, day]) => pendingFloor !== null && day >= pendingFloor).map(([code]) => code);
  const oldestPending = latestCodes.map((code) => pendingDays.get(code)!).sort()[0] ?? null;
  const latest = useGetAccountMetricsQuery(
    {
      accountId: account.id,
      from: oldestPending ?? range.from,
      to: newestPending ?? range.to,
      metrics: latestCodes,
      granularity: "DAY",
    },
    { skip: latestCodes.length === 0 },
  );
  const audience = useGetAudienceQuery(
    { accountId: account.id, from: range.from, to: range.to },
    { skip: !(account.platform === "YOUTUBE" && account.accessMode === "AUTHORIZED") },
  );
  // Current-totals platforms (TikTok): the engagement rate and the Change and Rate charts come from the totals saved
  // each day, from the day before the period (so the first day's change can be measured), and the same for the
  // comparison period.
  const rate = currentTotalsOnly ? ENGAGEMENT_RATE[account.platform] : undefined;
  const rateCodes = rate && queryable(rate.engagements) && queryable(rate.views) ? [rate.engagements, rate.views] : [];
  const selectedCapability = selected ? capabilityByCode.get(selected.code) : undefined;
  // A change or a rate over time needs two saved days.
  const snapshotChart = currentTotalsOnly && !publishedSelection && !gainedCode && !!selected && !isDailyMetric(selected)
    && queryable(selected.code)
    && !!selectedCapability?.firstDate && !!selectedCapability.latestDate
    && selectedCapability.firstDate < selectedCapability.latestDate;
  const rateAvailable = snapshotChart && rateCodes.length > 0 && selected?.code === rate?.engagements;
  const mode: SnapshotMode = gainedCode
    ? "change"
    : !snapshotChart || (snapshotMode === "rate" && !rateAvailable) ? "total" : snapshotMode;
  const dayCodes = [...new Set([...(mode === "change" && selected ? [selected.code] : []), ...rateCodes, ...gainedCodes])];
  // From the day before the comparison period (current-totals platforms compare the gains with it).
  const dayFrom = addDays(
    (mode !== "total" || gainedCodes.length > 0) && fullPrevious && fullPrevious.from < range.from ? fullPrevious.from : range.from,
    -1,
  );
  const days = useGetAccountMetricsQuery(
    { accountId: account.id, from: dayFrom, to: range.to, metrics: dayCodes, granularity: "DAY" },
    { skip: dayCodes.length === 0 },
  );
  // Published per day, for the whole period and the comparison period.
  const publishedDays = useGetAccountPublishedContentQuery(
    {
      accountId: account.id,
      from: fullPrevious && fullPrevious.from < range.from ? fullPrevious.from : range.from,
      to: range.to,
      snapshotThrough: contentThrough,
    },
    { skip: !currentTotalsOnly || !publishedDefault },
  );

  if (available.length === 0 || !selected) {
    return (
      <EmptyState
        title="No metrics available"
        description="This account has no metrics with its current access. Reconnecting with more permissions may help."
      />
    );
  }

  const seriesByCode = new Map<string, MetricSeries>();
  for (const s of series.currentData?.items ?? []) if (!s.dimensionValue && !seriesByCode.has(s.metricCode)) seriesByCode.set(s.metricCode, s);
  const comparisonByCode = new Map(
    [...(dailyComparisons.currentData?.items ?? []), ...(countComparisons.currentData?.items ?? [])].map((c) => [c.metricCode, c]),
  );
  const comparisonsError = dailyComparisons.isError ? dailyComparisons : countComparisons.isError ? countComparisons : null;
  const latestByCode = new Map<string, number>();
  for (const s of latest.currentData?.items ?? []) {
    if (s.dimensionValue || latestByCode.has(s.metricCode)) continue;
    const day = pendingDays.get(s.metricCode);
    const point = s.points.find((p) => p.periodStart === day && p.value !== null) ?? numericPoints(s.points).at(-1);
    if (point?.value !== null && point?.value !== undefined) latestByCode.set(s.metricCode, point.value);
  }
  const loading = awaiting(series) || awaiting(dailyComparisons) || awaiting(countComparisons) || awaiting(latest);
  const syncing = syncState === "IMPORTING" || syncState === "SYNCING";
  const stateOf = (d: MetricDefinition): CardState =>
    cardState({
      definition: d,
      capability: capabilityByCode.get(d.code),
      comparison: comparisonByCode.get(d.code),
      series: seriesByCode.get(d.code),
      range,
      compareOn: compare !== "NONE",
      latestValue: latestByCode.get(d.code) ?? null,
      syncing,
      loading,
      stopped: allInactive,
    });

  const savedDays = dayValues(days.currentData?.items);
  // The engagement rate beside the engagement count: both totals of the newest day in the period that has them.
  const engagementRate = rate && rateCodes.length > 0
    ? newestRate(savedDays.get(rate.engagements), savedDays.get(rate.views), range.from, range.to)
    : null;

  // "Gained" cards: the change of each total during the period, measured between saved days, compared with the change
  // during the previous period. A day counts only with a saved total on it and on the day before.
  const gainedCards = gainedCodes.map((code) => {
    const definition = byCode.get(code)!;
    const label = GAINED_LABELS[code] ?? `${definition.displayName} gained`;
    const values = savedDays.get(code) ?? new Map<string, number>();
    const measure = (r: DateRange) => {
      const buckets = snapshotBuckets(values, r.from, r.to, "DAY", "change");
      const measured = buckets.reduce((n, b) => n + b.measured, 0);
      return { measured, days: buckets.length, value: buckets.reduce((sum, b) => sum + (b.value ?? 0), 0) };
    };
    const firstSaved = capabilityByCode.get(code)?.firstDate ?? null;
    const current = measure(range);
    let state: CardState;
    if (awaiting(days)) {
      state = { kind: "loading" };
    } else if (current.measured === 0) {
      state = {
        kind: "awaiting",
        reason: firstSaved ? `Measured from ${formatCalendarDate(addDays(firstSaved, 1))}` : "Measured after two daily saves",
        expectedBy: null,
      };
    } else {
      const before = fullPrevious ? measure(fullPrevious) : null;
      const comparison: ComparisonInfo = !fullPrevious
        ? { kind: "off" }
        : before && before.measured > 0
          ? {
              kind: "change",
              absolute: current.value - before.value,
              percent: before.value !== 0 ? ((current.value - before.value) / Math.abs(before.value)) * 100 : null,
              previous: before.value,
              range: fullPrevious,
            }
          : { kind: "no-history", range: fullPrevious };
      state = { kind: "value", value: current.value, partialThrough: null, noActivity: false, comparison };
    }
    return {
      type: "metric" as const,
      definition: {
        ...definition,
        code: `${GAINED_PREFIX}${code}`,
        displayName: label,
        description: `How much the ${definition.displayName.toLowerCase()} total changed during the period: the difference between the totals the dashboard saved on consecutive days (${platformName} gives no daily values). Days without a saved total on the day and the day before are not counted.`,
        aggregation: "SUM" as const,
        kind: "FLOW" as const,
        derived: true,
        notes: null,
      },
      capability: undefined,
      series: undefined,
      state,
      extra:
        state.kind === "value" && current.measured < current.days ? (
          <p className="text-xs text-muted-foreground">Measured on {current.measured} of {current.days} days</p>
        ) : null,
    };
  });

  const cards = kpiCodes
    .map((code) => {
      const definition = byCode.get(code);
      if (definition) {
        const capability = capabilityByCode.get(code);
        return {
          type: "metric" as const,
          definition,
          capability,
          series: seriesByCode.get(code),
          state: stateOf(definition),
          // Counts (subscribers, videos) exist only from the day the dashboard started recording them (decision #63).
          history: isDailyMetric(definition) ? null : countHistory({
            platformName,
            firstRecorded: capability?.firstDate,
            previous: fullPrevious,
            preset: filters.preset,
            compare,
            options: filters.options,
            reportingDay: filters.reportingDay,
            platformZone: account.reportingTimezone,
            snapshot: currentTotalsOnly,
          }),
          extra: engagementRate && code === rate?.engagements ? (
            <p
              className="text-xs text-muted-foreground"
              title={`Engagements divided by the views of the public videos on ${formatCalendarDate(engagementRate.day)}, calculated by the dashboard`}
            >
              <span className="font-medium text-foreground tabular-nums">{formatMetricValue(engagementRate.value, "RATIO")}</span>{" "}
              engagement rate
            </p>
          ) : null,
        };
      }
      const u = unsupported.find((x) => x.code === code);
      return u ? { type: "unsupported" as const, ...u } : null;
    })
    .filter((c): c is NonNullable<typeof c> => c !== null);

  // The day the account's totals are from: the newest saved day in the period (current-totals platforms).
  const totalsDay = kpiCodes.map((c) => capabilityByCode.get(c)?.latestDate).filter((d): d is string => !!d).sort().at(-1);
  const totalsLabel = totalsDay ? `Account totals · as of ${formatCalendarDate(totalsDay < range.to ? totalsDay : range.to)}` : "Account totals";

  // Chosen metrics hidden until their first report file arrives (YouTube impressions): one line says when they appear.
  const awaitingReports = kpis.codes
    .filter((code) => awaitingFirstReport.has(code))
    .map((code) => ({ definition: byCode.get(code), capability: capabilityByCode.get(code) }))
    .filter((x): x is { definition: MetricDefinition; capability: MetricCapability } => !!x.definition && !!x.capability);

  const selectedSeries = seriesByCode.get(selected.code);
  const currentPoints = selectedSeries?.points ?? [];
  const previousPoints = previousRange ? (previousSeries.currentData?.items.find((s) => !s.dimensionValue)?.points ?? null) : null;
  const showPrevious = !!previousPoints && numericPoints(previousPoints).length > 0;
  const known = numericPoints(currentPoints);
  const selectedState = stateOf(selected);
  const selectedComparison = comparisonByCode.get(selected.code);
  const total = selectedState.kind === "value" ? selectedState.value : null;
  const totalLabel = selected.aggregation === "SUM" ? "Total" : selected.aggregation === "LAST" ? "Latest" : "For the period";
  const refreshing = series.isFetching || previousSeries.isFetching || dailyComparisons.isFetching || countComparisons.isFetching
    || days.isFetching;

  // Change and Rate charts of a current-totals platform, grouped like every chart and aligned with the comparison period.
  let snapshotRows: ChartRow[] | null = null;
  let periodChange: { value: number; measured: number; days: number } | null = null;
  if (mode !== "total") {
    const values = savedDays.get(selected.code) ?? new Map<string, number>();
    const views = (rate && savedDays.get(rate.views)) || new Map<string, number>();
    const group = (r: DateRange) =>
      mode === "rate" ? rateBuckets(values, views, r.from, r.to, granularity) : snapshotBuckets(values, r.from, r.to, granularity, "change");
    const current = group(range);
    const previous = previousRange ? group(previousRange) : null;
    snapshotRows = current.map((bucket, index) => {
      const before = previous?.[index];
      return {
        date: bucket.from,
        end: bucket.to,
        current: bucket.value,
        previous: before?.value ?? null,
        previousDate: before?.from ?? null,
        previousEnd: before?.to ?? null,
        provisional: false,
        detail: mode === "change" && granularity !== "DAY" && bucket.value !== null && bucket.measured < bucket.days
          ? `Measured on ${bucket.measured} of ${bucket.days} days`
          : null,
      };
    });
    const measured = current.reduce((n, b) => n + b.measured, 0);
    if (mode === "change" && measured > 0) {
      periodChange = {
        value: current.reduce((sum, b) => sum + (b.value ?? 0), 0),
        measured,
        days: current.reduce((n, b) => n + b.days, 0),
      };
    }
  }

  // What was published each day (current-totals platforms): items, and the sums of their lifetime counts.
  const publishedNoun = account.platform === "TIKTOK" ? "videos" : "items";
  const publishedKeys = publishedSelection ? publishedTableKeys(account.platform) : [];
  const publishedValues = (key: string) => {
    const values = new Map<string, number>();
    for (const d of publishedDays.currentData?.days ?? []) {
      const v = publishedValue(account.platform, key, d.items, d.metrics);
      if (v !== undefined) values.set(d.day, v);
    }
    return values;
  };
  // Each period card's values per day, for its trend line.
  const publishedTrends = new Map<string, { value: number | null }[]>();
  if (publishedDays.currentData) {
    for (const key of publishedCardKeys(account.platform)) {
      publishedTrends.set(key, sumBuckets(publishedValues(key), range.from, range.to, "DAY").map((b) => ({ value: b.value })));
    }
  }
  const publishedAsOf = publishedDays.currentData?.asOf ?? null;
  const publishedDefinition = (key: string): MetricDefinition => ({
    code: key,
    platform: account.platform,
    displayName: publishedLabel(account.platform, key).title,
    description:
      key === PUBLISHED_COUNT
        ? `Public ${publishedNoun} by the day they were published (days in ${account.reportingTimezone}, as ${platformName} counts them).`
        : `Lifetime ${key === PUBLISHED_ENGAGEMENT ? "likes, comments and shares" : publishedLabel(account.platform, key).card.toLowerCase()}${publishedAsOf ? `, as of ${formatCalendarDate(publishedAsOf)},` : ""} of the public ${publishedNoun}, by the day they were published. ${platformName} gives no daily values, so each point is what those ${publishedNoun} have collected so far, not activity on that day.`,
    category: "CONTENT_INVENTORY",
    scope: "CONTENT",
    kind: "FLOW",
    aggregation: "SUM",
    unit: "COUNT",
    supportedPeriods: ["DAY"],
    accessRequirement: account.accessMode,
    derived: true,
    dimensionKey: null,
    deprecatedOn: null,
    notes: null,
  });
  let publishedRows: ChartRow[] | null = null;
  let publishedTotal: { current: number; previous: number | null } | null = null;
  const publishedSeries = new Map<string, MetricSeries>();
  if (publishedSelection && publishedDays.currentData) {
    for (const key of publishedKeys) {
      publishedSeries.set(key, {
        accountId: account.id,
        metricCode: key,
        unit: "COUNT",
        aggregation: "SUM",
        granularity,
        dimensionKey: null,
        dimensionValue: null,
        points: sumBuckets(publishedValues(key), range.from, range.to, granularity).map((b) => ({
          periodStart: b.from,
          periodEnd: b.to,
          value: b.value,
          flags: [],
        })),
      });
    }
    const values = publishedValues(publishedSelection);
    const current = sumBuckets(values, range.from, range.to, granularity);
    const previous = fullPrevious ? sumBuckets(values, fullPrevious.from, fullPrevious.to, granularity) : null;
    publishedRows = current.map((bucket, index) => ({
      date: bucket.from,
      end: bucket.to,
      current: bucket.value,
      previous: previous?.[index]?.value ?? null,
      previousDate: previous?.[index]?.from ?? null,
      previousEnd: previous?.[index]?.to ?? null,
      provisional: false,
    }));
    const sum = (buckets: { value: number | null }[]) => buckets.reduce((total, b) => total + (b.value ?? 0), 0);
    publishedTotal = { current: sum(current), previous: previous ? sum(previous) : null };
  }
  const filterLabel = RANGE_PRESETS.find((p) => p.value === filters.preset)?.label ?? "Custom range";
  const slug = (text: string) => text.toLowerCase().replace(/^@/, "").replace(/[^\w.-]+/g, "-").replace(/^-+|-+$/g, "");
  const videoColumns = account.platform === "YOUTUBE" && account.accessMode === "AUTHORIZED"
    ? YOUTUBE_ANALYTICS_COLUMNS
    : CONTENT_COLUMNS[account.platform];

  /**
   * The Excel report of the selected filter ("amsinfotainment-last-7-days-report-2026-11-09-to-2026-11-15.xlsx"):
   * Summary, Day by day, Top videos (the page's Top videos table, loaded now) and a Metric guide.
   */
  async function exportReport() {
    setExporting(true);
    let videos: ReportVideo[] | null = null;
    try {
      // Current-totals platforms: the videos published in the period, with their newest counts (as on the page).
      const publishedFilter = currentTotalsOnly
        ? { snapshotThrough: contentThrough, ...publishedWindow(range, account.reportingTimezone) }
        : {};
      const page = await dispatch(accountsApi.endpoints.getAccountContent.initiate(
        { accountId: account.id, from: range.from, to: range.to, sort: "VIEWS", page: 0, size: 100, ...publishedFilter },
        { subscribe: false },
      )).unwrap();
      const zone = getDisplayTimeZone();
      videos = page.items.map((item) => ({
        title: item.title ?? item.externalContentId,
        type: item.contentType,
        publishedOn: item.publishedAt ? dateInZone(Date.parse(item.publishedAt), zone) : null,
        link: item.permalink,
        values: Object.fromEntries(Object.entries(item.metrics).map(([code, m]) => [code, m.value])),
      }));
    } catch {
      videos = null; // The report still has every other sheet; the Top videos sheet says to export again.
    }
    try {
      downloadXlsx(`${slug(account.handle ?? account.displayName)}-${slug(filterLabel)}-report-${range.from}-to-${range.to}.xlsx`, reportWorkbook({
        platformName,
        channelName: account.displayName,
        handle: account.handle,
        filterLabel,
        range,
        current: dailyRange,
        previous: dailyPrevious,
        releasedThrough: partial ? published : null,
        exportedAt: nowInDisplayZone(),
        derivedAllowed,
        cards: cards.flatMap((c) => (c.type === "metric"
          ? [{ definition: c.definition, state: c.state, comparison: comparisonByCode.get(c.definition.code), history: c.history?.full ?? null }]
          : [])),
        groups,
        granularity,
        columns: seriesCodes.map((code) => byCode.get(code)).filter((d): d is MetricDefinition => !!d),
        series: seriesByCode,
        videos,
        videoColumns,
      }));
    } finally {
      setExporting(false);
    }
  }

  let body: React.ReactNode;
  if (publishedSelection) {
    if (publishedDays.isError) {
      body = <ErrorState error={publishedDays.error} onRetry={publishedDays.refetch} />;
    } else if (awaiting(publishedDays) || !publishedRows) {
      body = <Skeleton className="h-80" />;
    } else if (view === "table") {
      body = (
        <MetricTable
          columns={publishedKeys.map(publishedDefinition)}
          series={publishedSeries}
          granularity={granularity}
          footnote={`Lifetime counts${publishedAsOf ? ` as of ${formatCalendarDate(publishedAsOf)}` : ""} of the public ${publishedNoun} published in each period; a period without ${publishedNoun} is 0`}
        />
      );
    } else if (publishedTotal?.current === 0 && publishedSelection === PUBLISHED_COUNT) {
      body = (
        <ChartNotice title={`No ${publishedNoun} published in ${formatRange(range.from, range.to)}`}>
          Choose a longer period to see when {publishedNoun} were published.
        </ChartNotice>
      );
    } else {
      body = (
        <MetricChart
          key={publishedSelection}
          definition={publishedDefinition(publishedSelection)}
          rows={publishedRows}
          granularity={granularity}
          showPrevious={!!fullPrevious && publishedRows.some((r) => r.previousDate !== null)}
        />
      );
    }
  } else if (series.isError) {
    body = <ErrorState error={series.error} onRetry={series.refetch} />;
  } else if (awaiting(series)) {
    body = <Skeleton className="h-80" />;
  } else if (view === "table") {
    body = (
      <MetricTable
        columns={tableColumns.length ? tableColumns : kpiDefinitions}
        series={seriesByCode}
        granularity={granularity}
        publishedThrough={account.dataAvailableThrough}
        footnote={[
          !derivedAllowed
            ? `Totals above are ${platformName}'s own period totals; ${platformName} rounds daily values, so adding up the rows can differ slightly`
            : null,
          unsupported.length ? "Click-through rate is reported per video only (see Top videos)" : null,
          currentTotalsOnly
            ? `${platformName} reports current totals only: each row is the total saved that day (the newest of a week, month or quarter); views and likes gained are measured by the dashboard between saved days`
            : null,
        ]
          .filter(Boolean)
          .join(" · ") || undefined}
      />
    );
  } else if (snapshotRows) {
    if (days.isError) {
      body = <ErrorState error={days.error} onRetry={days.refetch} />;
    } else if (awaiting(days)) {
      body = <Skeleton className="h-80" />;
    } else if (snapshotRows.every((r) => r.current === null)) {
      body = (
        <ChartNotice title={mode === "change" ? "No change measured in this period yet" : "No engagement rate in this period"}>
          {mode === "change"
            ? `A change needs ${platformName}'s totals saved on two consecutive days${selectedCapability?.firstDate ? `; the first were saved on ${formatCalendarDate(selectedCapability.firstDate)}` : ""}. Gaps are never estimated.`
            : `The rate needs engagements and video views saved on the same day in ${formatRange(range.from, range.to)}.`}
        </ChartNotice>
      );
    } else {
      body = (
        <MetricChart
          key={`${selected.code}-${mode}`}
          definition={selected}
          rows={snapshotRows}
          granularity={granularity}
          showPrevious={snapshotRows.some((r) => r.previous !== null)}
          signed={mode === "change"}
          formatValue={mode === "rate" ? (v) => RATE_FORMAT.format(v) : undefined}
          label={mode === "rate" ? "Engagement rate" : `${selected.displayName}, change`}
        />
      );
    }
  } else if (known.length === 0 && selected.aggregation === "NON_ADDITIVE" && granularity !== "DAY") {
    body = (
      <ChartNotice title={`${selected.displayName} is not available ${granularity === "WEEK" ? "per week" : granularity === "MONTH" ? "per month" : "per quarter"}`}
        action={{ label: "Use daily grouping", onClick: () => filters.setGranularity("DAY") }}>
        {platformName} reports averages for each day; the dashboard does not combine days into an average of its own. The
        value for the whole period is above.
      </ChartNotice>
    );
  } else if (known.length === 0 && (selectedState.kind === "permission" || selectedState.kind === "unsupported")) {
    body = (
      <ChartNotice title={selectedState.kind === "permission" ? "Permission required" : `Not provided by ${platformName}`}>
        {selectedState.reason ??
          (selectedState.kind === "permission"
            ? `This sign-in does not give access to ${selected.displayName.toLowerCase()}.`
            : `${platformName} does not provide ${selected.displayName.toLowerCase()} for this account.`)}
      </ChartNotice>
    );
  } else if (known.length === 0 && (selectedState.kind === "awaiting" || selectedState.kind === "syncing")) {
    body = (
      <ChartNotice
        title={
          selectedState.kind === "syncing"
            ? `Reading ${selected.displayName.toLowerCase()} from ${platformName}`
            : selectedState.expectedBy
              ? `Waiting for ${platformName}'s first report, expected ${formatCalendarDate(selectedState.expectedBy)}`
              : "Waiting for the first data"
        }
        tone="warning"
      >
        {selectedState.kind === "syncing"
          ? "A sync is running; the values appear here as soon as it has stored them."
          : (selectedState.reason ?? "The values appear here after the first successful sync.")}
      </ChartNotice>
    );
  } else if (known.length === 0 && selectedState.kind === "failed") {
    body = (
      <ChartNotice title="The last sync could not read this metric" tone="warning">
        {selectedState.reason ?? "The dashboard retries automatically."} Values already stored are kept; nothing is shown as
        zero.
      </ChartNotice>
    );
  } else if (known.length === 0 && selectedState.kind === "pending") {
    body = (
      <ChartNotice
        title={`${formatCalendarDate(selectedState.latestDay)} is the newest day ${platformName} has released numbers for`}
        tone="warning"
        value={selectedState.latestValue}
        unit={selected.unit}
        action={{
          label: "Show the latest 7 days with data",
          onClick: () => filters.setCustomRange({ from: addDays(selectedState.latestDay, -6), to: selectedState.latestDay }),
        }}
      >
        {platformName} has not released its {selected.displayName.toLowerCase()} numbers for {formatRange(range.from, range.to)}
        yet; it releases each day&apos;s analytics days after the day ends. The dashboard keeps asking for the missing days and
        shows them as soon as they arrive.
      </ChartNotice>
    );
  } else if (known.length === 0) {
    const older = !!account.historyAvailableFrom && account.historyAvailableFrom < range.from;
    body = (
      <ChartNotice
        title={isDailyMetric(selected) ? "No data for this period" : "No count recorded in this period"}
        action={
          older
            ? { label: "Show the whole history", onClick: () => filters.setCustomRange({ from: account.historyAvailableFrom!, to: filters.today }) }
            : undefined
        }
      >
        {selectedState.kind === "no-data" && selectedState.reason
          ? selectedState.reason
          : isDailyMetric(selected) && selected.derived
          ? `The dashboard measured no ${selected.displayName.toLowerCase()} for ${formatRange(range.from, range.to)}: it needs syncs on two consecutive days.`
          : isDailyMetric(selected)
          ? `${platformName} reported no ${selected.displayName.toLowerCase()} for ${formatRange(range.from, range.to)}.`
          : `${selected.displayName} is recorded at every sync since the account was connected; there is no recorded value in this period.`}
      </ChartNotice>
    );
  } else if (known.length === 1) {
    const older = !!account.historyAvailableFrom && account.historyAvailableFrom < known[0]!.periodStart;
    body = (
      <ChartNotice
        title={isDailyMetric(selected) ? `Only one ${granularity === "DAY" ? "day" : "period"} has a value` : `Tracking started on ${formatCalendarDate(known[0]!.periodStart)}`}
        // The value is already in the panel's heading when the period has one; it is not repeated here.
        value={total === null ? known[0]!.value : undefined}
        unit={selected.unit}
        action={older ? { label: "Show a wider range", onClick: () => filters.setPreset("last3m") } : undefined}
      >
        A trend needs at least two values, so no chart is drawn.{" "}
        {isDailyMetric(selected)
          ? `The value is from ${formatCalendarDate(known[0]!.periodStart)}.`
          : currentTotalsOnly
          ? `The dashboard saves ${platformName}'s totals once a day; the chart appears from the second saved day.`
          : "The dashboard records this count at every hourly sync; the chart appears from the second day."}
      </ChartNotice>
    );
  } else {
    body = <MetricChart key={selected.code} definition={selected} rows={chartRows(currentPoints, showPrevious ? previousPoints : null)} granularity={granularity} showPrevious={showPrevious} />;
  }

  return (
    <div className="flex flex-col gap-6">
      <section aria-labelledby="overview-heading" className="flex flex-col gap-3">
        <SectionHeader
          id="overview-heading"
          title="Performance overview"
          description={
            currentTotalsOnly
              ? `The selected period${fullPrevious ? `, compared with ${formatRange(fullPrevious.from, fullPrevious.to)}` : ""}${beforeTotals ? "" : ", then the account's totals"}. Click a metric to chart it.`
              : !fullPrevious
                ? "Values for the selected period. Click a metric to chart it."
                : `Values for the selected period, compared with ${formatRange(fullPrevious.from, fullPrevious.to)}. Click a metric to chart it.`
          }
          actions={
            <div className="flex items-center gap-2">
              <Button
                variant="secondary"
                size="sm"
                onClick={exportReport}
                loading={exporting}
                disabled={loading || refreshing}
                title={`Download an Excel report of ${filterLabel.toLowerCase()} (${formatRange(range.from, range.to)})`}
              >
                <FileSpreadsheet className="size-3.5" aria-hidden="true" /> Export Excel
              </Button>
              <KpiCustomizer
                available={customizerOptions}
                groupLabels={groups?.map((g) => g.label)}
                unsupported={unsupported}
                selected={kpis.codes}
                custom={kpis.custom}
                onSave={kpis.save}
                onReset={kpis.reset}
              />
            </div>
          }
        />
        {comparisonsError ? <ErrorState error={comparisonsError.error} onRetry={comparisonsError.refetch} /> : null}
        {stoppedAfter ? (
          <p role="note" className="rounded-md border border-border bg-surface px-3 py-2 text-xs text-muted-foreground">
            {platformName} has sent no data for this {platformByCode(account.platform).accountNoun} since{" "}
            {formatCalendarDate(stoppedAfter)} (nothing in the last 90 days). Periods up to that day show what was saved;
            later ones stay empty until data arrives again.
          </p>
        ) : null}
        {currentTotalsOnly ? (
          // Current-totals platforms (TikTok): what the period has on its own first (the videos published in it and
          // what the totals gained), then the account's totals at the end of the period.
          <>
            <PublishedInPeriod
              account={account}
              platformName={platformName}
              range={range}
              previous={fullPrevious}
              selectedKey={publishedSelection}
              panelId={panelId}
              onSelect={setChosenCode}
              trends={publishedTrends}
              snapshotThrough={contentThrough}
            />
            {beforeTotals ? (
              <NoTotalsBeforeFirstSave
                platformName={platformName}
                first={firstTotalsDay!}
                latest={contentThrough ?? firstTotalsDay!}
              />
            ) : gainedCards.length > 0 ? (
              <KpiGrid
                cards={gainedCards}
                groups={[{ label: "Gained · measured between daily saves", codes: gainedCards.map((c) => c.definition.code) }]}
                selectedCode={gainedCode ? chosenCode : null}
                panelId={panelId}
                platformName={platformName}
                onSelect={setChosenCode}
                primaryFirstRow={false}
              />
            ) : null}
            {beforeTotals ? null : (
              <KpiGrid
                cards={cards}
                groups={[{ label: totalsLabel, codes: (groups ?? []).flatMap((g) => g.codes) }]}
                selectedCode={publishedSelection || gainedCode ? null : selected.code}
                panelId={panelId}
                platformName={platformName}
                onSelect={setChosenCode}
                primaryFirstRow={false}
              />
            )}
          </>
        ) : (
          <KpiGrid
            cards={cards}
            groups={groups}
            selectedCode={selected.code}
            panelId={panelId}
            platformName={platformName}
            onSelect={setChosenCode}
          />
        )}
        {awaitingReports.map(({ definition, capability }) => (
          <p key={definition.code} className="text-xs text-muted-foreground">
            {definition.displayName} will appear here as soon as {platformName} sends its first report file
            {capability.expectedAt
              ? `, expected by ${zonedFormat({ weekday: "short", month: "short", day: "numeric", hour: "numeric", minute: "2-digit" }).format(Date.parse(capability.expectedAt))} ${timeZoneLabel(getDisplayTimeZone()).split(" (")[0]} time`
              : capability.expectedBy ? `, expected around ${formatCalendarDate(capability.expectedBy)}` : ""}. The dashboard
            checks for it every 15 minutes while it is due.
          </p>
        ))}
        {!derivedAllowed && compare !== "NONE" ? (
          <p className="text-xs text-muted-foreground">
            {platformName}&apos;s API policy does not allow this dashboard to calculate changes, so both periods&apos; values are shown
            as {platformName} reports them.
          </p>
        ) : null}
      </section>

      <section
        id={panelId}
        role="tabpanel"
        aria-label={
          publishedSelection
            ? publishedLabel(account.platform, publishedSelection).title
            : gainedCode ? (GAINED_LABELS[gainedCode] ?? selected.displayName) : selected.displayName
        }
        className={cn("flex flex-col gap-4 rounded-lg border border-border bg-surface p-4 transition-opacity", refreshing && "opacity-70")}
      >
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="min-w-0">
            <h3 className="text-base font-semibold">
              {publishedSelection
                ? publishedLabel(account.platform, publishedSelection).title
                : gainedCode
                  ? (GAINED_LABELS[gainedCode] ?? selected.displayName)
                  : mode === "rate" ? "Engagement rate" : selected.displayName}
            </h3>
            <p className="max-w-2xl text-xs text-muted-foreground">
              {publishedSelection
                ? publishedDefinition(publishedSelection).description
                : mode === "change"
                ? `How much ${selected.displayName.toLowerCase()} changed: the difference between the totals saved on consecutive days (days in UTC, as ${platformName} counts them). Gaps are never estimated.`
                : mode === "rate"
                  ? "Engagements (likes, comments and shares of the public videos) divided by their views on the same day, calculated by the dashboard."
                  : selected.description}
            </p>
            {publishedSelection ? (
              publishedTotal ? (
                <p className="mt-2 flex flex-wrap items-baseline gap-x-2">
                  <span className="text-xs text-muted-foreground">Total</span>
                  <span className="text-2xl font-semibold tabular-nums">{formatMetricValue(publishedTotal.current, "COUNT")}</span>
                  {publishedTotal.previous !== null && fullPrevious ? (
                    <span className="text-xs text-muted-foreground">
                      vs {formatMetricValue(publishedTotal.previous, "COUNT")} in {formatRange(fullPrevious.from, fullPrevious.to)}
                    </span>
                  ) : null}
                </p>
              ) : null
            ) : mode === "change" ? (
              periodChange ? (
                <p className="mt-2 flex flex-wrap items-baseline gap-x-2">
                  <span className="text-xs text-muted-foreground">Change</span>
                  <span className="text-2xl font-semibold tabular-nums">{formatSignedChange(periodChange.value, selected.unit)}</span>
                  <span className="text-xs text-muted-foreground">
                    {periodChange.measured === periodChange.days
                      ? `in ${formatRange(range.from, range.to)}`
                      : `measured on ${periodChange.measured} of ${periodChange.days} days`}
                  </span>
                </p>
              ) : null
            ) : mode === "rate" ? (
              engagementRate ? (
                <p className="mt-2 flex flex-wrap items-baseline gap-x-2">
                  <span className="text-xs text-muted-foreground">Latest</span>
                  <span className="text-2xl font-semibold tabular-nums">{RATE_FORMAT.format(engagementRate.value)}</span>
                  <span className="text-xs text-muted-foreground">on {formatCalendarDate(engagementRate.day)}</span>
                </p>
              ) : null
            ) : total !== null ? (
              <p className="mt-2 flex flex-wrap items-baseline gap-x-2">
                <span
                  className="text-xs text-muted-foreground"
                  title={!derivedAllowed && selected.aggregation === "SUM" ? `${platformName}'s own total for the period. ${platformName} rounds daily values, so the sum of the table's rows can differ slightly.` : undefined}
                >
                  {totalLabel}
                </span>
                <span className="text-2xl font-semibold tabular-nums">{formatMetricValue(total, selected.unit)}</span>
                {partial && isDailyMetric(selected) ? (
                  <span className="text-xs text-warning">through {formatCalendarDate(published)}</span>
                ) : null}
                {selectedComparison?.previous?.value !== null && selectedComparison?.previous?.value !== undefined && compare !== "NONE" ? (
                  <span className="text-xs text-muted-foreground">
                    vs {formatMetricValue(selectedComparison.previous.value, selected.unit)} in{" "}
                    {formatRange(selectedComparison.previous.from, selectedComparison.previous.to)}
                  </span>
                ) : null}
              </p>
            ) : null}
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <GranularityControl filters={filters} />
            {snapshotChart && view === "chart" ? (
              <SegmentedControl
                label="Values"
                value={mode}
                onChange={setSnapshotMode}
                options={[
                  { value: "total", label: "Total" },
                  { value: "change", label: "Change" },
                  ...(rateAvailable ? [{ value: "rate" as const, label: "Rate" }] : []),
                ]}
              />
            ) : null}
            <SegmentedControl
              label="View"
              value={view}
              onChange={setView}
              options={[
                { value: "chart", label: <><BarChart3 className="size-3.5" aria-hidden="true" /> Chart</> },
                { value: "table", label: <><Table2 className="size-3.5" aria-hidden="true" /> Table</> },
              ]}
            />
          </div>
        </div>
        {body}
      </section>

      <MonthlyOverview
        accountId={account.id}
        platform={account.platform}
        platformName={platformName}
        definitions={byCode}
        capabilities={capabilityByCode}
        reportingDay={filters.reportingDay}
        releasedThrough={published}
      />

      <Insights
        platformName={platformName}
        derivedAllowed={derivedAllowed}
        granularity={granularity}
        views={insight ? byCode.get(insight.views) : undefined}
        viewsSeries={insight ? seriesByCode.get(insight.views) : undefined}
        gained={insight?.gained ? comparisonByCode.get(insight.gained) : undefined}
        lost={insight?.lost ? comparisonByCode.get(insight.lost) : undefined}
        growthLabels={insight?.labels}
        viewsComparison={insight && compare !== "NONE" ? comparisonByCode.get(insight.views) : undefined}
        audience={audience.currentData}
      />
    </div>
  );
}
