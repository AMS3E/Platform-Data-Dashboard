"use client";

import { useGetAccountMetricsQuery, useGetAudienceQuery } from "@/features/accounts/api/accounts-api";
import type { Account, MetricSeries } from "@/lib/api-types";
import type { DateRange } from "@/lib/date-range";
import { SectionHeader } from "@/components/ui/section-header";
import { BreakdownPanel, type BreakdownRow } from "./breakdown-panel";
import { awaiting } from "@/lib/query-state";

/**
 * Totals per dimension value over the range for an additive GA4 breakdown (sessions or events of ONE property;
 * the backend returns the top values, each as a series of bucket sums).
 */
function totalsByDimension(series: MetricSeries[] | undefined): BreakdownRow[] {
  return (series ?? [])
    .filter((s) => s.dimensionValue !== null)
    .map((s) => ({
      key: s.dimensionValue!,
      label: s.dimensionValue === "(not set)" ? "(not set)" : s.dimensionValue!,
      value: s.points.reduce((sum, p) => sum + (p.value ?? 0), 0),
    }))
    .filter((r) => r.value > 0);
}

function Ga4Breakdown({ account, range, metric, title, metricLabel, description }: {
  account: Account;
  range: DateRange;
  metric: string;
  title: string;
  metricLabel: string;
  description: string;
}) {
  const query = useGetAccountMetricsQuery({ accountId: account.id, from: range.from, to: range.to, metrics: [metric], granularity: "MONTH" });
  return (
    <BreakdownPanel
      title={title}
      description={description}
      metricLabel={metricLabel}
      rows={totalsByDimension(query.currentData?.items)}
      loading={awaiting(query)}
      error={query.isError ? query.error : undefined}
      onRetry={query.refetch}
    />
  );
}

/** YouTube breakdowns of the panels below (keys of the audience response). */
const YOUTUBE_PANELS: { key: string; title: string; description: string; hideWhenMissing?: boolean }[] = [
  { key: "traffic_source", title: "Traffic sources", description: "Where viewers found this channel's videos." },
  { key: "content_type", title: "Shorts, videos and live", description: "Views of Shorts, regular videos and live streams." },
  { key: "playback_location", title: "Playback locations", description: "Where the videos were played." },
  {
    key: "subscribed_status",
    title: "Subscribers and others",
    description: "Views from subscribers and from everyone else.",
    hideWhenMissing: true,
  },
];

/**
 * YouTube breakdowns for the exact range, from the YouTube Analytics API (signed-in channels only). One request
 * serves every panel; a breakdown YouTube did not return says so instead of hiding the others.
 */
function YouTubeBreakdowns({ account, range }: { account: Account; range: DateRange }) {
  const authorized = account.accessMode === "AUTHORIZED";
  const audience = useGetAudienceQuery({ accountId: account.id, from: range.from, to: range.to }, { skip: !authorized });
  const loaded = audience.currentData?.available ? audience.currentData : null;
  return (
    <>
      {YOUTUBE_PANELS.map((panel) => {
        const breakdown = loaded?.breakdowns.find((b) => b.key === panel.key);
        if (panel.hideWhenMissing && (!authorized || (loaded && !breakdown))) return null;
        return (
          <BreakdownPanel
            key={panel.key}
            title={panel.title}
            description={panel.description}
            metricLabel="Views"
            rows={breakdown?.rows ?? []}
            loading={awaiting(audience)}
            error={audience.isError ? audience.error : undefined}
            onRetry={audience.refetch}
            limit={10}
            unavailable={
              !authorized
                ? `${panel.title} need the channel owner's sign-in (YouTube Analytics API). Public channels only show public statistics.`
                : audience.currentData && !audience.currentData.available
                  ? audience.currentData.unavailableReason
                  : loaded && !breakdown
                    ? "YouTube did not return this breakdown for this channel. It is requested again later."
                    : null
            }
            footnote="Exact totals for the selected period, as reported by the YouTube Analytics API."
          />
        );
      })}
    </>
  );
}

/** Meta's internal reaction names, as Facebook shows them (Meta counts "care" reactions as "like"). */
const REACTION_LABELS: Record<string, string> = {
  like: "Like (with Care)",
  love: "Love",
  wow: "Wow",
  haha: "Haha",
  sorry: "Sad",
  anger: "Angry",
};

/** Reactions to the Page's posts per type over the range: Meta's daily counts per type, added up. */
function FacebookReactions({ account, range }: { account: Account; range: DateRange }) {
  const authorized = account.accessMode === "AUTHORIZED";
  const query = useGetAccountMetricsQuery(
    { accountId: account.id, from: range.from, to: range.to, metrics: ["facebook.reactions_by_type"], granularity: "MONTH" },
    { skip: !authorized },
  );
  const rows = totalsByDimension(query.currentData?.items).map((r) => ({ ...r, label: REACTION_LABELS[r.key] ?? r.label }));
  return (
    <BreakdownPanel
      title="Reactions by type"
      description="Reactions to the Page's posts in the period, per reaction."
      metricLabel="Reactions"
      rows={rows}
      loading={awaiting(query)}
      error={query.isError ? query.error : undefined}
      onRetry={query.refetch}
      limit={6}
      unavailable={authorized ? null : "Reactions need the Page's Facebook sign-in (read_insights)."}
      footnote="Meta's daily count per reaction type, added up over the period. Meta counts Care reactions as Like."
    />
  );
}

/** Follower locations (keys of the audience response); shown only as Facebook returns them. */
const FACEBOOK_AUDIENCE_PANELS: { key: string; title: string; description: string }[] = [
  { key: "country", title: "Followers by country", description: "Where the Page's followers are, by country." },
  { key: "city", title: "Followers by city", description: "Where the Page's followers are, by city." },
];

/**
 * Followers by country and by city, as Facebook reports them for its newest day (not limited to the period). Meta
 * provides them only when enough people are represented and no longer provides age or gender for Pages; a list
 * Facebook did not return says so instead of being estimated.
 */
function FacebookAudience({ account, range }: { account: Account; range: DateRange }) {
  const authorized = account.accessMode === "AUTHORIZED";
  const audience = useGetAudienceQuery({ accountId: account.id, from: range.from, to: range.to }, { skip: !authorized });
  const loaded = audience.currentData?.available ? audience.currentData : null;
  return (
    <>
      {FACEBOOK_AUDIENCE_PANELS.map((panel) => {
        const breakdown = loaded?.breakdowns.find((b) => b.key === panel.key);
        return (
          <BreakdownPanel
            key={panel.key}
            title={panel.title}
            description={panel.description}
            metricLabel="Followers"
            rows={breakdown?.rows ?? []}
            loading={awaiting(audience)}
            error={audience.isError ? audience.error : undefined}
            onRetry={audience.refetch}
            limit={10}
            unavailable={
              !authorized
                ? "Follower locations need the Page's Facebook sign-in."
                : audience.currentData && !audience.currentData.available
                  ? audience.currentData.unavailableReason
                  : loaded && !breakdown
                    ? "Facebook did not return this list for this Page. Meta provides it only when enough followers are represented."
                    : null
            }
            footnote="Followers on the newest day Facebook reports, not limited to the selected period; shares are of the places shown. Meta no longer provides age or gender for Pages."
          />
        );
      })}
    </>
  );
}

/** Platform-specific panels shown under the metric explorer. Content tables are rendered by the page. */
export function PlatformPanels({ account, range }: { account: Account; range: DateRange }) {
  switch (account.platform) {
    case "YOUTUBE":
      return (
        <div className="grid gap-3 lg:grid-cols-2">
          <YouTubeBreakdowns account={account} range={range} />
        </div>
      );
    case "FACEBOOK":
      return (
        <div className="flex flex-col gap-3">
          <div className="grid gap-3 lg:grid-cols-2">
            <FacebookReactions account={account} range={range} />
          </div>
          <section aria-labelledby="facebook-audience-heading" className="flex flex-col gap-3">
            <SectionHeader
              id="facebook-audience-heading"
              title="Audience"
              description="Where the Page's followers are, as Facebook reports it. Meta no longer provides age or gender for Pages."
            />
            <div className="grid gap-3 lg:grid-cols-2">
              <FacebookAudience account={account} range={range} />
            </div>
          </section>
        </div>
      );
    case "GOOGLE_ANALYTICS":
      return (
        <div className="grid gap-3 lg:grid-cols-2">
          <Ga4Breakdown account={account} range={range} metric="ga4.sessions_by_channel" title="Channels" metricLabel="Sessions" description="Sessions by default channel group." />
          <Ga4Breakdown account={account} range={range} metric="ga4.sessions_by_source_medium" title="Source / medium" metricLabel="Sessions" description="Sessions by traffic source and medium." />
          <Ga4Breakdown account={account} range={range} metric="ga4.sessions_by_landing_page" title="Landing pages" metricLabel="Sessions" description="Pages where sessions started." />
          <Ga4Breakdown account={account} range={range} metric="ga4.events_by_name" title="Events" metricLabel="Event count" description="Most frequent events." />
        </div>
      );
    default:
      return null;
  }
}
