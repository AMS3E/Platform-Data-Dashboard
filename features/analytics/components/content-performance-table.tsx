"use client";

import { ExternalLink, Search } from "lucide-react";
import { useState } from "react";
import { Sparkline } from "@/components/charts/sparkline";
import { PlatformLogo } from "@/components/platform/platform-logo";
import { Select } from "@/components/ui/form-controls";
import { Pagination } from "@/components/ui/pagination";
import { SegmentedControl } from "@/components/ui/segmented-control";
import { EmptyState, ErrorState, NotAvailable } from "@/components/ui/states";
import { Skeleton } from "@/components/ui/skeleton";
import { Table, TableBody, TableCell, TableContainer, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { useGetAccountContentQuery } from "@/features/accounts/api/accounts-api";
import { ContentThumb } from "@/features/overview/components/top-content";
import { accountLabel } from "@/lib/account-label";
import type { Account, ContentItem, ContentSort, ContentType, PageResponse, PlatformCode } from "@/lib/api-types";
import { Button } from "@/components/ui/button";
import { formatCalendarDate, formatCompact, formatMetricValue, formatRange, humanize } from "@/lib/format";
import { platformByCode } from "@/lib/platforms";
import { useGetContentQuery } from "../api/analytics-api";
import { awaiting } from "@/lib/query-state";
import { publishedWindow } from "./channel/published-in-period";
import {
  CONTENT_COLUMNS,
  ENGAGEMENT_COLUMN,
  OWNER_ONLY_REASON,
  YOUTUBE_ANALYTICS_COLUMNS,
  type ContentColumn,
} from "../content-columns";

const CONTENT_TYPES: ContentType[] = ["VIDEO", "SHORT", "POST", "REEL", "LIVE", "WEB_PAGE"];

function Value({
  item,
  column,
  range,
  authorized,
}: {
  item: ContentItem;
  column: ContentColumn | undefined;
  range: { from: string; to: string };
  authorized: boolean;
}) {
  const metric = column ? (column.sumOf ? summed(item, column.sumOf) : item.metrics[column.code]) : undefined;
  if (!column) return <NotAvailable reason="Not provided for this kind of content." />;
  if (!metric || metric.value === null) {
    if (column.authorizedOnly && !authorized) return <NotAvailable reason={OWNER_ONLY_REASON} />;
    return <NotAvailable reason={column.missingReason ?? "Not recorded for this item yet."} />;
  }
  const unit = column.unit ?? "COUNT";
  const full = formatMetricValue(metric.value, unit);
  const title =
    column.kind === "period"
      ? `${full} in ${formatRange(range.from, range.to)}`
      : column.kind === "lifetime"
        ? `${full} since published · as of ${formatCalendarDate(metric.asOf)}`
        : column.kind === "day"
          ? `${full} on ${formatCalendarDate(metric.asOf)} (latest reported day)`
          : column.sumOf
            ? `${full} · ${column.label.toLowerCase()} added up by the dashboard · as of ${formatCalendarDate(metric.asOf)}`
            : `${full} · as of ${formatCalendarDate(metric.asOf)}`;
  return <span title={title}>{unit === "COUNT" ? formatCompact(metric.value) : full}</span>;
}

/** The sum of the item's recorded values of {@code codes}, as of the oldest of them; nothing when one is missing. */
function summed(item: ContentItem, codes: string[]): ContentItem["metrics"][string] | undefined {
  const values = codes.map((code) => item.metrics[code]);
  if (values.some((v) => !v || v.value === null)) return undefined;
  return {
    value: values.reduce((total, v) => total + (v!.value as number), 0),
    asOf: values.map((v) => v!.asOf).sort()[0],
    flags: [...new Set(values.flatMap((v) => v!.flags))],
  };
}

interface Scope {
  /** One account (its platform's columns), or every account of the user (optionally one platform). */
  accountId?: string;
  platform?: PlatformCode;
}

/**
 * Videos, posts and pages with their latest recorded metrics, a recorded-values trend, title search, sort,
 * type filter and paging. With one platform the table shows that platform's columns; across platforms it shows
 * views and likes/reactions.
 */
export function ContentPerformanceTable({
  scope,
  range,
  accounts,
  initialQuery = "",
  pageSize = 20,
  showTypeFilter = true,
  snapshotThrough,
  publishedIn,
}: {
  scope: Scope;
  range: { from: string; to: string };
  accounts: Account[];
  initialQuery?: string;
  pageSize?: number;
  showTypeFilter?: boolean;
  /**
   * TikTok shows its newest saved values up to this day: lists that mix platforms send filters.snapshotThrough, and a
   * TikTok account's page sends its newest saved day for every period (TikTok keeps no older counts).
   */
  snapshotThrough?: string;
  /**
   * Current-totals platforms (TikTok): list the items published in the period by default (the days in this time
   * zone), so each period shows its own videos; "All" lists every item.
   */
  publishedIn?: { timeZone: string };
}) {
  const [query, setQuery] = useState(initialQuery);
  const [submitted, setSubmitted] = useState(initialQuery);
  const [sort, setSort] = useState<ContentSort>("VIEWS");
  const [contentType, setContentType] = useState<ContentType | "">("");
  const [published, setPublished] = useState<"period" | "all">("period");
  const inPeriod = !!publishedIn && published === "period";
  const publishWindow = inPeriod ? publishedWindow(range, publishedIn.timeZone) : null;
  // A page of one period may not exist in another: the page starts again whenever the listed items change.
  const listKey = publishWindow ? `${publishWindow.publishedFrom}|${publishWindow.publishedBefore}` : "all";
  const [paging, setPaging] = useState({ key: listKey, page: 0 });
  const page = paging.key === listKey ? paging.page : 0;
  const setPage = (next: number) => setPaging({ key: listKey, page: next });

  const common = {
    from: range.from,
    to: range.to,
    q: submitted || undefined,
    sort,
    contentType: contentType || undefined,
    page,
    size: pageSize,
    snapshotThrough,
    ...(publishWindow ?? {}),
  };
  const accountContent = useGetAccountContentQuery({ accountId: scope.accountId ?? "", ...common }, { skip: !scope.accountId });
  const allContent = useGetContentQuery({ platform: scope.platform, ...common }, { skip: !!scope.accountId });
  const content: {
    data?: PageResponse<ContentItem>;
    currentData?: PageResponse<ContentItem>;
    isLoading: boolean;
    isFetching: boolean;
    isError: boolean;
    error?: unknown;
    refetch: () => void;
  } =
    scope.accountId ? accountContent : allContent;

  const platform = scope.accountId ? accounts.find((a) => a.id === scope.accountId)?.platform : scope.platform;
  const inScope = accounts.filter((a) => (scope.accountId ? a.id === scope.accountId : !platform || a.platform === platform));
  // Channels signed in by their owner have YouTube Analytics values per video.
  const youtubeAnalytics = platform === "YOUTUBE" && inScope.some((a) => a.accessMode === "AUTHORIZED");
  const columns = platform ? (youtubeAnalytics ? YOUTUBE_ANALYTICS_COLUMNS : CONTENT_COLUMNS[platform]) : null;
  const names = new Map(accounts.map((a) => [a.id, accountLabel(a, accounts)]));
  const authorizedIds = new Set(accounts.filter((a) => a.accessMode === "AUTHORIZED").map((a) => a.id));
  const items = content.currentData?.items ?? [];

  return (
    <div className="flex flex-col gap-3">
      <div className="flex flex-wrap items-center gap-2">
        <form
          role="search"
          className="relative w-full sm:w-64"
          onSubmit={(e) => {
            e.preventDefault();
            setSubmitted(query.trim());
            setPage(0);
          }}
        >
          <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-subtle-foreground" aria-hidden="true" />
          <input
            type="search"
            aria-label="Search titles"
            placeholder="Search titles, press Enter…"
            value={query}
            onChange={(e) => {
              setQuery(e.target.value);
              if (e.target.value === "") {
                setSubmitted("");
                setPage(0);
              }
            }}
            className="h-8 w-full rounded-md border border-border bg-surface pl-8 pr-2 text-[13px] placeholder:text-subtle-foreground hover:border-border-strong focus-visible:border-ring focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/25"
          />
        </form>
        <SegmentedControl
          label="Sort"
          value={sort}
          onChange={(v) => {
            setSort(v);
            setPage(0);
          }}
          options={[
            { value: "VIEWS", label: "Most viewed" },
            { value: "NEWEST", label: "Newest" },
          ]}
        />
        {showTypeFilter ? (
          <Select
            aria-label="Content type"
            value={contentType}
            onChange={(e) => {
              setContentType(e.target.value as ContentType | "");
              setPage(0);
            }}
            className="h-8 w-40 text-[13px]"
          >
            <option value="">All types</option>
            {CONTENT_TYPES.map((t) => (
              <option key={t} value={t}>
                {t === "WEB_PAGE" ? "Web pages" : `${humanize(t)}s`}
              </option>
            ))}
          </Select>
        ) : null}
        {publishedIn ? (
          <SegmentedControl
            label="Published"
            value={published}
            onChange={setPublished}
            options={[
              { value: "period", label: "In this period" },
              { value: "all", label: "All" },
            ]}
          />
        ) : null}
        {content.currentData ? (
          <p className="ml-auto text-xs text-subtle-foreground">
            {inPeriod
              ? `${content.currentData.page.totalElements.toLocaleString()} published ${formatRange(range.from, range.to)}`
              : `${content.currentData.page.totalElements.toLocaleString()} items`}
          </p>
        ) : null}
      </div>

      {content.isError ? (
        <ErrorState error={content.error as never} onRetry={content.refetch} />
      ) : awaiting(content) ? (
        <div className="flex flex-col gap-2" role="status" aria-label="Loading content">
          {Array.from({ length: 6 }, (_, i) => (
            <Skeleton key={i} className="h-12" />
          ))}
        </div>
      ) : items.length === 0 ? (
        <EmptyState
          compact
          title={
            submitted
              ? `No titles match “${submitted}”`
              : inPeriod
                ? `Nothing published ${formatRange(range.from, range.to)}`
                : "No content yet"
          }
          description={
            submitted
              ? "Try another word or clear the search."
              : inPeriod
                ? "Choose a longer period, or list every item."
                : "Videos, posts and pages appear after the next content sync."
          }
          action={
            inPeriod && !submitted ? (
              <Button variant="secondary" size="sm" onClick={() => setPublished("all")}>
                Show all
              </Button>
            ) : undefined
          }
        />
      ) : (
        <>
          <TableContainer>
            <Table className={columns && columns.length > 6 ? "min-w-[1240px]" : "min-w-[760px]"}>
              <TableHeader>
                <TableRow>
                  <TableHead>Content</TableHead>
                  <TableHead>Published</TableHead>
                  {columns ? (
                    columns.map((c) => (
                      <TableHead key={c.code} className="text-right" title={c.description}>
                        {c.label}
                      </TableHead>
                    ))
                  ) : (
                    <>
                      <TableHead className="text-right">Views</TableHead>
                      <TableHead className="text-right">Likes / reactions</TableHead>
                    </>
                  )}
                  <TableHead className="w-28">Views trend</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody className={content.isFetching ? "opacity-60 transition-opacity" : undefined}>
                {items.map((item) => (
                  <TableRow key={item.id}>
                    <TableCell>
                      <div className="flex min-w-0 items-center gap-3">
                        <ContentThumb item={item} />
                        <div className="min-w-0">
                          {item.permalink ? (
                            <a
                              href={item.permalink}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="group inline-flex max-w-[26rem] items-center gap-1 font-medium hover:underline"
                            >
                              <span className="truncate">{item.title || item.externalContentId}</span>
                              <ExternalLink className="h-3 w-3 shrink-0 text-subtle-foreground" aria-hidden="true" />
                              <span className="sr-only"> (opens {platformByCode(item.platform).name})</span>
                            </a>
                          ) : (
                            <span className="block max-w-[26rem] truncate font-medium">{item.title || item.externalContentId}</span>
                          )}
                          {item.description && item.description.trim() !== (item.title ?? "").trim() ? (
                            <p className="max-w-[26rem] truncate text-xs text-muted-foreground" title={item.description}>
                              {item.description}
                            </p>
                          ) : null}
                          <p className="flex items-center gap-1.5 text-xs text-muted-foreground">
                            <PlatformLogo platform={item.platform} decorative className="h-3 w-3" />
                            <span className="truncate">
                              {scope.accountId ? humanize(item.contentType) : names.get(item.accountId) ?? platformByCode(item.platform).name}
                            </span>
                          </p>
                        </div>
                      </div>
                    </TableCell>
                    <TableCell className="whitespace-nowrap text-muted-foreground">{formatCalendarDate(item.publishedAt?.slice(0, 10))}</TableCell>
                    {columns ? (
                      columns.map((c) => (
                        <TableCell key={c.code} className="text-right tabular-nums">
                          <Value item={item} column={c} range={range} authorized={authorizedIds.has(item.accountId)} />
                        </TableCell>
                      ))
                    ) : (
                      <>
                        <TableCell className="text-right tabular-nums">
                          <Value
                            item={item}
                            column={item.primaryMetricCode ? { code: item.primaryMetricCode, label: "Views" } : undefined}
                            range={range}
                            authorized={authorizedIds.has(item.accountId)}
                          />
                        </TableCell>
                        <TableCell className="text-right tabular-nums">
                          <Value item={item} column={ENGAGEMENT_COLUMN[item.platform]} range={range} authorized={authorizedIds.has(item.accountId)} />
                        </TableCell>
                      </>
                    )}
                    <TableCell>
                      {item.trend.filter((p) => p.value !== null).length >= 2 ? (
                        <Sparkline points={item.trend} height={24} fill={false} className="w-24" />
                      ) : (
                        <span tabIndex={0} className="cursor-help whitespace-nowrap text-xs text-subtle-foreground" title="A trend needs at least two recorded values.">
                          Collecting<span className="sr-only">: a trend needs at least two recorded values</span>
                        </span>
                      )}
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </TableContainer>
          <Pagination page={content.currentData?.page} onPageChange={setPage} />
        </>
      )}
    </div>
  );
}
