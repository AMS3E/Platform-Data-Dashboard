"use client";

import { useId, useState, type ReactNode } from "react";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { Card } from "@/components/ui/card";
import { BlockSkeleton } from "@/components/ui/states";
import { formatCompact, formatInteger } from "@/lib/format";
import { cn } from "@/lib/utils";

export interface RealtimeRow {
  key: string;
  label: string;
  value: number;
}

const PAGE_ROWS = 6;
const share = new Intl.NumberFormat("en-US", { style: "percent", maximumFractionDigits: 2 });

/** The first item's values in each of the last 30 minutes, oldest first (Google Analytics' small chart in a card). */
function MinuteBars({ perMinute, label }: { perMinute: { minutesAgo: number; value: number }[]; label: string }) {
  const byMinute = new Map(perMinute.map((m) => [m.minutesAgo, m.value]));
  const values = Array.from({ length: 30 }, (_, i) => byMinute.get(29 - i) ?? 0);
  const max = Math.max(...values, 0);
  return (
    <svg viewBox="0 0 120 48" preserveAspectRatio="none" className="h-12 w-full max-w-44" role="img" aria-label={`${label}, per minute over the last 30 minutes`}>
      {values.map((v, i) => {
        const h = max > 0 ? Math.max((v / max) * 46, v > 0 ? 2 : 0) : 0;
        return <rect key={i} x={i * 4} y={48 - h} width={3} height={h} rx={0.5} fill="var(--chart-accent)" />;
      })}
      <line x1={0} x2={120} y1={47.5} y2={47.5} stroke="var(--chart-grid)" strokeWidth={1} />
    </svg>
  );
}

/**
 * A ranked card as Google Analytics shows it (realtime and Reports snapshot): the metric by one dimension (the title can hold a dimension picker);
 * the first item ("#1"), its value, its share of the card's total and its values per minute; then the dimension and
 * metric as column headings, six rows at a time with a thin bar for each row's share of the largest, and
 * "1 – 6 of N" with previous and next.
 */
export function RealtimeCard({
  title,
  heading,
  dimensionLabel,
  metricLabel,
  rows,
  perMinute = [],
  emptyText,
  note,
  loading = false,
  className,
  total: givenTotal,
  headlineExtra,
  periodLabel = "last 30 minutes",
  variant = "ranked",
}: {
  /** Accessible name of the card ("Active users by Country"). */
  title: string;
  /** What the card shows as its title; defaults to the title (a picker can replace part of it). */
  heading?: ReactNode;
  dimensionLabel: string;
  metricLabel: string;
  rows: RealtimeRow[];
  /** The first item's values per minute (0 = this minute). */
  perMinute?: { minutesAgo: number; value: number }[];
  emptyText: string;
  note?: ReactNode;
  loading?: boolean;
  className?: string;
  /** The card's total for the first item's share (default: the sum of the rows). */
  total?: number | null;
  /** Shown under the first item's share (its change against the comparison period). */
  headlineExtra?: ReactNode;
  /** For the table's caption: "last 30 minutes", "Nov 2 – Dec 1, 2026". */
  periodLabel?: string;
  /**
   * ranked: the first item, its value and share, then six rows a page; table: Google Analytics' snapshot table card,
   * the top seven rows only with compact values (48K), no headline and no pages.
   */
  variant?: "ranked" | "table";
}) {
  const headingId = useId();
  const [page, setPage] = useState(0);
  const table = variant === "table";
  const pageRows = table ? 7 : PAGE_ROWS;
  const sorted = [...rows].filter((r) => r.value > 0).sort((a, b) => b.value - a.value);
  const total = givenTotal ?? sorted.reduce((sum, r) => sum + r.value, 0);
  const pages = table ? 1 : Math.max(1, Math.ceil(sorted.length / pageRows));
  const current = Math.min(page, pages - 1);
  const shown = sorted.slice(current * pageRows, (current + 1) * pageRows);
  const formatValue = (v: number) => (table ? formatCompact(v) : formatInteger(v));
  const top = sorted[0];
  const max = top?.value ?? 0;
  return (
    <Card role="region" aria-labelledby={headingId} className={cn("flex min-w-0 flex-col gap-4 p-5", className)}>
      {/* The region's name is the plain title; the visible heading may hold a dimension picker. */}
      <span id={headingId} className="sr-only">
        {title}
      </span>
      <h3 className="text-[15px] font-medium text-foreground">{heading ?? title}</h3>
      {loading ? (
        <BlockSkeleton className="h-64" label={`Loading ${title}`} />
      ) : !top ? (
        <>
          {table ? null : (
            <p className="text-lg text-foreground">
              <span className="text-muted-foreground">#1</span> —
            </p>
          )}
          <p className="flex flex-1 items-center justify-center py-6 text-center text-[13px] text-muted-foreground">{emptyText}</p>
        </>
      ) : (
        <>
          {table ? null : (
          <div className="flex flex-col gap-1">
            <p className="truncate text-lg text-foreground" title={top.label}>
              <span className="text-muted-foreground">#1</span> {top.label}
            </p>
            <div className="flex items-end justify-between gap-4">
            <div className="shrink-0">
              <p className="text-3xl font-semibold tabular-nums text-foreground">{formatInteger(top.value)}</p>
              <p className="text-xs tabular-nums text-muted-foreground">
                {share.format(total > 0 ? top.value / total : 0)}
                <span className="sr-only"> of the card&apos;s total</span>
              </p>
              {headlineExtra}
            </div>
            {perMinute.length ? <MinuteBars perMinute={perMinute} label={top.label} /> : null}
            </div>
          </div>
          )}
          <table className="w-full table-fixed text-[13px]">
            <caption className="sr-only">
              {title}, {periodLabel}
            </caption>
            <colgroup>
              <col />
              <col className="w-24" />
            </colgroup>
            <thead>
              <tr className="border-b border-border text-[11px] uppercase tracking-wide text-subtle-foreground">
                <th scope="col" className="truncate pb-1.5 text-left font-medium" title={dimensionLabel}>
                  {dimensionLabel}
                </th>
                <th scope="col" className="pb-1.5 text-right font-medium">
                  {metricLabel}
                </th>
              </tr>
            </thead>
            <tbody>
              {shown.map((row) => (
                <tr key={row.key} className="border-b border-border/60 last:border-0">
                  <th scope="row" className="py-2 pr-3 text-left font-normal">
                    <span className="block truncate text-foreground" title={row.label}>
                      {row.label}
                    </span>
                    <span className="mt-1 block h-[3px] rounded-full" aria-hidden="true">
                      <span className="block h-[3px] rounded-full bg-[var(--chart-accent)]" style={{ width: `${max > 0 ? Math.max((row.value / max) * 100, 2) : 0}%` }} />
                    </span>
                  </th>
                  <td className="py-2 text-right align-top tabular-nums text-foreground" title={formatInteger(row.value)}>
                    {formatValue(row.value)}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </>
      )}
      <div className="mt-auto flex flex-wrap items-center justify-between gap-2">
        <div className="min-w-0 text-[11px] leading-relaxed text-subtle-foreground">{note}</div>
        {sorted.length && !table ? (
          <nav aria-label={`${title} pages`} className="ml-auto flex items-center gap-1 text-xs text-muted-foreground">
            <span className="tabular-nums">
              {current * pageRows + 1} – {Math.min((current + 1) * pageRows, sorted.length)} of {sorted.length}
            </span>
            <button
              type="button"
              onClick={() => setPage(current - 1)}
              disabled={current === 0}
              aria-label="Previous rows"
              className="rounded p-1 hover:bg-muted hover:text-foreground disabled:opacity-30"
            >
              <ChevronLeft className="h-4 w-4" aria-hidden="true" />
            </button>
            <button
              type="button"
              onClick={() => setPage(current + 1)}
              disabled={current >= pages - 1}
              aria-label="Next rows"
              className="rounded p-1 hover:bg-muted hover:text-foreground disabled:opacity-30"
            >
              <ChevronRight className="h-4 w-4" aria-hidden="true" />
            </button>
          </nav>
        ) : null}
      </div>
    </Card>
  );
}

/** "Active users by" + a native picker of dimensions, as Google Analytics' realtime cards offer. */
export function DimensionPicker({
  prefix,
  value,
  options,
  onChange,
  label,
}: {
  prefix: string;
  value: string;
  options: { value: string; label: string }[];
  onChange: (value: string) => void;
  label: string;
}) {
  const id = useId();
  return (
    <span className="inline-flex flex-wrap items-center gap-1.5">
      <span>{prefix}</span>
      <label htmlFor={id} className="sr-only">
        {label}
      </label>
      <select
        id={id}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        // field-sizing: as wide as the chosen option, so "Active users by Country" stays on one line.
        className="field-sizing-content max-w-full rounded-md border border-transparent bg-transparent py-0.5 pr-1 text-[15px] font-medium text-foreground hover:border-border focus-visible:border-border focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/25"
      >
        {options.map((o) => (
          <option key={o.value} value={o.value}>
            {o.label}
          </option>
        ))}
      </select>
    </span>
  );
}
