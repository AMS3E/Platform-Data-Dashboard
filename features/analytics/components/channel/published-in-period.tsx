"use client";

import Link from "next/link";
import { useId, type ReactNode } from "react";
import { Sparkline } from "@/components/charts/sparkline";
import { Skeleton } from "@/components/ui/skeleton";
import { Table, TableBody, TableCell, TableContainer, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { platformByCode } from "@/lib/platforms";
import { useGetAccountContentSummaryQuery } from "@/features/accounts/api/accounts-api";
import type { Account, PlatformCode } from "@/lib/api-types";
import type { DateRange } from "@/lib/date-range";
import { EM_DASH, formatCalendarDate, formatCompact, formatMetricValue, formatRange } from "@/lib/format";
import { platformDayWindow } from "@/lib/time-zone";
import { cn } from "@/lib/utils";
import { CONTENT_COLUMNS, type ContentColumn } from "../../content-columns";
import { ComparisonLine } from "./kpi-grid";
import { awaiting } from "@/lib/query-state";

/** The publication window of a range: its first and last day in the platform's time zone, as instants. */
export function publishedWindow(range: DateRange, timeZone: string): { publishedFrom: string; publishedBefore: string } {
  return {
    publishedFrom: new Date(platformDayWindow(range.from, timeZone).start).toISOString(),
    publishedBefore: new Date(platformDayWindow(range.to, timeZone).end).toISOString(),
  };
}

/** Chart selections of the published content: the number of items, one lifetime count, or the engagement sum. */
export const PUBLISHED_COUNT = "published:count";
export const PUBLISHED_ENGAGEMENT = "published:engagement";
export const publishedKey = (code: string) => `published:${code}`;
export const isPublishedKey = (key: string | null): key is string => !!key?.startsWith("published:");

/** The lifetime counts of a platform's content that can be summed (not the dashboard's own sums of them). */
export function publishedColumns(platform: PlatformCode): ContentColumn[] {
  return (CONTENT_COLUMNS[platform] ?? []).filter((c) => !c.sumOf);
}

/** The platform's engagement column (likes + comments + shares, added up by the dashboard), if it has one. */
function engagementColumn(platform: PlatformCode): ContentColumn | undefined {
  return (CONTENT_COLUMNS[platform] ?? []).find((c) => c.sumOf);
}

/** The cards of the period row: items published, views, likes and engagement of those items. */
export function publishedCardKeys(platform: PlatformCode): string[] {
  const [views, likes] = publishedColumns(platform);
  return [
    PUBLISHED_COUNT,
    ...[views, likes].filter((c): c is ContentColumn => !!c).map((c) => publishedKey(c.code)),
    ...(engagementColumn(platform) ? [PUBLISHED_ENGAGEMENT] : []),
  ];
}

/** Every published series (the period table's columns). */
export function publishedTableKeys(platform: PlatformCode): string[] {
  return [PUBLISHED_COUNT, ...publishedColumns(platform).map((c) => publishedKey(c.code))]
    .concat(engagementColumn(platform) ? [PUBLISHED_ENGAGEMENT] : []);
}

/**
 * A published series' value from a count of items and its per-metric sums; engagement only when every part of it
 * has a value. Undefined when there is none.
 */
export function publishedValue(
  platform: PlatformCode,
  key: string,
  items: number,
  metrics: Record<string, { total: number }>,
): number | undefined {
  if (key === PUBLISHED_COUNT) return items;
  if (key === PUBLISHED_ENGAGEMENT) {
    const parts = (engagementColumn(platform)?.sumOf ?? []).map((code) => metrics[code]?.total);
    return parts.length === 0 || parts.some((v) => v === undefined) ? undefined : parts.reduce((a, b) => a! + b!, 0);
  }
  return metrics[key.slice("published:".length)]?.total;
}

/** Card and chart titles of a published selection ("Videos published", "Views of published videos"). */
export function publishedLabel(platform: PlatformCode, key: string): { card: string; title: string } {
  const noun = platform === "TIKTOK" ? "videos" : "items";
  const Noun = `${noun[0]!.toUpperCase()}${noun.slice(1)}`;
  if (key === PUBLISHED_COUNT) return { card: `${Noun} published`, title: `${Noun} published` };
  const label = key === PUBLISHED_ENGAGEMENT
    ? "Engagement"
    : publishedColumns(platform).find((c) => publishedKey(c.code) === key)?.label ?? key;
  return { card: label, title: `${label} of published ${noun}` };
}

/**
 * The main row of a current-totals account (TikTok): what the selected period has on its own, from the videos
 * published in it. How many, and the sums of their lifetime views, likes and engagement as of the newest saved day.
 * The number of videos is compared with the previous period; the lifetime counts are not (older videos had longer
 * to collect views). A card picks the chart (per publication day) like the other cards.
 */
export function PublishedInPeriod({
  account,
  platformName,
  range,
  previous,
  selectedKey,
  panelId,
  onSelect,
  trends,
  snapshotThrough,
}: {
  account: Account;
  platformName: string;
  range: DateRange;
  /** The newest saved day: lifetime counts are read up to it, also for a period that ended before it. */
  snapshotThrough?: string;
  /** The comparison period, when comparing. */
  previous: DateRange | null;
  selectedKey: string | null;
  panelId: string;
  onSelect: (key: string) => void;
  /** Each card's values per day of the period, for its trend line. */
  trends: Map<string, { value: number | null }[]>;
}) {
  const headingId = useId();
  const zone = account.reportingTimezone;
  const current = useGetAccountContentSummaryQuery({ accountId: account.id, from: range.from, to: range.to, snapshotThrough, ...publishedWindow(range, zone) });
  const before = useGetAccountContentSummaryQuery(
    { accountId: account.id, from: range.from, to: range.to, snapshotThrough, ...publishedWindow(previous ?? range, zone) },
    { skip: !previous },
  );
  const keys = publishedCardKeys(account.platform);
  if (keys.length <= 1) return null;

  const period = formatRange(range.from, range.to);
  const summary = current.currentData;
  const count = summary?.items ?? null;
  const previousCount = previous ? (before.currentData?.items ?? null) : null;
  const noun = account.platform === "TIKTOK" ? "videos" : "items";
  const valueOf = (key: string) => (summary ? publishedValue(account.platform, key, summary.items, summary.metrics) : undefined);
  const views = valueOf(publishedCardKeys(account.platform)[1] ?? "");

  const card = (key: string, body: ReactNode) => {
    const trend = trends.get(key) ?? [];
    return (
      <div
        key={key}
        className={cn(
          "relative flex min-w-0 flex-col rounded-lg border bg-surface transition-colors",
          key === selectedKey ? "border-primary ring-1 ring-primary" : "border-border hover:border-border-strong",
        )}
      >
        <button
          type="button"
          role="tab"
          aria-selected={key === selectedKey}
          aria-controls={panelId}
          onClick={() => onSelect(key)}
          className="flex min-h-32 flex-col gap-1 rounded-lg p-3 text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/40"
        >
          <span className="truncate text-xs font-medium text-muted-foreground">{publishedLabel(account.platform, key).card}</span>
          {awaiting(current) ? <Skeleton className="mt-1 h-7 w-24" /> : body}
          {!awaiting(current) && trend.filter((p) => p.value !== null && p.value > 0).length >= 2 ? (
            <span className="mt-auto pt-1">
              <Sparkline points={trend} height={28} />
            </span>
          ) : null}
        </button>
      </div>
    );
  };

  const total = (key: string) => {
    const value = valueOf(key);
    if (value === undefined) {
      return (
        <>
          <span className="text-2xl font-semibold text-muted-foreground">{EM_DASH}</span>
          <span className="text-xs text-muted-foreground">{count === 0 ? `No ${noun} published in this period` : "Not recorded yet"}</span>
        </>
      );
    }
    const label = publishedLabel(account.platform, key).card.toLowerCase();
    return (
      <>
        <span
          className="text-2xl font-semibold tabular-nums"
          title={`${formatMetricValue(value, "COUNT")} ${label} of the ${formatMetricValue(count, "COUNT")} ${noun} published ${period}, as ${platformName} counted them on ${formatCalendarDate(summary!.asOf)}`}
        >
          {value >= 100_000 ? formatCompact(value) : formatMetricValue(value, "COUNT")}
        </span>
        <span className="text-xs text-muted-foreground">
          {key === PUBLISHED_ENGAGEMENT && views ? (
            <>
              <span className="font-medium text-foreground tabular-nums">{formatMetricValue(value / views, "RATIO")}</span> of their views ·
              lifetime
            </>
          ) : (
            `Lifetime, as of ${formatCalendarDate(summary!.asOf)}`
          )}
        </span>
      </>
    );
  };

  return (
    <div className="flex flex-col gap-2">
      <h3 id={headingId} className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
        Performance <span className="font-normal">· {period}</span>
      </h3>
      <div role="tablist" aria-labelledby={headingId} className="grid grid-cols-1 gap-3 min-[420px]:grid-cols-2 xl:grid-cols-4">
        {keys.map((key) =>
          key === PUBLISHED_COUNT
            ? card(
                key,
                count === null ? (
                  <span className="text-2xl font-semibold text-muted-foreground">{EM_DASH}</span>
                ) : (
                  <>
                    <span className="text-2xl font-semibold tabular-nums">{formatMetricValue(count, "COUNT")}</span>
                    {previous && previousCount !== null ? (
                      previousCount === 0 && count === 0 ? (
                        <span className="text-xs text-muted-foreground">None in either period</span>
                      ) : (
                        <ComparisonLine
                          info={{
                            kind: "change",
                            absolute: count - previousCount,
                            percent: previousCount > 0 ? ((count - previousCount) / previousCount) * 100 : null,
                            previous: previousCount,
                            range: previous,
                          }}
                          unit="COUNT"
                          code="published_videos"
                          platformName={platformName}
                        />
                      )
                    ) : (
                      <span className="text-xs text-muted-foreground">Public {noun} published {period}</span>
                    )}
                  </>
                ),
              )
            : card(key, total(key)),
        )}
      </div>
    </div>
  );
}

/**
 * The platform page of a current-totals platform (TikTok): per account, the videos published in the period and the
 * sums of their lifetime counts as of the account's newest save. Every period has these, also one that ended before
 * the first saved totals.
 */
export function PublishedByAccount({
  platform,
  platformName,
  accounts,
  names,
  range,
  latestDay,
}: {
  platform: PlatformCode;
  platformName: string;
  accounts: Account[];
  names: Map<string, string>;
  range: DateRange;
  /** Fallback for an account without a saved day yet. */
  latestDay: string;
}) {
  const headingId = useId();
  const keys = publishedCardKeys(platform);
  const noun = platform === "TIKTOK" ? "videos" : "items";
  if (keys.length <= 1 || accounts.length === 0) return null;
  return (
    <section aria-labelledby={headingId} className="mb-8">
      <h2 id={headingId} className="text-sm font-semibold">
        {noun[0]!.toUpperCase()}{noun.slice(1)} published · {formatRange(range.from, range.to)}
      </h2>
      <p className="mb-3 text-xs text-muted-foreground">
        Public {noun} published in the selected period, with their lifetime counts as of each account&apos;s newest save
        ({platformName} gives no daily values).
      </p>
      <TableContainer>
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>Account</TableHead>
              {keys.map((key) => (
                <TableHead key={key} className="text-right">
                  {publishedLabel(platform, key).card}
                </TableHead>
              ))}
              <TableHead className="text-right">As of</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {accounts.map((account) => (
              <PublishedAccountRow
                key={account.id}
                account={account}
                name={names.get(account.id) ?? account.displayName}
                keys={keys}
                range={range}
                through={account.dataAvailableThrough ?? latestDay}
              />
            ))}
          </TableBody>
        </Table>
      </TableContainer>
    </section>
  );
}

function PublishedAccountRow({
  account,
  name,
  keys,
  range,
  through,
}: {
  account: Account;
  name: string;
  keys: string[];
  range: DateRange;
  through: string;
}) {
  const summary = useGetAccountContentSummaryQuery({
    accountId: account.id,
    from: range.from,
    to: range.to,
    snapshotThrough: through,
    ...publishedWindow(range, account.reportingTimezone),
  });
  const data = summary.currentData;
  return (
    <TableRow>
      <TableCell>
        <Link href={`/analytics/${platformByCode(account.platform).slug}/${account.id}`} className="hover:underline">
          {name}
        </Link>
      </TableCell>
      {keys.map((key) => {
        const value = data ? publishedValue(account.platform, key, data.items, data.metrics) : undefined;
        return (
          <TableCell key={key} className="text-right tabular-nums">
            {awaiting(summary) ? (
              <Skeleton className="ml-auto h-4 w-12" />
            ) : summary.isError ? (
              <span className="text-muted-foreground" title="Could not be loaded">{EM_DASH}</span>
            ) : value === undefined ? (
              <span className="text-muted-foreground">{EM_DASH}</span>
            ) : (
              formatMetricValue(value, "COUNT")
            )}
          </TableCell>
        );
      })}
      <TableCell className="text-right text-muted-foreground">{data ? formatCalendarDate(data.asOf) : EM_DASH}</TableCell>
    </TableRow>
  );
}
