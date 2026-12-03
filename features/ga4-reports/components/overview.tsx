"use client";

import { useState } from "react";
import { BarChart3, Table2 } from "lucide-react";
import { Card } from "@/components/ui/card";
import { SegmentedControl } from "@/components/ui/segmented-control";
import { BlockSkeleton, CardGridSkeleton, ErrorState } from "@/components/ui/states";
import { MetricChart } from "@/features/analytics/components/channel/metric-chart";
import type { ChartRow } from "@/features/analytics/components/channel/metric-state";
import type { Account, MetricDefinition } from "@/lib/api-types";
import type { DateRange } from "@/lib/date-range";
import { formatBucket, formatRange } from "@/lib/format";
import { awaiting } from "@/lib/query-state";
import { cn } from "@/lib/utils";
import { useGetGa4ReportsQuery } from "../api/ga4-reports-api";
import { formatGa4Value } from "../format";
import { apiMetrics, type Ga4MetricSpec } from "../report-specs";
import type { Ga4ReportResult } from "../types";
import {
  GRAIN_DIMENSION,
  autoGrain,
  change,
  isoDay,
  metricColumns,
  specType,
  specValue,
  timeBuckets,
  zeroWhenMissing,
  type Ga4Bucket,
  type Ga4Grain,
} from "../values";
import { Ga4Change } from "./change";
import { QualityNotes } from "./quality-notes";

/** MetricChart draws dashboard metrics; a GA4 metric is described to it as a summed account metric. */
function chartDefinition(spec: Ga4MetricSpec): MetricDefinition {
  return {
    code: `ga4report.${spec.id}`,
    platform: "GOOGLE_ANALYTICS",
    displayName: spec.label,
    description: "",
    category: "ENGAGEMENT",
    scope: "ACCOUNT",
    kind: "FLOW",
    aggregation: "SUM",
    unit: "COUNT",
    supportedPeriods: ["DAY"],
    accessRequirement: "AUTHORIZED",
    derived: Boolean(spec.ratio),
    dimensionKey: null,
    deprecatedOn: null,
    notes: null,
  };
}

/** Per-day metrics: the average of the days Google returned (in the bucket, or in the whole period). */
function dailyAverage(spec: Ga4MetricSpec, report: Ga4ReportResult | undefined, part: "current" | "previous", from?: string, to?: string) {
  if (!report?.[part]) return null;
  const columns = metricColumns(report);
  const values = report[part]!.rows
    .filter((r) => {
      const day = isoDay(r.dimensionValues[0] ?? "");
      return (!from || day >= from) && (!to || day <= to);
    })
    .map((r) => specValue(spec, r.metricValues, columns))
    .filter((v): v is number => v !== null);
  return values.length ? values.reduce((a, b) => a + b, 0) / values.length : null;
}

/** Values per bucket: Google's row for the bucket, zero for counts Google left out (no activity), else unknown. */
function bucketValues(spec: Ga4MetricSpec, result: Ga4ReportResult, part: "current" | "previous", buckets: Ga4Bucket[]) {
  const columns = metricColumns(result);
  const rows = result[part]?.rows ?? [];
  const byKey = new Map(rows.map((r) => [r.dimensionValues[0] ?? "", r.metricValues]));
  const zero = zeroWhenMissing(spec, specType(spec, result));
  return buckets.map((b) => {
    const values = byKey.get(b.key);
    return values ? specValue(spec, values, columns) : zero ? 0 : null;
  });
}

/** Tab columns by number of metrics (whole class names, so Tailwind keeps them). */
const TAB_COLUMNS: Record<number, string> = { 1: "grid-cols-1", 2: "sm:grid-cols-2", 3: "sm:grid-cols-3", 4: "sm:grid-cols-2 lg:grid-cols-4" };

const GRAINS: { value: Ga4Grain; label: string }[] = [
  { value: "DAY", label: "Daily" },
  { value: "WEEK", label: "Weekly" },
  { value: "MONTH", label: "Monthly" },
];

/**
 * A category's overview: metric tiles over the period with their change, the selected one charted by day, week or
 * month with the comparison period (Google Analytics' own time dimensions), as a chart or a table.
 */
export function Ga4Overview({
  account,
  metrics,
  range,
  previous,
  variant = "tiles",
}: {
  account: Account;
  metrics: Ga4MetricSpec[];
  range: DateRange;
  previous: DateRange | null;
  /** tiles: a card per metric above the chart; tabs: the metrics as tabs heading the chart's card (Reports snapshot). */
  variant?: "tiles" | "tabs";
}) {
  const [selectedId, setSelectedId] = useState(metrics[0]!.id);
  const [chosenGrain, setChosenGrain] = useState<Ga4Grain | null>(null);
  const [view, setView] = useState<"chart" | "table">("chart");
  const grain = chosenGrain ?? autoGrain(range);
  // Per-day metrics (DAU / MAU…) get a daily request of their own: in the same request they change Google's user counts.
  const names = apiMetrics(metrics.filter((x) => !x.perDay));
  const dailyNames = apiMetrics(metrics.filter((x) => x.perDay));
  const compare = previous ? { compareFrom: previous.from, compareTo: previous.to } : {};
  const query = useGetGa4ReportsQuery({
    accountId: account.id,
    reports: [
      { metrics: names, from: range.from, to: range.to, ...compare },
      { dimensions: [GRAIN_DIMENSION[grain]], metrics: names, from: range.from, to: range.to, ...compare, limit: 1000 },
      ...(dailyNames.length
        ? [{ dimensions: ["date"], metrics: dailyNames, from: range.from, to: range.to, ...compare, limit: 1000 }]
        : []),
    ],
  });
  const [totals, series, daily] = query.currentData ?? [];
  const selected = metrics.find((x) => x.id === selectedId) ?? metrics[0]!;

  if (query.isError && !awaiting(query)) {
    return <ErrorState error={query.error} onRetry={query.refetch} title="The overview could not be loaded from Google Analytics" />;
  }

  const total = (spec: Ga4MetricSpec, part: "current" | "previous") => {
    if (spec.perDay) return dailyAverage(spec, daily, part);
    if (!totals) return null;
    const p = totals[part];
    if (!p) return null;
    // No dimensions: the one row is the total (no row means every metric was zero).
    const values = p.totals?.length ? p.totals : p.rows[0]?.metricValues;
    return values ? specValue(spec, values, metricColumns(totals)) : zeroWhenMissing(spec, specType(spec, totals)) ? 0 : null;
  };

  const buckets = timeBuckets(range, grain);
  const previousBuckets = previous ? timeBuckets(previous, grain) : null;
  const current = selected.perDay
    ? buckets.map((b) => dailyAverage(selected, daily, "current", b.from, b.to))
    : series
      ? bucketValues(selected, series, "current", buckets)
      : [];
  const before = !previousBuckets
    ? []
    : selected.perDay
      ? previousBuckets.map((b) => dailyAverage(selected, daily, "previous", b.from, b.to))
      : series
        ? bucketValues(selected, series, "previous", previousBuckets)
        : [];
  const rows: ChartRow[] = buckets.map((b, i) => ({
    date: b.from,
    end: b.to,
    current: current[i] ?? null,
    previous: previousBuckets ? (before[i] ?? null) : null,
    previousDate: previousBuckets?.[i]?.from ?? null,
    previousEnd: previousBuckets?.[i]?.to ?? null,
    provisional: false,
  }));
  const type = specType(selected, selected.perDay ? daily : (totals ?? series));
  const currency = totals?.currencyCode ?? series?.currencyCode ?? null;
  const format = (v: number | null) => formatGa4Value(v, type, selected.apiName ?? selected.id, currency);

  const tabs = metrics.map((spec) => {
    const now = total(spec, "current");
    const then = previous ? total(spec, "previous") : null;
    const active = spec.id === selected.id;
    const specFormat = (v: number | null) =>
      formatGa4Value(v, specType(spec, spec.perDay ? daily : totals), spec.apiName ?? spec.id, totals?.currencyCode);
    return { spec, now, then, active, specFormat };
  });

  const controls = (
    <div className="flex flex-wrap items-center gap-2">
      <SegmentedControl label="Group by" size="xs" value={grain} onChange={setChosenGrain} options={GRAINS} />
      <SegmentedControl
        label="Show as"
        size="xs"
        value={view}
        onChange={setView}
        options={[
          { value: "chart", label: <BarChart3 className="h-3.5 w-3.5" aria-hidden="true" />, ariaLabel: "Chart" },
          { value: "table", label: <Table2 className="h-3.5 w-3.5" aria-hidden="true" />, ariaLabel: "Table" },
        ]}
      />
    </div>
  );

  const body = (
    <>
      {!series ? (
        <BlockSkeleton className="h-72" label="Loading the chart" />
      ) : view === "chart" ? (
        <MetricChart
          definition={chartDefinition(selected)}
          rows={rows}
          granularity={grain}
          showPrevious={Boolean(previous)}
          formatValue={(v) => format(v)}
          label={selected.label}
        />
      ) : (
        <div className="relative max-h-96 overflow-auto">
          <table className="w-full text-[13px]">
            <caption className="sr-only">{selected.label} by period</caption>
            <thead className="sticky top-0 bg-card">
              <tr className="text-left text-[11px] uppercase tracking-wide text-subtle-foreground">
                <th scope="col" className="py-1.5 pr-3 font-medium">Period</th>
                <th scope="col" className="py-1.5 pr-3 text-right font-medium">This period</th>
                {previous ? <th scope="col" className="py-1.5 pr-3 font-medium">Compared with</th> : null}
                {previous ? <th scope="col" className="py-1.5 text-right font-medium">Value</th> : null}
              </tr>
            </thead>
            <tbody>
              {rows.map((r) => (
                <tr key={r.date} className="border-t border-border">
                  <th scope="row" className="py-1.5 pr-3 text-left font-normal text-foreground">{formatBucket(r.date, r.end, grain)}</th>
                  <td className="py-1.5 pr-3 text-right tabular-nums text-foreground">{format(r.current)}</td>
                  {previous ? (
                    <td className="py-1.5 pr-3 text-muted-foreground">
                      {r.previousDate ? formatBucket(r.previousDate, r.previousEnd ?? r.previousDate, grain) : ""}
                    </td>
                  ) : null}
                  {previous ? <td className="py-1.5 text-right tabular-nums text-foreground">{r.previousDate ? format(r.previous) : ""}</td> : null}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      {selected.perDay ? (
        <p className="text-xs text-subtle-foreground">
          Google Analytics reports {selected.label} per day; weeks and months show the average of their days.
        </p>
      ) : null}
      <QualityNotes reports={[totals, series, daily]} />
    </>
  );

  if (variant === "tabs") {
    // Reports snapshot: the metric tabs head the chart's card, as in Google Analytics.
    return (
      <Card className="flex min-w-0 flex-col overflow-hidden p-0">
        {!totals ? (
          <BlockSkeleton className="h-24" label="Loading the metrics" />
        ) : (
          <div role="tablist" aria-label="Overview metrics" className={cn("grid border-b border-border", TAB_COLUMNS[Math.min(tabs.length, 4)])}>
            {tabs.map(({ spec, now, then, active, specFormat }) => (
              <button
                key={spec.id}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => setSelectedId(spec.id)}
                className={cn(
                  "-mb-px flex min-w-0 flex-col gap-1 border-b-2 px-5 py-4 text-left transition-colors hover:bg-muted/40",
                  active ? "border-primary" : "border-transparent",
                )}
              >
                <span className={cn("truncate text-[13px]", active ? "text-foreground" : "text-muted-foreground")}>{spec.label}</span>
                <span className="text-3xl font-semibold tabular-nums text-foreground">{specFormat(now)}</span>
                {previous ? (
                  <span className="flex flex-wrap items-center gap-1.5 text-xs text-subtle-foreground">
                    <Ga4Change value={change(now, then)} />
                    <span>vs {specFormat(then)}</span>
                  </span>
                ) : null}
              </button>
            ))}
          </div>
        )}
        <div className="flex flex-col gap-3 p-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <p className="text-[13px] text-muted-foreground">
              {formatRange(range.from, range.to)}
              {previous ? ` compared with ${formatRange(previous.from, previous.to)}` : ""}
            </p>
            {controls}
          </div>
          {body}
        </div>
      </Card>
    );
  }

  return (
    <div className="flex flex-col gap-4">
      {!totals ? (
        <CardGridSkeleton count={Math.min(metrics.length, 6)} className="lg:grid-cols-3" />
      ) : (
        <div role="tablist" aria-label="Overview metrics" className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {tabs.map(({ spec, now, then, active, specFormat }) => (
            <button
              key={spec.id}
              type="button"
              role="tab"
              aria-selected={active}
              onClick={() => setSelectedId(spec.id)}
              className={cn(
                "flex flex-col gap-1 rounded-lg border bg-card p-4 text-left transition-colors hover:border-border-strong",
                active ? "border-primary ring-1 ring-primary" : "border-border",
              )}
            >
              <span className="text-[13px] text-muted-foreground">
                {spec.label}
                {spec.perDay ? <span className="text-subtle-foreground"> · daily average</span> : null}
              </span>
              <span className="text-2xl font-semibold tabular-nums text-foreground">{specFormat(now)}</span>
              {previous ? (
                <span className="flex flex-wrap items-center gap-1.5 text-xs text-subtle-foreground">
                  <Ga4Change value={change(now, then)} />
                  <span>vs {specFormat(then)}</span>
                </span>
              ) : null}
            </button>
          ))}
        </div>
      )}

      <Card className="flex flex-col gap-3 p-4">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="min-w-0 space-y-0.5">
            <h3 className="text-sm font-semibold text-foreground">{selected.label}</h3>
            <p className="text-[13px] text-muted-foreground">
              {formatRange(range.from, range.to)}
              {previous ? ` compared with ${formatRange(previous.from, previous.to)}` : ""}
            </p>
          </div>
          {controls}
        </div>
        {body}
      </Card>
    </div>
  );
}
