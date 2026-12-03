"use client";

import { AreaChart as AreaIcon, BarChart3, LineChart as LineIcon } from "lucide-react";
import { useState } from "react";
import { Area, Bar, CartesianGrid, ComposedChart, Line, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { Button } from "@/components/ui/button";
import { SegmentedControl } from "@/components/ui/segmented-control";
import type { Granularity, MetricDefinition, MetricUnit } from "@/lib/api-types";
import { EM_DASH, formatAxisValue, formatBucket, formatBucketTick, formatMetricValue, formatSignedChange } from "@/lib/format";
import { cn } from "@/lib/utils";
import { signedTicks } from "../../snapshot-series";
import type { ChartRow } from "./metric-state";

export type ChartType = "line" | "area" | "bar";

function ChartTooltip({
  active,
  payload,
  format,
  granularity,
  showPrevious,
}: {
  active?: boolean;
  payload?: ReadonlyArray<{ payload?: unknown }>;
  format: (value: number | null) => string;
  granularity: Granularity;
  showPrevious: boolean;
}) {
  if (!active || !payload?.length) return null;
  const row = payload[0]?.payload as ChartRow | undefined;
  if (!row) return null;
  return (
    <div className="min-w-48 rounded-lg border border-border bg-surface px-3 py-2 text-xs shadow-md">
      <p className="mb-1.5 text-muted-foreground">{formatBucket(row.date, row.end, granularity)}</p>
      <p className="flex items-center gap-2">
        <span className="h-0.5 w-3 rounded bg-[var(--chart-accent)]" aria-hidden="true" />
        <span className="text-sm font-semibold text-foreground">{format(row.current)}</span>
        {row.provisional ? <span className="text-muted-foreground">provisional</span> : null}
      </p>
      {row.detail ? <p className="mt-1 text-muted-foreground">{row.detail}</p> : null}
      {showPrevious && row.previousDate ? (
        <p className="mt-1 flex items-center gap-2">
          <span className="h-0.5 w-3 rounded border-t border-dashed border-[var(--chart-muted)]" aria-hidden="true" />
          <span className="font-semibold text-foreground">{row.previous === null ? "no data" : format(row.previous)}</span>
          <span className="text-muted-foreground">{formatBucket(row.previousDate, row.previousEnd ?? row.previousDate, granularity)}</span>
        </p>
      ) : null}
    </div>
  );
}

/** The chart of the selected metric over the period, with the comparison period as a muted dashed line or bars. */
export function MetricChart({
  definition,
  rows,
  granularity,
  showPrevious,
  signed = false,
  formatValue,
  label = definition.displayName,
}: {
  definition: MetricDefinition;
  rows: ChartRow[];
  granularity: Granularity;
  showPrevious: boolean;
  /** Changes (TikTok's day-to-day change of a total): bars by default, a scale that always includes zero, signed values. */
  signed?: boolean;
  /** Formats values on the axis and in the tooltip instead of the metric's unit (the engagement rate's two decimals). */
  formatValue?: (value: number) => string;
  /** What the chart shows, for screen readers (the metric's name by default). */
  label?: string;
}) {
  // Counts recorded over time (subscribers) read best as a line fitted to the values; flows start at zero.
  const counter = definition.aggregation === "LAST";
  const [chosen, setChosen] = useState<ChartType | null>(null);
  const type: ChartType = chosen ?? (signed ? "bar" : "line");
  const format = (value: number | null) =>
    value === null
      ? EM_DASH
      : formatValue
        ? formatValue(value)
        : signed
          ? formatSignedChange(value, definition.unit)
          : formatMetricValue(value, definition.unit);
  const dots = rows.length <= 31;
  const shownValues = rows.flatMap((r) => [r.current, showPrevious ? r.previous : null]).filter((v): v is number => v !== null);
  const ticks = signed && shownValues.length > 0 ? signedTicks(shownValues, definition.unit === "COUNT" && !formatValue) : null;
  const gradientId = `grad-${definition.code.replace(/\W/g, "")}`;

  return (
    <div className="flex flex-col gap-2">
      <div className="flex flex-wrap items-center justify-between gap-2">
        {showPrevious ? (
          <p className="flex items-center gap-3 text-xs text-muted-foreground" aria-hidden="true">
            <span className="inline-flex items-center gap-1.5">
              <span className="h-0.5 w-4 rounded bg-[var(--chart-accent)]" /> This period
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="w-4 border-t-2 border-dashed border-[var(--chart-muted)]" /> Previous period
            </span>
          </p>
        ) : (
          <span />
        )}
        <SegmentedControl
          label="Chart type"
          size="xs"
          value={type}
          onChange={setChosen}
          options={[
            { value: "line", label: <LineIcon className="size-3.5" />, ariaLabel: "Line chart" },
            { value: "area", label: <AreaIcon className="size-3.5" />, ariaLabel: "Area chart" },
            { value: "bar", label: <BarChart3 className="size-3.5" />, ariaLabel: "Bar chart" },
          ]}
        />
      </div>
      <div className="h-72 sm:h-80" role="img" aria-label={`${label} by ${granularity.toLowerCase()}`}>
        <ResponsiveContainer width="100%" height="100%">
          <ComposedChart data={rows} margin={{ top: 8, right: 8, bottom: 0, left: 0 }} barGap={2} barCategoryGap="20%">
            <defs>
              <linearGradient id={gradientId} x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stopColor="var(--chart-accent)" stopOpacity={0.22} />
                <stop offset="100%" stopColor="var(--chart-accent)" stopOpacity={0.02} />
              </linearGradient>
            </defs>
            <CartesianGrid vertical={false} stroke="var(--chart-grid)" />
            <XAxis
              dataKey="date"
              tickFormatter={(v: string) => formatBucketTick(v, granularity)}
              tick={{ fontSize: 11, fill: "var(--chart-axis)" }}
              tickLine={false}
              axisLine={false}
              minTickGap={28}
            />
            <YAxis
              // Changes: bars always grow from zero (losses go below it).
              domain={
                ticks
                  ? [ticks[0]!, ticks.at(-1)!]
                  : counter && type !== "bar" ? ["dataMin", "dataMax"] : [0, "auto"]
              }
              ticks={ticks ?? undefined}
              tickFormatter={(v: number) => (formatValue ? formatValue(v) : formatAxisValue(v, definition.unit))}
              tick={{ fontSize: 11, fill: "var(--chart-axis)" }}
              tickLine={false}
              axisLine={false}
              width={56}
              allowDecimals={definition.unit !== "COUNT" || !!formatValue}
            />
            <Tooltip
              cursor={type === "bar" ? { fill: "var(--muted)", opacity: 0.5 } : { stroke: "var(--muted-foreground)", strokeWidth: 1, strokeOpacity: 0.4 }}
              content={(props) => (
                <ChartTooltip active={props.active} payload={props.payload} format={format} granularity={granularity} showPrevious={showPrevious} />
              )}
            />
            {showPrevious && type === "bar" ? (
              <Bar dataKey="previous" fill="var(--chart-muted)" radius={[4, 4, 0, 0]} maxBarSize={24} isAnimationActive={false} />
            ) : null}
            {showPrevious && type !== "bar" ? (
              <Line
                type="monotone"
                dataKey="previous"
                stroke="var(--chart-muted)"
                strokeWidth={1.5}
                strokeDasharray="4 4"
                dot={false}
                activeDot={{ r: 3, fill: "var(--chart-muted)", stroke: "var(--surface)", strokeWidth: 2 }}
                isAnimationActive={false}
              />
            ) : null}
            {type === "bar" ? (
              <Bar dataKey="current" fill="var(--chart-accent)" radius={[4, 4, 0, 0]} maxBarSize={24} isAnimationActive={false} />
            ) : type === "area" ? (
              <Area
                type="monotone"
                dataKey="current"
                stroke="var(--chart-accent)"
                strokeWidth={2}
                fill={`url(#${gradientId})`}
                dot={dots ? { r: 2.5, fill: "var(--chart-accent)", strokeWidth: 0 } : false}
                activeDot={{ r: 4, fill: "var(--chart-accent)", stroke: "var(--surface)", strokeWidth: 2 }}
                isAnimationActive={false}
              />
            ) : (
              <Line
                type="monotone"
                dataKey="current"
                stroke="var(--chart-accent)"
                strokeWidth={2}
                dot={dots ? { r: 2.5, fill: "var(--chart-accent)", strokeWidth: 0 } : false}
                activeDot={{ r: 4, fill: "var(--chart-accent)", stroke: "var(--surface)", strokeWidth: 2 }}
                isAnimationActive={false}
              />
            )}
          </ComposedChart>
        </ResponsiveContainer>
      </div>
      {/* Text alternative for screen readers; the visible table is the Table view. */}
      <ul className="sr-only">
        {rows.map((r) => (
          <li key={r.date}>
            {formatBucket(r.date, r.end, granularity)}: {format(r.current)}
          </li>
        ))}
      </ul>
    </div>
  );
}

/** Why the chart is not drawn: one value only, nothing yet, or a grouping the platform does not report. */
export function ChartNotice({
  title,
  value,
  unit,
  tone = "neutral",
  children,
  action,
}: {
  title: string;
  value?: number | null;
  unit?: MetricUnit;
  tone?: "neutral" | "warning";
  children: React.ReactNode;
  action?: { label: string; onClick: () => void };
}) {
  return (
    <div className="flex flex-col items-start gap-2 py-6">
      {value !== undefined ? <p className="text-4xl font-semibold tabular-nums">{formatMetricValue(value ?? null, unit ?? "COUNT")}</p> : null}
      <p className={cn("text-sm font-medium", tone === "warning" ? "text-warning" : "text-foreground")}>{title}</p>
      <div className="max-w-2xl text-sm text-muted-foreground">{children}</div>
      {action ? (
        <Button variant="secondary" size="sm" onClick={action.onClick}>
          {action.label}
        </Button>
      ) : null}
    </div>
  );
}
