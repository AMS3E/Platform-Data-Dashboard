"use client";

import { BarChart3, FileSpreadsheet, Table2 } from "lucide-react";
import { useId, useState } from "react";
import { Button } from "@/components/ui/button";
import { SectionHeader } from "@/components/ui/section-header";
import { SegmentedControl } from "@/components/ui/segmented-control";
import { Skeleton } from "@/components/ui/skeleton";
import { EmptyState, ErrorState } from "@/components/ui/states";
import { accountsApi, useGetAccountMetricsQuery, useGetAudienceQuery } from "@/features/accounts/api/accounts-api";
import { GranularityControl } from "@/features/filters/components/granularity-control";
import type { Account, MetricCapability, MetricDefinition, MetricSeries, SyncState } from "@/lib/api-types";
import { downloadXlsx } from "@/lib/xlsx";
import { RANGE_PRESETS, addDays, comparisonRange } from "@/lib/date-range";
import { dateInZone, getDisplayTimeZone, nowInDisplayZone, timeZoneLabel, zonedFormat } from "@/lib/time-zone";
import { formatCalendarDate, formatMetricValue, formatRange } from "@/lib/format";
import { HIDDEN_METRICS } from "@/lib/hidden-metrics";
import { platformByCode } from "@/lib/platforms";
import { cn } from "@/lib/utils";
import { useGetComparisonsQuery } from "../../api/analytics-api";
import { useAppDispatch } from "@/store/hooks";
import { CONTENT_COLUMNS, YOUTUBE_ANALYTICS_COLUMNS } from "../../content-columns";
import { countHistory } from "../../count-history";
import { reportWorkbook, type ReportVideo } from "../../report-export";
import { useDateFilters } from "../../use-date-filters";
import { Insights } from "./insights";
import { KpiCustomizer, KpiGrid } from "./kpi-grid";
import { DEFAULT_KPIS, KPI_GROUPS, TABLE_METRICS, UNSUPPORTED_KPIS, useKpiSelection, withoutHidden } from "./kpi-preferences";
import { ChartNotice, MetricChart } from "./metric-chart";
import { cardState, chartRows, isDailyMetric, numericPoints, pendingSince, type CardState } from "./metric-state";
import { MetricTable } from "./metric-table";
import { MonthlyOverview } from "./monthly-overview";

/** Metrics the insights use (views; audience gained and lost, with the platform's wording). */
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
 */
export function AnalyticsWorkspace({
  account,
  definitions,
  capabilities,
  derivedAllowed,
  syncState = null,
}: {
  account: Account;
  definitions: MetricDefinition[];
  capabilities: MetricCapability[];
  derivedAllowed: boolean;
  /** The account's sync state: cards of metrics that are being read for the first time say so. */
  syncState?: SyncState | null;
}) {
  const panelId = useId();
  const filters = useDateFilters();
  const { range, compare, granularity } = filters;
  const platformName = platformByCode(account.platform).name;
  const [view, setView] = useState<"chart" | "table">("chart");
  const [chosenCode, setChosenCode] = useState<string | null>(null);
  const [exporting, setExporting] = useState(false);
  const dispatch = useAppDispatch();

  const capabilityByCode = new Map(capabilities.map((c) => [c.metricCode, c]));
  // Metrics the account can provide, plus (for connected accounts) the ones its authorization or the platform does
  // not cover: those are shown with the reason instead of disappearing. Public accounts explain it in one notice.
  // Metrics without any activity in 90 days (cards on a channel that does not use them) are left out (decision #51),
  // and so are the metrics the dashboard does not show (decision #61).
  const shown = (c: MetricCapability | undefined) =>
    !!c && !c.inactive && !HIDDEN_METRICS.has(c.metricCode)
    && (c.available || (account.accessMode === "AUTHORIZED" && (c.state === "PERMISSION_REQUIRED" || c.state === "UNSUPPORTED")));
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
  const selected =
    (chosenCode && byCode.get(chosenCode)) || byCode.get(insight?.views ?? "") || kpiDefinitions[0] || available[0] || null;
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
    { skip: !selected || !previousRange },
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

  if (available.length === 0 || !selected) {
    return (
      <EmptyState
        title="No metrics available"
        description="This account has no metrics with its current access. Reconnecting with more permissions may help."
      />
    );
  }

  const seriesByCode = new Map<string, MetricSeries>();
  for (const s of series.data?.items ?? []) if (!s.dimensionValue && !seriesByCode.has(s.metricCode)) seriesByCode.set(s.metricCode, s);
  const comparisonByCode = new Map(
    [...(dailyComparisons.data?.items ?? []), ...(countComparisons.data?.items ?? [])].map((c) => [c.metricCode, c]),
  );
  const comparisonsError = dailyComparisons.isError ? dailyComparisons : countComparisons.isError ? countComparisons : null;
  const latestByCode = new Map<string, number>();
  for (const s of latest.data?.items ?? []) {
    if (s.dimensionValue || latestByCode.has(s.metricCode)) continue;
    const day = pendingDays.get(s.metricCode);
    const point = s.points.find((p) => p.periodStart === day && p.value !== null) ?? numericPoints(s.points).at(-1);
    if (point?.value !== null && point?.value !== undefined) latestByCode.set(s.metricCode, point.value);
  }
  const loading = series.isLoading || dailyComparisons.isLoading || countComparisons.isLoading;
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
          }),
        };
      }
      const u = unsupported.find((x) => x.code === code);
      return u ? { type: "unsupported" as const, ...u } : null;
    })
    .filter((c): c is NonNullable<typeof c> => c !== null);

  // Chosen metrics hidden until their first report file arrives (YouTube impressions): one line says when they appear.
  const awaitingReports = kpis.codes
    .filter((code) => awaitingFirstReport.has(code))
    .map((code) => ({ definition: byCode.get(code), capability: capabilityByCode.get(code) }))
    .filter((x): x is { definition: MetricDefinition; capability: MetricCapability } => !!x.definition && !!x.capability);

  const selectedSeries = seriesByCode.get(selected.code);
  const currentPoints = selectedSeries?.points ?? [];
  const previousPoints = previousRange ? (previousSeries.data?.items.find((s) => !s.dimensionValue)?.points ?? null) : null;
  const showPrevious = !!previousPoints && numericPoints(previousPoints).length > 0;
  const known = numericPoints(currentPoints);
  const selectedState = stateOf(selected);
  const selectedComparison = comparisonByCode.get(selected.code);
  const total = selectedState.kind === "value" ? selectedState.value : null;
  const totalLabel = selected.aggregation === "SUM" ? "Total" : selected.aggregation === "LAST" ? "Latest" : "For the period";
  const refreshing = series.isFetching || previousSeries.isFetching || dailyComparisons.isFetching || countComparisons.isFetching;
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
      const page = await dispatch(accountsApi.endpoints.getAccountContent.initiate(
        { accountId: account.id, from: range.from, to: range.to, sort: "VIEWS", page: 0, size: 100 },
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
  if (series.isError) {
    body = <ErrorState error={series.error} onRetry={series.refetch} />;
  } else if (series.isLoading) {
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
        ]
          .filter(Boolean)
          .join(" · ") || undefined}
      />
    );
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
        value={total ?? known[0]!.value}
        unit={selected.unit}
        action={older ? { label: "Show a wider range", onClick: () => filters.setPreset("last3m") } : undefined}
      >
        A trend needs at least two values, so no chart is drawn.{" "}
        {isDailyMetric(selected)
          ? `The value is from ${formatCalendarDate(known[0]!.periodStart)}.`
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
            !fullPrevious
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
        <KpiGrid
          cards={cards}
          groups={groups}
          selectedCode={selected.code}
          panelId={panelId}
          platformName={platformName}
          onSelect={setChosenCode}
        />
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
        aria-label={selected.displayName}
        className={cn("flex flex-col gap-4 rounded-lg border border-border bg-surface p-4 transition-opacity", refreshing && "opacity-70")}
      >
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="min-w-0">
            <h3 className="text-base font-semibold">{selected.displayName}</h3>
            <p className="max-w-2xl text-xs text-muted-foreground">{selected.description}</p>
            {total !== null ? (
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
        audience={audience.data}
      />
    </div>
  );
}
