"use client";

import {
  CartesianGrid,
  Legend,
  Line,
  LineChart,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import type { ChartAnnotation, MetricSeries, MetricUnit } from "@/lib/api-types";
import { formatAxisValue, formatCalendarDate, formatMetricValue } from "@/lib/format";
import { EmptyState } from "@/components/ui/states";
import { SERIES_COLORS } from "@/lib/chart-colors";

const COLORS = SERIES_COLORS;

export interface TrendChartProps {
  title: string;
  series: MetricSeries[];
  unit: MetricUnit;
  /** Label for each series key (e.g. account name). */
  seriesLabel: (series: MetricSeries) => string;
  annotations?: ChartAnnotation[];
  height?: number;
}

function seriesKey(index: number): string {
  return `s${index}`;
}

/** Line chart with a visually hidden data table as its text alternative. */
export function TrendChart({ title, series, unit, seriesLabel, annotations = [], height = 260 }: TrendChartProps) {
  // A series counts only with at least one recorded value (empty periods come back as null points).
  const known = (s: MetricSeries) => s.points.filter((p) => p.value !== null).length;
  const withData = series.filter((s) => known(s) > 0);
  if (withData.length === 0) {
    return (
      <figure className="flex flex-col gap-2">
        <figcaption className="text-sm font-medium">{title}</figcaption>
        <EmptyState title="No data for this period" description="Nothing was recorded for this metric in the selected period." />
      </figure>
    );
  }
  // With very few values a line would be invisible: draw each value as a dot and say why there is no line yet.
  const sparse = withData.every((s) => known(s) < 2);

  const rows = new Map<string, Record<string, string | number | null>>();
  withData.forEach((s, index) => {
    for (const point of s.points) {
      const row = rows.get(point.periodStart) ?? { date: point.periodStart };
      row[seriesKey(index)] = point.value;
      rows.set(point.periodStart, row);
    }
  });
  const data = Array.from(rows.values()).sort((a, b) => String(a.date).localeCompare(String(b.date)));
  const dates = new Set(data.map((d) => String(d.date)));

  return (
    <figure className="flex flex-col gap-2">
      <figcaption className="text-sm font-medium">{title}</figcaption>
      {sparse ? (
        <p className="text-xs text-muted-foreground">
          One recorded value in this period, shown as a dot; the line appears once there is a second value.
        </p>
      ) : null}
      <div style={{ height }} aria-hidden="true">
        <ResponsiveContainer width="100%" height="100%">
          <LineChart data={data} margin={{ top: 8, right: 12, bottom: 0, left: 0 }}>
            <CartesianGrid vertical={false} stroke="var(--chart-grid)" />
            <XAxis
              dataKey="date"
              tickFormatter={(v: string) => formatCalendarDate(v)}
              tick={{ fontSize: 11, fill: "var(--chart-axis)" }}
              minTickGap={24}
            />
            <YAxis
              tickFormatter={(v: number) => formatAxisValue(v, unit)}
              tick={{ fontSize: 11, fill: "var(--chart-axis)" }}
              width={56}
            />
            <Tooltip
              labelFormatter={(v) => formatCalendarDate(String(v))}
              formatter={(value) => formatMetricValue(typeof value === "number" ? value : null, unit)}
              contentStyle={{ background: "var(--surface-raised)", border: "1px solid var(--border)", borderRadius: 8 }}
            />
            {withData.length > 1 ? <Legend wrapperStyle={{ fontSize: 12 }} /> : null}
            {annotations
              .filter((a) => dates.has(a.date))
              .map((a) => (
                <ReferenceLine
                  key={`${a.date}-${a.label}`}
                  x={a.date}
                  stroke="var(--warning)"
                  strokeDasharray="4 4"
                  label={{ value: a.label, position: "insideTopRight", fontSize: 10, fill: "var(--muted-foreground)" }}
                />
              ))}
            {withData.map((s, index) => (
              <Line
                key={seriesKey(index)}
                type="monotone"
                dataKey={seriesKey(index)}
                name={seriesLabel(s)}
                stroke={COLORS[index % COLORS.length]}
                strokeWidth={2}
                dot={known(s) < 2 ? { r: 4, strokeWidth: 0, fill: COLORS[index % COLORS.length] } : false}
                connectNulls={false}
                isAnimationActive={false}
              />
            ))}
          </LineChart>
        </ResponsiveContainer>
      </div>
      <table className="sr-only">
        <caption>{title}</caption>
        <thead>
          <tr>
            <th scope="col">Date</th>
            {withData.map((s, index) => (
              <th key={seriesKey(index)} scope="col">
                {seriesLabel(s)}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {data.map((row) => (
            <tr key={String(row.date)}>
              <th scope="row">{formatCalendarDate(String(row.date))}</th>
              {withData.map((s, index) => {
                const value = row[seriesKey(index)];
                return <td key={seriesKey(index)}>{formatMetricValue(typeof value === "number" ? value : null, unit)}</td>;
              })}
            </tr>
          ))}
        </tbody>
      </table>
      {annotations.length > 0 ? (
        <ul className="text-xs text-muted-foreground">
          {annotations.map((a) => (
            <li key={`${a.date}-${a.label}-note`}>
              {formatCalendarDate(a.date)}: {a.label}
            </li>
          ))}
        </ul>
      ) : null}
    </figure>
  );
}
