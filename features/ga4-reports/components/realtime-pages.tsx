"use client";

import { useId, useState } from "react";
import { ArrowDown, ArrowUp, ArrowUpDown, RefreshCw, Search } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Pagination } from "@/components/ui/pagination";
import { BlockSkeleton, CardGridSkeleton, EmptyState, ErrorState } from "@/components/ui/states";
import type { Account } from "@/lib/api-types";
import { formatCompact, formatInteger } from "@/lib/format";
import { cn } from "@/lib/utils";
import { fetchedTime, useRealtime } from "./realtime";

/** Columns of the realtime pages breakdown, in the order the backend asks for them. */
const PAGE_ROWS = 25;

const COLUMNS = [
  { index: 1, label: "Views" },
  { index: 0, label: "Active users" },
  { index: 2, label: "Event count" },
  { index: 3, label: "Key events" },
] as const;

/**
 * Realtime pages: every page and screen viewed in the last 30 minutes (up to 250, by page title and screen name), with
 * views, active users, events and key events. Read again every minute while shown; search and sort happen here, on
 * the rows Google returned.
 */
export function Ga4RealtimePages({ account }: { account: Account }) {
  const query = useRealtime(account.id);
  const searchId = useId();
  const headingId = useId();
  const [filter, setFilter] = useState("");
  const [sort, setSort] = useState<{ index: number; desc: boolean }>({ index: 1, desc: true });
  const [page, setPage] = useState(0);
  const data = query.data;

  if (query.isError && !data) return <ErrorState error={query.error} onRetry={query.refetch} title="Realtime could not be loaded" />;
  if (!data) {
    return (
      <div className="flex flex-col gap-4">
        <CardGridSkeleton count={2} className="xl:grid-cols-2" />
        <BlockSkeleton className="h-64" label="Loading realtime pages" />
      </div>
    );
  }

  const pages = data.breakdowns.find((b) => b.key === "pages")?.rows ?? [];
  const needle = filter.trim().toLowerCase();
  const rows = pages
    .filter((r) => !needle || r.value.toLowerCase().includes(needle))
    .sort((a, b) => {
      const x = a.values[sort.index] ?? 0;
      const y = b.values[sort.index] ?? 0;
      return sort.desc ? y - x : x - y;
    });
  const onSort = (index: number) => {
    setSort((s) => (s.index === index ? { index, desc: !s.desc } : { index, desc: true }));
    setPage(0);
  };
  // Pages of 25 rows; a refresh that shortens the list keeps the page within it.
  const totalPages = Math.max(1, Math.ceil(rows.length / PAGE_ROWS));
  const shownPage = Math.min(page, totalPages - 1);
  const shown = rows.slice(shownPage * PAGE_ROWS, (shownPage + 1) * PAGE_ROWS);

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="text-[13px] text-muted-foreground" aria-live="polite">
          Updated {fetchedTime(data.fetchedAt)} · refreshes every minute while this page is open
        </p>
        <Button variant="secondary" size="sm" onClick={() => query.refetch()} disabled={query.isFetching}>
          <RefreshCw className={query.isFetching ? "h-3.5 w-3.5 animate-spin" : "h-3.5 w-3.5"} aria-hidden="true" /> Refresh
        </Button>
      </div>

      <dl className="grid gap-3 sm:grid-cols-2">
        {[
          { label: "Active users", value: data.totals.activeUsers ?? 0 },
          { label: "Views", value: data.totals.screenPageViews ?? 0 },
        ].map((tile) => (
          <Card key={tile.label} className="flex flex-col gap-1 p-4">
            <dt className="text-[13px] text-muted-foreground">{tile.label}</dt>
            <dd className="text-2xl font-semibold tabular-nums text-foreground" title={formatInteger(tile.value)}>
              {formatCompact(tile.value)}
            </dd>
            <dd className="text-xs text-subtle-foreground">Last 30 minutes</dd>
          </Card>
        ))}
      </dl>

      <Card role="region" aria-labelledby={headingId} className="flex min-w-0 flex-col gap-3 p-4">
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div className="min-w-0 space-y-0.5">
            <h3 id={headingId} className="text-sm font-semibold text-foreground">
              Views by page title and screen name
            </h3>
            <p className="text-[13px] text-muted-foreground">Pages and screens viewed in the last 30 minutes.</p>
          </div>
          <div className="relative w-full sm:w-72">
            <label htmlFor={searchId} className="sr-only">
              Search pages and screens
            </label>
            <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-subtle-foreground" aria-hidden="true" />
            <Input id={searchId} type="search" value={filter} onChange={(e) => {
                setFilter(e.target.value);
                setPage(0);
              }}
              placeholder="Search pages and screens" className="h-8 pl-8" />
          </div>
        </div>
        {pages.length === 0 ? (
          <EmptyState compact title="No pages viewed" description="Nobody viewed a page or screen in the last 30 minutes." />
        ) : rows.length === 0 ? (
          <EmptyState compact title={`No page contains "${filter.trim()}"`} description="Search looks for the text anywhere in the title, ignoring case." />
        ) : (
          <div className="relative -mx-4 overflow-x-auto px-4">
            <table className="w-full min-w-[36rem] text-[13px]">
              <caption className="sr-only">Pages and screens viewed in the last 30 minutes</caption>
              <thead>
                <tr className="border-b border-border text-[11px] uppercase tracking-wide text-subtle-foreground">
                  <th scope="col" className="sticky left-0 z-10 bg-card py-2 pr-3 text-left font-medium">
                    Page title and screen name
                  </th>
                  {COLUMNS.map((c) => {
                    const active = sort.index === c.index;
                    const Icon = !active ? ArrowUpDown : sort.desc ? ArrowDown : ArrowUp;
                    return (
                      <th
                        key={c.label}
                        scope="col"
                        aria-sort={active ? (sort.desc ? "descending" : "ascending") : "none"}
                        className="px-3 py-2 text-right font-medium normal-case tracking-normal"
                      >
                        <button
                          type="button"
                          onClick={() => onSort(c.index)}
                          className={cn("inline-flex flex-row-reverse items-center gap-1 rounded hover:text-foreground", active && "text-foreground")}
                        >
                          {c.label}
                          <Icon className={cn("h-3 w-3", !active && "opacity-40")} aria-hidden="true" />
                        </button>
                      </th>
                    );
                  })}
                </tr>
              </thead>
              <tbody>
                {shown.map((row, i) => (
                  <tr key={row.value} className="border-b border-border last:border-0">
                    <th scope="row" className="sticky left-0 max-w-[24rem] bg-card py-2 pr-3 text-left align-top font-normal">
                      <span className="flex gap-2">
                        <span className="w-6 shrink-0 text-right text-xs tabular-nums text-subtle-foreground" aria-hidden="true">
                          {shownPage * PAGE_ROWS + i + 1}
                        </span>
                        <span className="line-clamp-2 min-w-0 break-words text-foreground" title={row.value}>
                          {row.value || "(not set)"}
                        </span>
                      </span>
                    </th>
                    {COLUMNS.map((c) => (
                      <td key={c.label} className="px-3 py-2 text-right align-top tabular-nums text-foreground">
                        {formatInteger(row.values[c.index] ?? 0)}
                      </td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
        {rows.length > PAGE_ROWS ? (
          <Pagination
            page={{ number: shownPage, size: PAGE_ROWS, totalElements: rows.length, totalPages }}
            onPageChange={setPage}
          />
        ) : null}
        <p className="text-xs text-subtle-foreground">
          {formatInteger(pages.length)} {pages.length === 1 ? "page or screen" : "pages and screens"} in the last 30 minutes
          {pages.length >= 250 ? " (the 250 with the most active users)" : ""}. Realtime has no traffic sources.
        </p>
      </Card>
    </div>
  );
}
