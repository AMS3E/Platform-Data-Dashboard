"use client";

import { useEffect, useState } from "react";
import { shallowEqual } from "react-redux";
import { SegmentedControl } from "@/components/ui/segmented-control";
import { Skeleton } from "@/components/ui/skeleton";
import { ErrorState } from "@/components/ui/states";
import type { Comparison, MetricCapability, MetricDefinition, MetricUnit, PlatformCode } from "@/lib/api-types";
import { formatCalendarDate, formatMetricValue } from "@/lib/format";
import { HIDDEN_METRICS } from "@/lib/hidden-metrics";
import { getDisplayTimeZone, timeZoneLabel, zonedFormat } from "@/lib/time-zone";
import { cn } from "@/lib/utils";
import { useAppDispatch, useAppSelector } from "@/store/hooks";
import { analyticsApi, type ComparisonsQuery } from "../../api/analytics-api";
import { CARD_LABELS } from "./kpi-preferences";

/** The metrics of the monthly overview per platform, in order; each gets its own chart and scale (decision #64). */
const MONTHLY_METRICS: Partial<Record<PlatformCode, string[]>> = {
  YOUTUBE: ["youtube.channel.subscribers", "youtube.views", "youtube.impressions"],
  FACEBOOK: ["facebook.followers", "facebook.views", "facebook.post_engagements"],
  TIKTOK: ["tiktok.followers", "tiktok.video_views", "tiktok.likes"],
};
/** The validated series palette, in fixed order (globals.css). */
const COLORS = ["var(--series-1)", "var(--series-2)", "var(--series-3)"];
const MONTH_COUNTS = [3, 6, 12] as const;

interface Month {
  key: string;
  from: string;
  to: string;
  /** The current month, up to the newest complete reporting day. */
  partial: boolean;
}

/** This month so far and the {@code count} complete months before it, oldest first. */
export function monthsBefore(reportingDay: string, count: number): Month[] {
  const [y, m] = reportingDay.split("-").map(Number) as [number, number];
  const iso = (d: Date) => d.toISOString().slice(0, 10);
  const list: Month[] = [];
  for (let i = count; i >= 0; i--) {
    const start = iso(new Date(Date.UTC(y, m - 1 - i, 1)));
    const end = iso(new Date(Date.UTC(y, m - i, 0)));
    const to = i === 0 ? reportingDay : end;
    list.push({ key: start.slice(0, 7), from: start, to, partial: to !== end });
  }
  return list;
}

const monthName = (from: string, style: "short" | "long") =>
  new Intl.DateTimeFormat("en-US", { month: style, ...(style === "long" ? { year: "numeric" } : {}), timeZone: "UTC" })
    .format(Date.parse(`${from}T00:00:00Z`));
const compact = new Intl.NumberFormat("en-US", { notation: "compact", maximumFractionDigits: 1 });

/** Each month's totals as the platform reports them (one request per month, the same as the cards' period totals). */
function useMonthTotals(accountId: string, months: Month[], metrics: string[]) {
  const dispatch = useAppDispatch();
  const queries: ComparisonsQuery[] = metrics.length === 0
    ? []
    : months.map((month) => ({ from: month.from, to: month.to, compare: "NONE", accountIds: [accountId], metrics }));
  const key = JSON.stringify(queries);
  useEffect(() => {
    const subscriptions = (JSON.parse(key) as ComparisonsQuery[]).map((q) => dispatch(analyticsApi.endpoints.getComparisons.initiate(q)));
    return () => subscriptions.forEach((s) => s.unsubscribe());
  }, [dispatch, key]);
  const data = useAppSelector((state) => queries.map((q) => analyticsApi.endpoints.getComparisons.select(q)(state).data), shallowEqual);
  const loading = useAppSelector((state) => queries.some((q) => analyticsApi.endpoints.getComparisons.select(q)(state).isLoading));
  const failed = useAppSelector((state) => queries.some((q) => analyticsApi.endpoints.getComparisons.select(q)(state).isError));
  return { data, loading, failed, retry: () => queries.forEach((q) => dispatch(analyticsApi.endpoints.getComparisons.initiate(q, { forceRefetch: true }))) };
}

interface MonthBar {
  key: string;
  label: string;
  full: string;
  partial: boolean;
  value: number | null;
  text: string;
  covers: string;
}

/** Plot height in pixels (the value labels sit above it). */
const PLOT_HEIGHT = 132;

/**
 * One metric's months as bars on its own scale: the value above each bar ("–" for a month without one), the month
 * below, the full value and what the bar covers on hover (the table after it has the same values for screen readers).
 * This month so far is lighter.
 */
function MonthBars({ list, color, unit, name, platformName }: {
  list: MonthBar[];
  color: string;
  unit: MetricUnit;
  name: string;
  platformName: string;
}) {
  const max = Math.max(0, ...list.map((b) => b.value ?? 0));
  return (
    <div className="flex flex-col" aria-hidden="true">
      <div className="flex items-end gap-1.5 border-b border-[var(--chart-grid)] pt-5" style={{ height: PLOT_HEIGHT + 20 }}>
        {list.map((bar) => {
          const height = bar.value === null || max === 0 ? 0 : Math.max(2, Math.round((bar.value / max) * PLOT_HEIGHT));
          return (
            <div key={bar.key} className="group relative flex h-full min-w-0 flex-1 flex-col items-center justify-end">
              <span className={cn("mb-1 text-[11px] tabular-nums", bar.value === null ? "text-subtle-foreground" : "text-foreground")}>
                {bar.text}
              </span>
              <span
                className="block w-full max-w-11 rounded-t-[4px] transition-opacity group-hover:opacity-80"
                style={{ height, background: color, opacity: bar.partial ? 0.45 : 1 }}
              />
              <span
                role="tooltip"
                className="pointer-events-none absolute bottom-full left-1/2 z-10 mb-1 hidden w-max max-w-56 -translate-x-1/2 rounded-md border border-border bg-popover px-2.5 py-1.5 text-xs shadow-md group-hover:block"
              >
                <span className="block font-medium">{bar.full}</span>
                <span className="block tabular-nums">
                  {name}: {bar.value === null ? `not provided by ${platformName}` : formatMetricValue(bar.value, unit)}
                </span>
                {bar.covers ? <span className="block text-muted-foreground">{bar.covers}</span> : null}
              </span>
            </div>
          );
        })}
      </div>
      <div className="flex gap-1.5 pt-1.5">
        {list.map((bar) => (
          <span key={bar.key} className="min-w-0 flex-1 truncate text-center text-[11px] text-[var(--chart-axis)]">{bar.label}</span>
        ))}
      </div>
    </div>
  );
}

/**
 * The monthly overview: one small bar chart per metric (Total subscribers, Views, Impressions for YouTube), each on its
 * own scale, one bar per month with its value on top: the last 3, 6 or 12 complete months and this month so far (a
 * lighter bar). Values are the platform's own monthly totals (counts: the count at the end of the month); a month the
 * platform does not provide shows "–" and the chart says why. Not affected by the date filter.
 */
export function MonthlyOverview({
  accountId,
  platform,
  platformName,
  definitions,
  capabilities,
  reportingDay,
  releasedThrough,
}: {
  accountId: string;
  platform: PlatformCode;
  platformName: string;
  definitions: Map<string, MetricDefinition>;
  capabilities: Map<string, MetricCapability>;
  /** The newest complete reporting day: this month runs up to it. */
  reportingDay: string;
  /** Newest day the platform has released daily analytics for. */
  releasedThrough: string | null;
}) {
  const [count, setCount] = useState<(typeof MONTH_COUNTS)[number]>(3);
  const waitingForFirstReport = (c: MetricCapability | undefined) => c?.state === "PENDING" && !!c.expectedBy && !c.latestDate;
  const metrics = (MONTHLY_METRICS[platform] ?? []).filter((code) => {
    const c = capabilities.get(code);
    return definitions.has(code) && !HIDDEN_METRICS.has(code) && !!c && !c.inactive && (c.available || waitingForFirstReport(c));
  });
  const months = monthsBefore(reportingDay, count);
  const totals = useMonthTotals(accountId, months, metrics);
  if (metrics.length === 0) return null;

  const zone = getDisplayTimeZone();
  const zoneName = `${timeZoneLabel(zone).split(" (")[0]} time`;
  const current = months.at(-1)!;

  function bars(code: string, definition: MetricDefinition): MonthBar[] {
    const daily = definition.aggregation !== "LAST";
    return months.map((month, i) => {
      const row: Comparison | undefined = totals.data[i]?.items.find((c) => c.metricCode === code);
      const value = row?.current.value ?? null;
      const through = daily && month.partial && releasedThrough && releasedThrough >= month.from ? releasedThrough : month.to;
      const first = i === 0 || month.from.endsWith("-01-01");
      return {
        key: month.key,
        label: first ? `${monthName(month.from, "short")} ${month.from.slice(0, 4)}` : monthName(month.from, "short"),
        full: monthName(month.from, "long"),
        partial: month.partial,
        value,
        text: value === null ? "–" : compact.format(value),
        covers: month.partial ? `${formatCalendarDate(month.from)} – ${formatCalendarDate(through)} (this month so far)` : "",
      };
    });
  }

  function note(code: string, definition: MetricDefinition, list: MonthBar[]): string | null {
    const capability = capabilities.get(code);
    const missing = list.some((b) => b.value === null);
    if (waitingForFirstReport(capability)) {
      const when = capability?.expectedAt
        ? `${zonedFormat({ weekday: "short", month: "short", day: "numeric", hour: "numeric", minute: "2-digit" }, zone).format(Date.parse(capability.expectedAt))} ${zoneName}`
        : capability?.expectedBy ? formatCalendarDate(capability.expectedBy) : null;
      return `Arrives with ${platformName}'s first report file${when ? `, expected by ${when}` : ""}; it brings up to 30 days before it. Checked every 15 minutes while it is due.`;
    }
    if (definition.aggregation === "LAST") {
      if (platform === "FACEBOOK") {
        // Facebook followers: end-of-day counts from Page Insights (up to two years back), today's from the Page.
        return missing && capability?.firstDate
          ? `Count at the end of each month, from Facebook Page Insights since ${formatCalendarDate(capability.firstDate)}; earlier months have none.`
          : "Count at the end of each month, from Facebook Page Insights.";
      }
      return missing && capability?.firstDate
        ? `Count at the end of each month. ${platformName} gives only today's count, so the dashboard records it itself, since ${formatCalendarDate(capability.firstDate)}; earlier months have none.`
        : "Count at the end of each month.";
    }
    if (definition.derived) {
      // TikTok: the daily changes the dashboard measured between its syncs, added up per month.
      return capability?.firstDate
        ? `Measured by the dashboard: the daily changes between its syncs, added up per month, since ${formatCalendarDate(capability.firstDate)}.`
        : "Measured by the dashboard: the daily changes between its syncs, added up per month. The first value appears the day after the first sync.";
    }
    if (missing && capability?.firstDate) {
      return `${platformName}'s own total for each month, from ${formatCalendarDate(capability.firstDate)} (the first day ${platformName} provides).`;
    }
    return `${platformName}'s own total for each month.`;
  }

  return (
    <section aria-labelledby="monthly-heading" className="flex flex-col gap-3">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div className="min-w-0">
          <h2 id="monthly-heading" className="text-sm font-semibold">Monthly overview</h2>
          <p className="text-xs text-muted-foreground">
            {metrics.some((code) => definitions.get(code)?.derived)
              ? `Each month from ${platformName}'s counts and the changes the dashboard measured, every metric on its own scale.`
              : `Each month as ${platformName} reports it, every metric on its own scale.`}{" "}
            The lighter bar is this month so far
            {releasedThrough && releasedThrough >= current.from ? ` (daily numbers up to ${formatCalendarDate(releasedThrough)})` : ""}.
            Not affected by the date range above.
          </p>
        </div>
        <SegmentedControl
          label="Months shown"
          value={String(count) as `${(typeof MONTH_COUNTS)[number]}`}
          onChange={(v) => setCount(Number(v) as (typeof MONTH_COUNTS)[number])}
          options={MONTH_COUNTS.map((n) => ({ value: String(n) as `${typeof n}`, label: `${n} months` }))}
        />
      </div>
      {totals.failed ? (
        <ErrorState error={{ status: "FETCH_ERROR", error: "The monthly totals could not be loaded." }} onRetry={totals.retry} />
      ) : (
        <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">
          {metrics.map((code, index) => {
            const definition = definitions.get(code)!;
            const list = bars(code, definition);
            const name = CARD_LABELS[code] ?? definition.displayName;
            const color = COLORS[index % COLORS.length]!;
            return (
              <figure key={code} className="flex min-w-0 flex-col gap-2 rounded-lg border border-border bg-surface p-3">
                <figcaption className="flex items-center gap-2 text-xs font-medium text-muted-foreground">
                  <span className="size-2.5 rounded-sm" style={{ background: color }} aria-hidden="true" />
                  {name}
                </figcaption>
                {totals.loading ? (
                  <Skeleton className="h-44" />
                ) : (
                  <MonthBars list={list} color={color} unit={definition.unit} name={name} platformName={platformName} />
                )}
                <p className="text-xs text-muted-foreground">{note(code, definition, list)}</p>
                <table className="sr-only">
                  <caption>{name} per month</caption>
                  <tbody>
                    {list.map((bar) => (
                      <tr key={bar.key}>
                        <th scope="row">{bar.full}{bar.partial ? " (so far)" : ""}</th>
                        <td>{bar.value === null ? "not provided" : formatMetricValue(bar.value, definition.unit)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </figure>
            );
          })}
        </div>
      )}
    </section>
  );
}
