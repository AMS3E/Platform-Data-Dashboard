"use client";

import type { ReactNode } from "react";
import { ErrorState } from "@/components/ui/states";
import { BreakdownPanel } from "@/features/analytics/components/breakdown-panel";
import type { Account } from "@/lib/api-types";
import type { DateRange } from "@/lib/date-range";
import { formatRange } from "@/lib/format";
import { awaiting } from "@/lib/query-state";
import { useGetGa4CatalogQuery, useGetGa4ReportsQuery } from "../api/ga4-reports-api";
import { formatChange, formatGa4Value, ga4Label } from "../format";
import type { Ga4CardSpec } from "../report-specs";
import type { Ga4Catalog, Ga4ReportResult } from "../types";

const ROWS_PER_CARD = 8;
/** One Google Analytics batch request holds five reports. */
const BATCH = 5;
/** Dimensions Google Analytics may withhold below privacy thresholds. */
const THRESHOLDED = new Set(["userAgeBracket", "userGender", "brandingInterest", "audienceName", "audienceId"]);

function footnote(card: Ga4CardSpec, report: Ga4ReportResult): string {
  const header = report.metrics[0];
  const total = report.current.totals[0] ?? null;
  const parts = [`${formatGa4Value(total ?? 0, header?.type, card.metric, report.currencyCode)} ${card.noun} in total`];
  if (report.previous) {
    const before = report.previous.totals[0] ?? null;
    const change = formatChange(total, before);
    const period = formatRange(report.previous.from, report.previous.to);
    parts.push(
      change
        ? `${change} vs ${period}`
        : `${formatGa4Value(before ?? 0, header?.type, card.metric, report.currencyCode)} in ${period}`,
    );
  }
  if (report.quality.thresholded) parts.push("some rows withheld by Google for privacy");
  if (report.quality.sampled) parts.push("based on a sample of the data");
  if (report.quality.otherRow) parts.push("rarer values grouped as (other)");
  return parts.join(" · ");
}

function emptyDescription(card: Ga4CardSpec, catalog: Ga4Catalog | undefined): string {
  if (card.emptyDescription) return card.emptyDescription(catalog);
  if (THRESHOLDED.has(card.dimension)) {
    return "Google Analytics returned no rows: it withholds groups with very few users to protect their privacy.";
  }
  return "Google Analytics recorded nothing for this period.";
}

/** Up to five cards answered by one batch request. */
function CardBatch({
  account,
  cards,
  range,
  previous,
  catalog,
}: {
  account: Account;
  cards: Ga4CardSpec[];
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
      limit: ROWS_PER_CARD,
    })),
  });
  const loading = awaiting(query);
  if (query.isError && !loading) {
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
        return (
          <BreakdownPanel
            key={card.dimension + card.metric}
            title={card.title}
            description={card.description || undefined}
            metricLabel={card.metricLabel}
            loading={loading || !report}
            limit={ROWS_PER_CARD}
            wrapLabels={card.wrap}
            rows={(report?.current.rows ?? [])
              .map((row) => ({
                key: row.dimensionValues[0] ?? "",
                label: ga4Label(card.dimension, row.dimensionValues[0] ?? ""),
                value: row.metricValues[0] ?? 0,
              }))
              .filter((row) => row.value > 0)}
            emptyDescription={emptyDescription(card, catalog)}
            footnote={report ? footnote(card, report) : undefined}
          />
        );
      })}
    </>
  );
}

/**
 * Cards read live from the GA4 Data API for the exact period (and the comparison period): the top values of one
 * breakdown each, the total and its change, and Google's data quality notes. The backend answers repeat requests
 * from its one-hour cache.
 */
export function Ga4LiveCards({
  account,
  cards,
  range,
  previous,
  leading,
}: {
  account: Account;
  cards: Ga4CardSpec[];
  range: DateRange;
  previous: DateRange | null;
  /** A card shown first (the realtime card of Reports snapshot). */
  leading?: ReactNode;
}) {
  const catalog = useGetGa4CatalogQuery(account.id);
  const batches: Ga4CardSpec[][] = [];
  for (let i = 0; i < cards.length; i += BATCH) batches.push(cards.slice(i, i + BATCH));
  return (
    <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
      {leading}
      {batches.map((batch, i) => (
        <CardBatch key={i} account={account} cards={batch} range={range} previous={previous} catalog={catalog.data} />
      ))}
    </div>
  );
}
