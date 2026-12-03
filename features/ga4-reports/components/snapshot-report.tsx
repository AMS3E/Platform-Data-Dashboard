"use client";

import Link from "next/link";
import { ErrorState } from "@/components/ui/states";
import type { Account } from "@/lib/api-types";
import type { DateRange } from "@/lib/date-range";
import { formatRange } from "@/lib/format";
import { awaiting } from "@/lib/query-state";
import { useGetGa4CatalogQuery, useGetGa4ReportsQuery } from "../api/ga4-reports-api";
import { ga4Label } from "../format";
import { ga4ReportHref } from "../report-registry";
import type { Ga4MetricSpec } from "../report-specs";
import type { Ga4Catalog } from "../types";
import { change } from "../values";
import { Ga4Change } from "./change";
import { Ga4Overview } from "./overview";
import { RealtimeTeaser } from "./realtime";
import { RealtimeCard } from "./realtime-card";

/** The metrics of the snapshot's main card (owner's choice, 2026-12-02). */
const SNAPSHOT_METRICS: Ga4MetricSpec[] = [
  { id: "totalUsers", apiName: "totalUsers", label: "Total users" },
  { id: "screenPageViewsPerSession", apiName: "screenPageViewsPerSession", label: "Views per session" },
  { id: "averageSessionDuration", apiName: "averageSessionDuration", label: "Average session duration" },
];

interface RankCardSpec {
  title: string;
  /** table: Google Analytics' snapshot table card (top seven, compact values, no headline). */
  variant?: "table";
  dimension: string;
  dimensionLabel: string;
  metric: string;
  metricLabel: string;
  /** The report the card's "View …" link opens. */
  link: { report: string; label: string };
  emptyText: (catalog: Ga4Catalog | undefined) => string;
}

const nothing = () => "Google Analytics recorded nothing for this period.";

/** The snapshot's ranked cards, top pages and screens first. */
const RANK_CARDS: RankCardSpec[] = [
  {
    title: "Top pages and screens",
    dimension: "unifiedScreenName",
    dimensionLabel: "Page title and screen name",
    metric: "screenPageViews",
    metricLabel: "Views",
    link: { report: "traffic-pages", label: "View pages and screens" },
    emptyText: nothing,
  },
  {
    title: "Active users by First user source / medium",
    variant: "table",
    dimension: "firstUserSourceMedium",
    dimensionLabel: "First user source / medium",
    metric: "activeUsers",
    metricLabel: "Active users",
    link: { report: "traffic-overview", label: "View traffic overview" },
    emptyText: nothing,
  },
  {
    title: "Sessions by Session source / medium",
    variant: "table",
    dimension: "sessionSourceMedium",
    dimensionLabel: "Session source / medium",
    metric: "sessions",
    metricLabel: "Sessions",
    link: { report: "traffic-overview", label: "View traffic overview" },
    emptyText: nothing,
  },
  {
    title: "Active users by Country",
    dimension: "country",
    dimensionLabel: "Country",
    metric: "activeUsers",
    metricLabel: "Active users",
    link: { report: "demographics", label: "View countries" },
    emptyText: nothing,
  },
];

/** Rows a ranked card reads (it pages through them six at a time); a table card shows its top seven. */
const CARD_ROWS = 50;
const TABLE_ROWS = 7;

function RankCardBatch({
  account,
  cards,
  range,
  previous,
  catalog,
}: {
  account: Account;
  cards: RankCardSpec[];
  range: DateRange;
  previous: DateRange | null;
  catalog: Ga4Catalog | undefined;
}) {
  const query = useGetGa4ReportsQuery({
    accountId: account.id,
    reports: cards.map((card) => ({
      dimensions: [card.dimension],
      metrics: [card.metric],
      from: range.from,
      to: range.to,
      ...(previous ? { compareFrom: previous.from, compareTo: previous.to } : {}),
      orderBy: card.metric,
      desc: true,
      limit: card.variant === "table" ? TABLE_ROWS : CARD_ROWS,
    })),
  });
  const loading = awaiting(query) || (!query.currentData && !query.isError);
  if (query.isError && !awaiting(query)) {
    return (
      <div className="md:col-span-2 xl:col-span-3">
        <ErrorState error={query.error} onRetry={query.refetch} title="Google Analytics reports could not be loaded" />
      </div>
    );
  }
  return (
    <>
      {cards.map((card, index) => {
        const report = query.currentData?.[index];
        const rows = (report?.current.rows ?? []).map((row) => ({
          key: row.dimensionValues[0] ?? "",
          label: ga4Label(card.dimension, row.dimensionValues[0] ?? "") || "(not set)",
          value: row.metricValues[0] ?? 0,
        }));
        const total = report?.current.totals[0] ?? null;
        const top = [...rows].sort((a, b) => b.value - a.value)[0];
        const previousRow = top ? report?.previous?.rows.find((r) => r.dimensionValues[0] === top.key) : undefined;
        return (
          <RealtimeCard
            key={card.title}
            variant={card.variant ?? "ranked"}
            title={card.title}
            dimensionLabel={card.dimensionLabel}
            metricLabel={card.metricLabel}
            rows={rows}
            total={total}
            loading={loading}
            periodLabel={formatRange(range.from, range.to)}
            emptyText={card.emptyText(catalog)}
            headlineExtra={
              previous && top && card.variant !== "table" ? (
                <Ga4Change value={change(top.value, previousRow ? (previousRow.metricValues[0] ?? null) : null)} />
              ) : null
            }
            note={
              <span className="flex flex-col gap-0.5">
                <Link href={ga4ReportHref(account.id, card.link.report)} className="text-primary hover:underline">
                  {card.link.label}
                </Link>
                {report?.quality.thresholded ? <span>Some rows withheld by Google for privacy.</span> : null}
                {report?.quality.sampled ? <span>Based on a sample of the data.</span> : null}
              </span>
            }
          />
        );
      })}
    </>
  );
}

/**
 * Reports snapshot as Google Analytics lays it out: a card with total users, views per session and average session
 * duration as tabs over the period's chart, the realtime card beside it, then ranked cards (top pages and screens,
 * active users by first user source / medium and sessions by session source / medium as table cards, and active users
 * by country), with a link to each card's report. Read live from the Data API.
 */
export function Ga4SnapshotReport({ account, range, previous }: { account: Account; range: DateRange; previous: DateRange | null }) {
  const catalog = useGetGa4CatalogQuery(account.id);
  // Top pages and screens, the two source / medium tables and active users by country (owner's choice, 2026-12-02:
  // no events, key events or new vs returning cards).
  return (
    <div className="flex flex-col gap-4">
      <div className="grid gap-4 xl:grid-cols-[minmax(0,2fr)_minmax(0,1fr)]">
        <Ga4Overview variant="tabs" account={account} metrics={SNAPSHOT_METRICS} range={range} previous={previous} />
        <RealtimeTeaser account={account} />
      </div>
      <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
        <RankCardBatch account={account} cards={RANK_CARDS} range={range} previous={previous} catalog={catalog.data} />
      </div>
    </div>
  );
}
