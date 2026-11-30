"use client";

import { ArrowDown, ArrowUp, ArrowUpDown } from "lucide-react";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import type { Granularity, MetricDefinition, MetricSeries } from "@/lib/api-types";
import { EM_DASH, formatBucket, formatMetricValue } from "@/lib/format";
import { cn } from "@/lib/utils";
import { periodRows } from "../../report-export";

const PAGE_SIZE = 15;

/**
 * The period table: one row per day, week, month or quarter, sortable by any column and paged (the page's "Export
 * Excel" holds the same rows). Values are the stored values as the platform reported them; empty cells mean the platform reported none.
 */
export function MetricTable({
  columns,
  series,
  granularity,
  footnote,
  publishedThrough = null,
}: {
  columns: MetricDefinition[];
  series: Map<string, MetricSeries>;
  granularity: Granularity;
  footnote?: string;
  /** Newest day the platform has published: later rows are marked "not published yet" instead of plain dashes. */
  publishedThrough?: string | null;
}) {
  const [sort, setSort] = useState<{ key: string; dir: "asc" | "desc" }>({ key: "period", dir: "desc" });
  const [page, setPage] = useState(0);
  const rows = periodRows(columns, series);
  const sorted = [...rows].sort((a, b) => {
    if (sort.key === "period") return sort.dir === "asc" ? a.from.localeCompare(b.from) : b.from.localeCompare(a.from);
    const x = a.values[sort.key] ?? null;
    const y = b.values[sort.key] ?? null;
    if (x === null && y === null) return 0;
    if (x === null) return 1; // empty cells last in both directions
    if (y === null) return -1;
    return sort.dir === "asc" ? x - y : y - x;
  });
  const pages = Math.max(1, Math.ceil(sorted.length / PAGE_SIZE));
  const current = Math.min(page, pages - 1);
  const visible = sorted.slice(current * PAGE_SIZE, current * PAGE_SIZE + PAGE_SIZE);

  function toggle(key: string) {
    setPage(0);
    setSort((s) => (s.key === key ? { key, dir: s.dir === "asc" ? "desc" : "asc" } : { key, dir: key === "period" ? "desc" : "desc" }));
  }

  const sortIcon = (key: string) =>
    sort.key !== key ? (
      <ArrowUpDown className="size-3 opacity-40" aria-hidden="true" />
    ) : sort.dir === "asc" ? (
      <ArrowUp className="size-3" aria-hidden="true" />
    ) : (
      <ArrowDown className="size-3" aria-hidden="true" />
    );

  if (rows.length === 0) {
    return <p className="py-6 text-sm text-muted-foreground">No values for this period.</p>;
  }

  return (
    <div className="flex flex-col gap-2">
      <div className="overflow-x-auto rounded-md border border-border">
        <Table className="min-w-[720px]">
          <TableHeader>
            <TableRow>
              {[{ key: "period", label: "Period", align: "left" as const }, ...columns.map((c) => ({ key: c.code, label: c.displayName, align: "right" as const }))].map((h) => (
                <TableHead
                  key={h.key}
                  aria-sort={sort.key === h.key ? (sort.dir === "asc" ? "ascending" : "descending") : "none"}
                  className={h.align === "right" ? "text-right" : undefined}
                >
                  <button
                    type="button"
                    onClick={() => toggle(h.key)}
                    className={cn("inline-flex items-center gap-1 font-medium hover:text-foreground", h.align === "right" && "flex-row-reverse")}
                  >
                    {h.label}
                    {sortIcon(h.key)}
                  </button>
                </TableHead>
              ))}
            </TableRow>
          </TableHeader>
          <TableBody>
            {visible.map((row) => (
              <TableRow key={row.from}>
                <TableCell className="whitespace-nowrap">
                  {formatBucket(row.from, row.to, granularity)}
                  {publishedThrough && row.from > publishedThrough ? (
                    <span className="ml-2 text-xs text-warning">not released yet</span>
                  ) : row.provisional ? (
                    <span className="ml-2 text-xs text-muted-foreground">provisional</span>
                  ) : null}
                </TableCell>
                {columns.map((c) => (
                  <TableCell key={c.code} className="text-right tabular-nums">
                    {row.values[c.code] === null || row.values[c.code] === undefined ? (
                      <span className="text-subtle-foreground">{EM_DASH}</span>
                    ) : (
                      formatMetricValue(row.values[c.code]!, c.unit)
                    )}
                  </TableCell>
                ))}
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </div>
      <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-muted-foreground">
        <span>
          {sorted.length} {sorted.length === 1 ? "row" : "rows"}
          {footnote ? ` · ${footnote}` : ""}
        </span>
        <div className="flex items-center gap-2">
          {pages > 1 ? (
            <>
              <Button variant="ghost" size="xs" disabled={current === 0} onClick={() => setPage(current - 1)}>
                Previous
              </Button>
              <span>
                Page {current + 1} of {pages}
              </span>
              <Button variant="ghost" size="xs" disabled={current >= pages - 1} onClick={() => setPage(current + 1)}>
                Next
              </Button>
            </>
          ) : null}
        </div>
      </div>
    </div>
  );
}
