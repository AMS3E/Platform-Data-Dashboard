"use client";

import { Compass, Lightbulb, Trophy, Users } from "lucide-react";
import type { ReactNode } from "react";
import type { AudienceResponse, Comparison, Granularity, MetricDefinition, MetricSeries } from "@/lib/api-types";
import { formatBucket, formatMetricValue, formatPercentChange, formatRange, formatSignedChange } from "@/lib/format";
import { numericPoints } from "./metric-state";

const BUCKET_NOUN: Record<Granularity, string> = { DAY: "day", WEEK: "week", MONTH: "month", QUARTER: "quarter" };

interface Insight {
  key: string;
  icon: ReactNode;
  text: ReactNode;
}

/**
 * Observations taken directly from the values the platform reported for the period: the strongest day (or week,
 * month, quarter), subscribers gained and lost, the comparison with the previous period, the top traffic source.
 * Nothing is estimated; an observation the data cannot support is left out. For YouTube, changes are not
 * calculated (policy): both periods' values are shown side by side.
 */
export function Insights({
  platformName,
  derivedAllowed,
  granularity,
  views,
  viewsSeries,
  gained,
  lost,
  growthLabels = { title: "Subscribers", gained: "gained", lost: "lost" },
  viewsComparison,
  audience,
}: {
  platformName: string;
  derivedAllowed: boolean;
  granularity: Granularity;
  views: MetricDefinition | undefined;
  viewsSeries: MetricSeries | undefined;
  gained: Comparison | undefined;
  lost: Comparison | undefined;
  /** Wording of the gained/lost line (YouTube: "Subscribers … gained, … lost"; Facebook: "Follows … new, … unfollows"). */
  growthLabels?: { title: string; gained: string; lost: string };
  viewsComparison: Comparison | undefined;
  audience: AudienceResponse | undefined;
}) {
  const items: Insight[] = [];
  const points = numericPoints(viewsSeries?.points);

  if (views && points.length >= 2) {
    const best = points.reduce((a, b) => ((b.value ?? 0) > (a.value ?? 0) ? b : a));
    if ((best.value ?? 0) > 0) {
      items.push({
        key: "best",
        icon: <Trophy className="size-4 text-primary" aria-hidden="true" />,
        text: (
          <>
            Best {BUCKET_NOUN[granularity]}: <span className="font-medium text-foreground">{formatBucket(best.periodStart, best.periodEnd, granularity)}</span>{" "}
            with <span className="font-medium text-foreground">{formatMetricValue(best.value, views.unit)}</span> {views.displayName.toLowerCase()}.
          </>
        ),
      });
    }
  }

  const g = gained?.current.value ?? null;
  const l = lost?.current.value ?? null;
  if (g !== null || l !== null) {
    items.push({
      key: "subs",
      icon: <Users className="size-4 text-primary" aria-hidden="true" />,
      text: (
        <>
          {growthLabels.title} in this period:{" "}
          {g !== null ? (
            <span className="font-medium text-foreground">
              {formatMetricValue(g, "COUNT")} {growthLabels.gained}
            </span>
          ) : null}
          {g !== null && l !== null ? ", " : null}
          {l !== null ? (
            <span className="font-medium text-foreground">
              {formatMetricValue(l, "COUNT")} {growthLabels.lost}
            </span>
          ) : null}
          .
        </>
      ),
    });
  }

  const current = viewsComparison?.current.value ?? null;
  const previous = viewsComparison?.previous;
  if (views && viewsComparison && current !== null && previous && previous.value !== null && !previous.flags.includes("PREVIOUS_PERIOD_BEFORE_HISTORY")) {
    const range = formatRange(previous.from, previous.to);
    items.push({
      key: "change",
      icon: <Lightbulb className="size-4 text-primary" aria-hidden="true" />,
      text:
        derivedAllowed && viewsComparison.absoluteChange !== null ? (
          <>
            {views.displayName}{" "}
            <span className="font-medium text-foreground">
              {viewsComparison.absoluteChange >= 0 ? "rose" : "fell"}{" "}
              {viewsComparison.percentChange !== null ? formatPercentChange(Math.abs(viewsComparison.percentChange)) : ""} (
              {formatSignedChange(viewsComparison.absoluteChange, views.unit)})
            </span>{" "}
            compared with {range}.
          </>
        ) : (
          <>
            {views.displayName}: <span className="font-medium text-foreground">{formatMetricValue(current, views.unit)}</span> in this period and{" "}
            <span className="font-medium text-foreground">{formatMetricValue(previous.value, views.unit)}</span> in {range}, as reported by{" "}
            {platformName}.
          </>
        ),
    });
  }

  const traffic = audience?.available ? audience.breakdowns.find((b) => b.key === "traffic_source") : undefined;
  const top = traffic?.rows[0];
  if (top && top.value > 0) {
    items.push({
      key: "traffic",
      icon: <Compass className="size-4 text-primary" aria-hidden="true" />,
      text: (
        <>
          Most views came from <span className="font-medium text-foreground">{top.label}</span> ({formatMetricValue(top.value, "COUNT")} views).
        </>
      ),
    });
  }

  if (items.length === 0) return null;
  return (
    <section aria-labelledby="insights-heading" className="rounded-lg border border-border bg-surface p-4">
      <h2 id="insights-heading" className="mb-3 text-sm font-semibold">
        Insights
      </h2>
      <ul className="grid gap-3 md:grid-cols-2">
        {items.map((item) => (
          <li key={item.key} className="flex items-start gap-2.5 text-sm text-muted-foreground">
            <span className="mt-0.5 shrink-0">{item.icon}</span>
            <span>{item.text}</span>
          </li>
        ))}
      </ul>
      <p className="mt-3 text-xs text-subtle-foreground">Based only on values {platformName} reported for this period.</p>
    </section>
  );
}
