"use client";

import { PlatformLogo } from "@/components/platform/platform-logo";
import { Card } from "@/components/ui/card";
import { SectionHeader } from "@/components/ui/section-header";
import { BlockSkeleton, EmptyState, ErrorState } from "@/components/ui/states";
import { useGetComparisonsQuery } from "@/features/analytics/api/analytics-api";
import type { Account, CompareMode, PlatformCode } from "@/lib/api-types";
import { seriesColor, slotsFor } from "@/lib/chart-colors";
import type { DateRange } from "@/lib/date-range";
import { formatCompact, formatMetricValue } from "@/lib/format";
import { platformByCode } from "@/lib/platforms";
import { awaiting } from "@/lib/query-state";

/**
 * How views are distributed across the accounts of one platform. Only Facebook and TikTok: YouTube's policy forbids
 * derived values such as shares, and values from different platforms are never added together.
 */
const DISTRIBUTED: { platform: PlatformCode; metric: string; label: string }[] = [
  { platform: "FACEBOOK", metric: "facebook.views", label: "Views by Page" },
  { platform: "TIKTOK", metric: "tiktok.video_views", label: "Video views by account" },
];

export function PlatformDistribution({ accounts, range, compare }: { accounts: Account[]; range: DateRange; compare: CompareMode }) {
  const relevant = accounts.filter((a) => a.status !== "REMOVED" && DISTRIBUTED.some((d) => d.platform === a.platform));
  const comparisons = useGetComparisonsQuery(
    { from: range.from, to: range.to, compare, metrics: DISTRIBUTED.map((d) => d.metric), accountIds: relevant.map((a) => a.id) },
    { skip: relevant.length === 0 },
  );
  const slots = slotsFor(relevant.map((a) => a.id));

  return (
    <Card className="flex flex-col gap-4 p-4">
      <SectionHeader title="Distribution" description="Share of each platform's views by account, for the selected period." />
      {relevant.length === 0 ? (
        <EmptyState
          compact
          title="No Facebook or TikTok accounts"
          description="Distribution covers Facebook Pages and TikTok accounts. YouTube is excluded by its API policy (no derived values such as shares)."
        />
      ) : comparisons.isError ? (
        <ErrorState error={comparisons.error} onRetry={comparisons.refetch} />
      ) : awaiting(comparisons) ? (
        <BlockSkeleton className="h-48" />
      ) : (
        <div className="flex flex-col gap-5">
          {DISTRIBUTED.map((d) => {
            const rows = relevant
              .filter((a) => a.platform === d.platform)
              .map((a) => ({
                account: a,
                value: comparisons.currentData?.items.find((c) => c.accountId === a.id && c.metricCode === d.metric)?.current.value ?? null,
              }));
            if (rows.length === 0) return null;
            const known = rows.filter((r) => r.value !== null);
            const total = known.reduce((sum, r) => sum + (r.value as number), 0);
            const sorted = [...rows].sort((a, b) => (b.value ?? -1) - (a.value ?? -1));
            return (
              <section key={d.platform} aria-label={`${platformByCode(d.platform).name} ${d.label.toLowerCase()}`}>
                <div className="mb-2 flex items-baseline justify-between gap-2">
                  <p className="inline-flex items-center gap-1.5 text-[13px] font-medium">
                    <PlatformLogo platform={d.platform} decorative className="h-3.5 w-3.5" />
                    {d.label}
                  </p>
                  <p className="text-xs text-muted-foreground tabular-nums" title={formatMetricValue(total, "COUNT")}>
                    {known.length > 0 ? `${formatCompact(total)} total` : "No data"}
                  </p>
                </div>
                {total > 0 ? (
                  <div className="mb-2 flex h-2 w-full gap-[2px] overflow-hidden rounded-full" aria-hidden="true">
                    {sorted
                      .filter((r) => (r.value ?? 0) > 0)
                      .map((r) => (
                        <span
                          key={r.account.id}
                          className="h-full first:rounded-l-full last:rounded-r-full"
                          style={{ width: `${((r.value as number) / total) * 100}%`, background: seriesColor(slots.get(r.account.id) ?? 0) }}
                        />
                      ))}
                  </div>
                ) : null}
                <ul className="space-y-1">
                  {sorted.map((r) => (
                    <li key={r.account.id} className="flex items-center gap-2 text-xs">
                      <span className="h-2 w-2 shrink-0 rounded-sm" style={{ background: seriesColor(slots.get(r.account.id) ?? 0) }} aria-hidden="true" />
                      <span className="min-w-0 flex-1 truncate text-muted-foreground">{r.account.displayName}</span>
                      <span className="tabular-nums text-foreground">{r.value === null ? "No data" : formatCompact(r.value)}</span>
                      <span className="w-12 text-right tabular-nums text-subtle-foreground">
                        {r.value !== null && total > 0 ? `${((r.value / total) * 100).toFixed(1)}%` : ""}
                      </span>
                    </li>
                  ))}
                </ul>
              </section>
            );
          })}
          <p className="text-[11px] leading-relaxed text-subtle-foreground">
            YouTube is excluded: its API policy does not allow derived values such as shares. Platforms are never
            combined because each counts views differently.
          </p>
        </div>
      )}
    </Card>
  );
}
