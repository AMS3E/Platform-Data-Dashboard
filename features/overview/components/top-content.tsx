"use client";

import Link from "next/link";
import { ArrowRight, ExternalLink, FileText, Search } from "lucide-react";
import { useState } from "react";
import { Sparkline } from "@/components/charts/sparkline";
import { PlatformLogo } from "@/components/platform/platform-logo";
import { Card } from "@/components/ui/card";
import { SectionHeader } from "@/components/ui/section-header";
import { SegmentedControl } from "@/components/ui/segmented-control";
import { EmptyState, ErrorState, NotAvailable } from "@/components/ui/states";
import { Skeleton } from "@/components/ui/skeleton";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { useGetContentQuery } from "@/features/analytics/api/analytics-api";
import type { Account, ContentItem, ContentSort, PlatformCode } from "@/lib/api-types";
import type { DateRange } from "@/lib/date-range";
import { formatCalendarDate, formatCompact, formatMetricValue } from "@/lib/format";
import { platformByCode } from "@/lib/platforms";
import { awaiting } from "@/lib/query-state";

/** Per-item engagement shown in the list: likes (reactions on Facebook). GA4 pages have none. */
const ENGAGEMENT_METRIC: Partial<Record<PlatformCode, { code: string; label: string }>> = {
  YOUTUBE: { code: "youtube.video.likes", label: "likes" },
  FACEBOOK: { code: "facebook.post.reactions", label: "reactions" },
  TIKTOK: { code: "tiktok.video.likes", label: "likes" },
};

export function ContentThumb({ item }: { item: ContentItem }) {
  // Platform image links expire (TikTok covers within a day; the next video refresh renews them): an expired one shows
  // the platform mark instead of a broken image.
  const [failed, setFailed] = useState<string | null>(null);
  if (item.thumbnailUrl && failed !== item.thumbnailUrl) {
    return (
      // eslint-disable-next-line @next/next/no-img-element
      <img
        src={item.thumbnailUrl}
        alt=""
        width={64}
        height={36}
        loading="lazy"
        referrerPolicy="no-referrer"
        onError={() => setFailed(item.thumbnailUrl)}
        className="h-9 w-16 shrink-0 rounded bg-muted object-cover ring-1 ring-border"
      />
    );
  }
  return (
    <span className="inline-flex h-9 w-16 shrink-0 items-center justify-center rounded bg-muted ring-1 ring-border">
      {item.contentType === "WEB_PAGE" ? <FileText className="h-4 w-4 text-subtle-foreground" aria-hidden="true" /> : <PlatformLogo platform={item.platform} decorative className="h-4 w-4" />}
    </span>
  );
}

export function TopContent({ accounts, range, snapshotThrough }: { accounts: Account[]; range: DateRange; snapshotThrough?: string }) {
  const platforms = [...new Set(accounts.map((a) => a.platform))];
  const [platform, setPlatform] = useState<"ALL" | PlatformCode>("ALL");
  const [sort, setSort] = useState<ContentSort>("VIEWS");
  const [query, setQuery] = useState("");
  const [submitted, setSubmitted] = useState("");
  const content = useGetContentQuery(
    { from: range.from, to: range.to, platform: platform === "ALL" ? undefined : platform, q: submitted || undefined, sort, size: 8, snapshotThrough },
    { skip: accounts.length === 0 },
  );
  const names = new Map(accounts.map((a) => [a.id, a.displayName]));
  const items = content.currentData?.items ?? [];

  return (
    <Card className="flex flex-col gap-4 p-4">
      <SectionHeader
        title="Top content"
        description="Latest recorded values for each item, as reported by the platform."
        actions={
          <Link href="/content" className="inline-flex items-center gap-1 text-xs font-medium text-primary hover:underline">
            All content <ArrowRight className="h-3 w-3" aria-hidden="true" />
          </Link>
        }
      />
      <div className="flex flex-wrap items-center gap-2">
        <SegmentedControl
          label="Platform"
          size="xs"
          value={platform}
          onChange={setPlatform}
          options={[{ value: "ALL" as const, label: "All" }, ...platforms.map((p) => ({ value: p, label: platformByCode(p).name }))]}
        />
        <SegmentedControl
          label="Sort"
          size="xs"
          value={sort}
          onChange={setSort}
          options={[
            { value: "VIEWS", label: "Most viewed" },
            { value: "NEWEST", label: "Newest" },
          ]}
        />
        <form
          role="search"
          className="relative ml-auto w-full sm:w-56"
          onSubmit={(e) => {
            e.preventDefault();
            setSubmitted(query.trim());
          }}
        >
          <Search className="pointer-events-none absolute left-2 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-subtle-foreground" aria-hidden="true" />
          <input
            type="search"
            aria-label="Search content titles"
            placeholder="Search titles…"
            value={query}
            onChange={(e) => {
              setQuery(e.target.value);
              if (e.target.value === "") setSubmitted("");
            }}
            className="h-7 w-full rounded-md border border-border bg-surface pl-7 pr-2 text-xs placeholder:text-subtle-foreground focus-visible:border-ring focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/25"
          />
        </form>
      </div>

      {accounts.length === 0 ? (
        <EmptyState compact title="No content yet" description="Videos, posts and pages appear after your first sync." />
      ) : content.isError ? (
        <ErrorState error={content.error} onRetry={content.refetch} />
      ) : awaiting(content) ? (
        <div className="flex flex-col gap-2" role="status" aria-label="Loading content">
          {Array.from({ length: 5 }, (_, i) => (
            <Skeleton key={i} className="h-11" />
          ))}
        </div>
      ) : items.length === 0 ? (
        <EmptyState
          compact
          title={submitted ? `No titles match “${submitted}”` : "No content for this filter"}
          description={submitted ? "Try another word or clear the search." : "Content appears after the next content sync."}
        />
      ) : (
        <div className="relative -mx-4 overflow-x-auto">
          <Table className="min-w-[720px]">
            <TableHeader>
              <TableRow>
                <TableHead className="pl-4">Content</TableHead>
                <TableHead>Published</TableHead>
                <TableHead className="text-right">Views</TableHead>
                <TableHead className="text-right">Engagement</TableHead>
                <TableHead className="w-28 pr-4">Trend</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody className={content.isFetching ? "opacity-60" : undefined}>
              {items.map((item) => {
                const views = item.primaryMetricCode ? item.metrics[item.primaryMetricCode] : undefined;
                const engagement = ENGAGEMENT_METRIC[item.platform];
                const engagementValue = engagement ? item.metrics[engagement.code] : undefined;
                return (
                  <TableRow key={item.id}>
                    <TableCell className="pl-4">
                      <div className="flex min-w-0 items-center gap-3">
                        <ContentThumb item={item} />
                        <div className="min-w-0">
                          {item.permalink ? (
                            <a
                              href={item.permalink}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="group inline-flex max-w-[22rem] items-center gap-1 font-medium text-foreground hover:underline"
                            >
                              <span className="truncate">{item.title || item.externalContentId}</span>
                              <ExternalLink className="h-3 w-3 shrink-0 text-subtle-foreground opacity-0 group-hover:opacity-100" aria-hidden="true" />
                              <span className="sr-only"> (opens {platformByCode(item.platform).name})</span>
                            </a>
                          ) : (
                            <span className="block max-w-[22rem] truncate font-medium">{item.title || item.externalContentId}</span>
                          )}
                          <p className="flex items-center gap-1.5 text-xs text-muted-foreground">
                            <PlatformLogo platform={item.platform} decorative className="h-3 w-3" />
                            <span className="truncate">{names.get(item.accountId) ?? platformByCode(item.platform).name}</span>
                          </p>
                        </div>
                      </div>
                    </TableCell>
                    <TableCell className="whitespace-nowrap text-muted-foreground">{formatCalendarDate(item.publishedAt?.slice(0, 10))}</TableCell>
                    <TableCell className="text-right tabular-nums">
                      {views?.value !== undefined && views.value !== null ? (
                        <span title={formatMetricValue(views.value, "COUNT")}>{formatCompact(views.value)}</span>
                      ) : (
                        <NotAvailable reason="No view count recorded for this item yet." />
                      )}
                    </TableCell>
                    <TableCell className="text-right tabular-nums">
                      {engagement && engagementValue?.value !== undefined && engagementValue.value !== null ? (
                        <span title={`${formatMetricValue(engagementValue.value, "COUNT")} ${engagement.label}`}>
                          {formatCompact(engagementValue.value)} <span className="text-xs text-subtle-foreground">{engagement.label}</span>
                        </span>
                      ) : (
                        <NotAvailable reason={engagement ? "Not recorded for this item yet." : "Web pages have no likes or reactions."} />
                      )}
                    </TableCell>
                    <TableCell className="pr-4">
                      {item.trend.filter((p) => p.value !== null).length >= 2 ? (
                        <Sparkline points={item.trend} height={24} fill={false} className="w-24" />
                      ) : (
                        <span tabIndex={0} className="cursor-help whitespace-nowrap text-xs text-subtle-foreground" title="A trend needs at least two recorded values.">
                          Collecting<span className="sr-only">: a trend needs at least two recorded values</span>
                        </span>
                      )}
                    </TableCell>
                  </TableRow>
                );
              })}
            </TableBody>
          </Table>
        </div>
      )}
    </Card>
  );
}
