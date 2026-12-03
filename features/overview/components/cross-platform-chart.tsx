"use client";

import { BarChart3, Table2 } from "lucide-react";
import { useState } from "react";
import { CartesianGrid, Line, LineChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { PlatformLogo } from "@/components/platform/platform-logo";
import { Card } from "@/components/ui/card";
import { SectionHeader } from "@/components/ui/section-header";
import { SegmentedControl } from "@/components/ui/segmented-control";
import { useDateFilters } from "@/features/analytics/use-date-filters";
import { GranularityControl } from "@/features/filters/components/granularity-control";
import { BlockSkeleton, EmptyState, ErrorState } from "@/components/ui/states";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { useGetTrendsQuery } from "@/features/analytics/api/analytics-api";
import type { Account, Granularity, MetricUnit, PlatformCode } from "@/lib/api-types";
import { MAX_SERIES, seriesColor, slotsFor } from "@/lib/chart-colors";
import type { DateRange } from "@/lib/date-range";
import { EM_DASH, formatAxisValue, formatBucket, formatBucketTick, formatMetricValue } from "@/lib/format";
import { platformByCode } from "@/lib/platforms";
import { cn } from "@/lib/utils";
import { awaiting } from "@/lib/query-state";

interface Family {
  id: string;
  label: string;
  codes: Partial<Record<PlatformCode, string>>;
  note: string;
}

/**
 * Metric families. Each account contributes its own platform's metric; lines are shown side by side and never
 * added together, because each platform defines these metrics differently. Website traffic (GA4) is its own family.
 */
const FAMILIES: Family[] = [
  {
    id: "views",
    label: "Views",
    codes: { YOUTUBE: "youtube.views", FACEBOOK: "facebook.views", TIKTOK: "tiktok.video_views" },
    note: "YouTube views need the channel owner's sign-in. Each platform counts views differently.",
  },
  {
    id: "followers",
    label: "Followers",
    codes: { YOUTUBE: "youtube.channel.subscribers", FACEBOOK: "facebook.followers", TIKTOK: "tiktok.followers" },
    note: "YouTube subscribers, Facebook and TikTok followers.",
  },
  {
    id: "likes",
    label: "Likes",
    codes: { YOUTUBE: "youtube.likes", FACEBOOK: "facebook.reactions", TIKTOK: "tiktok.likes" },
    note: "YouTube and TikTok likes, Facebook reactions.",
  },
  {
    id: "website",
    label: "Website",
    codes: { GOOGLE_ANALYTICS: "ga4.sessions" },
    note: "Google Analytics 4 sessions per property.",
  },
];

/** Public YouTube channels only provide public statistics (subscribers), not the YouTube Analytics metrics. */
function supports(account: Account, family: Family): boolean {
  if (!family.codes[account.platform]) return false;
  return !(account.platform === "YOUTUBE" && account.accessMode === "PUBLIC" && family.id !== "followers");
}

function tick(date: string, granularity: Granularity): string {
  return formatBucketTick(date, granularity);
}

interface TooltipProps {
  active?: boolean;
  label?: string | number;
  payload?: readonly { dataKey?: unknown; value?: unknown; color?: string }[];
  names: Map<string, string>;
  unit: MetricUnit;
  granularity: Granularity;
  ends: Map<string, string>;
}

/** One row per account, largest value first; values formatted in the metric's unit. */
function AccountsTooltip({ active, label, payload, names, unit, granularity, ends }: TooltipProps) {
  if (!active || !payload?.length) return null;
  const items = [...payload].filter((p) => typeof p.value === "number").sort((a, b) => (b.value as number) - (a.value as number));
  return (
    <div className="min-w-48 rounded-lg bg-surface-raised px-3 py-2 text-xs shadow-popover">
      <p className="mb-1.5 font-medium text-foreground">{formatBucket(String(label), ends.get(String(label)) ?? String(label), granularity)}</p>
      <ul className="space-y-1">
        {items.map((p) => (
          <li key={String(p.dataKey)} className="flex items-center gap-2">
            <span className="h-2 w-2 shrink-0 rounded-full" style={{ background: p.color }} aria-hidden="true" />
            <span className="min-w-0 flex-1 truncate text-muted-foreground">{names.get(String(p.dataKey))}</span>
            <span className="font-medium tabular-nums text-foreground">{formatMetricValue(p.value as number, unit)}</span>
          </li>
        ))}
      </ul>
    </div>
  );
}

export function CrossPlatformChart({ accounts, range }: { accounts: Account[]; range: DateRange }) {
  const usable = accounts.filter((a) => a.status !== "REMOVED");
  const [familyChoice, setFamilyId] = useState<string | null>(null);
  const familyId = familyChoice ?? (FAMILIES.find((f) => usable.some((a) => supports(a, f)))?.id ?? FAMILIES[0]!.id);
  // Granularity is part of the dashboard-wide filter, shared with every chart and table.
  const filters = useDateFilters();
  const granularity = filters.granularity;
  const [hidden, setHidden] = useState<PlatformCode[]>([]);
  const [view, setView] = useState<"chart" | "table">("chart");

  const family = FAMILIES.find((f) => f.id === familyId)!;
  const familyPlatforms = (Object.keys(family.codes) as PlatformCode[]).filter((p) => usable.some((a) => a.platform === p && supports(a, family)));
  const eligible = usable.filter((a) => supports(a, family) && !hidden.includes(a.platform));
  const shown = eligible.slice(0, MAX_SERIES);
  const slots = slotsFor(usable.map((a) => a.id));
  const colorFor = (accountId: string) =>
    usable.length <= MAX_SERIES ? seriesColor(slots.get(accountId) ?? 0) : seriesColor(shown.findIndex((a) => a.id === accountId));
  const metrics = [...new Set(shown.map((a) => family.codes[a.platform]!))];

  const trends = useGetTrendsQuery(
    { from: range.from, to: range.to, metrics, accountIds: shown.map((a) => a.id), granularity },
    { skip: shown.length === 0 },
  );

  const byId = new Map(shown.map((a) => [a.id, a]));
  const names = new Map(shown.map((a) => [a.id, a.displayName]));
  const series = (trends.currentData?.series ?? []).filter(
    (s) => s.accountId && byId.has(s.accountId) && s.metricCode === family.codes[byId.get(s.accountId)!.platform] && !s.dimensionKey,
  );
  const unit = series[0]?.unit ?? "COUNT";
  const rowMap = new Map<string, Record<string, number | string | null>>();
  const ends = new Map<string, string>();
  for (const s of series) {
    for (const p of s.points) {
      ends.set(p.periodStart, p.periodEnd);
      const row = rowMap.get(p.periodStart) ?? { date: p.periodStart };
      row[s.accountId!] = p.value;
      rowMap.set(p.periodStart, row);
    }
  }
  const rows = [...rowMap.values()].sort((a, b) => String(a.date).localeCompare(String(b.date)));
  const hasValues = series.some((s) => s.points.some((p) => p.value !== null));
  // A line needs two values; accounts with fewer get visible dots so a single stored day still shows.
  const pointCount = new Map(series.map((s) => [s.accountId!, s.points.filter((p) => p.value !== null).length]));
  const connect = family.id === "followers";

  function togglePlatform(platform: PlatformCode) {
    setHidden((h) => (h.includes(platform) ? h.filter((p) => p !== platform) : [...h, platform]));
  }

  return (
    <Card className="flex flex-col gap-4 p-4">
      <SectionHeader
        title="Cross-platform performance"
        description={family.note}
        actions={
          <>
            <GranularityControl filters={filters} size="xs" showHint={false} />
            <SegmentedControl
              label="View"
              size="xs"
              value={view}
              onChange={setView}
              options={[
                { value: "chart", label: <BarChart3 className="h-3.5 w-3.5" />, ariaLabel: "Chart" },
                { value: "table", label: <Table2 className="h-3.5 w-3.5" />, ariaLabel: "Table" },
              ]}
            />
          </>
        }
      />

      <div className="flex flex-wrap items-center justify-between gap-2">
        <SegmentedControl
          label="Metric"
          value={familyId}
          onChange={setFamilyId}
          options={FAMILIES.map((f) => ({ value: f.id, label: f.label, disabled: !usable.some((a) => supports(a, f)) }))}
        />
        {familyPlatforms.length > 1 ? (
          <div role="group" aria-label="Platforms" className="flex flex-wrap gap-1">
            {familyPlatforms.map((p) => {
              const on = !hidden.includes(p);
              return (
                <button
                  key={p}
                  type="button"
                  aria-pressed={on}
                  onClick={() => togglePlatform(p)}
                  className={cn(
                    "inline-flex h-7 items-center gap-1.5 rounded-md border px-2 text-xs font-medium transition-colors",
                    on ? "border-border-strong bg-surface-raised text-foreground" : "border-border text-subtle-foreground hover:text-foreground",
                  )}
                >
                  <PlatformLogo platform={p} decorative className={cn("h-3.5 w-3.5", !on && "opacity-50 grayscale")} />
                  {platformByCode(p).name}
                </button>
              );
            })}
          </div>
        ) : null}
      </div>

      {usable.length === 0 ? (
        <EmptyState compact title="No accounts yet" description="Connect an account to compare its performance over time." />
      ) : shown.length === 0 ? (
        <EmptyState compact title="Nothing to show" description="No account provides this metric with the current platform filter." />
      ) : trends.isError ? (
        <ErrorState error={trends.error} onRetry={trends.refetch} />
      ) : awaiting(trends) ? (
        <BlockSkeleton className="h-72" label="Loading chart" />
      ) : !hasValues ? (
        <EmptyState
          compact
          title="No data for this period"
          description="Values appear after the next successful sync, or choose a longer period in the top bar."
        />
      ) : view === "table" ? (
        <div className="relative max-h-80 overflow-auto rounded-md border border-border">
          <Table className="min-w-0">
            <TableHeader className="sticky top-0 bg-surface">
              <TableRow>
                <TableHead>Date</TableHead>
                {shown.map((a) => (
                  <TableHead key={a.id} className="text-right">
                    {a.displayName}
                  </TableHead>
                ))}
              </TableRow>
            </TableHeader>
            <TableBody>
              {rows.map((row) => (
                <TableRow key={String(row.date)}>
                  <TableHead scope="row" className="h-auto py-2 font-normal text-muted-foreground">
                    {formatBucket(String(row.date), ends.get(String(row.date)) ?? String(row.date), granularity)}
                  </TableHead>
                  {shown.map((a) => (
                    <TableCell key={a.id} className="text-right tabular-nums">
                      {typeof row[a.id] === "number" ? formatMetricValue(row[a.id] as number, unit) : EM_DASH}
                    </TableCell>
                  ))}
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </div>
      ) : (
        <>
          <ul className="flex flex-wrap gap-x-4 gap-y-1.5" aria-label="Legend">
            {shown.map((a) => (
              <li key={a.id} className="flex items-center gap-1.5 text-xs text-muted-foreground">
                <span className="h-0.5 w-3.5 rounded-full" style={{ background: colorFor(a.id) }} aria-hidden="true" />
                <PlatformLogo platform={a.platform} decorative className="h-3 w-3" />
                <span className="max-w-40 truncate">{a.displayName}</span>
              </li>
            ))}
          </ul>
          <div className="h-72" role="img" aria-label={`${family.label} over time for ${shown.length} accounts. Switch to the table view for the values.`}>
            <ResponsiveContainer width="100%" height="100%">
              <LineChart data={rows} margin={{ top: 8, right: 12, bottom: 0, left: 0 }}>
                <CartesianGrid vertical={false} stroke="var(--chart-grid)" />
                <XAxis
                  dataKey="date"
                  tickFormatter={(v: string) => tick(v, granularity)}
                  tick={{ fontSize: 11, fill: "var(--chart-axis)" }}
                  tickLine={false}
                  axisLine={false}
                  minTickGap={36}
                />
                <YAxis
                  tickFormatter={(v: number) => formatAxisValue(v, unit)}
                  tick={{ fontSize: 11, fill: "var(--chart-axis)" }}
                  tickLine={false}
                  axisLine={false}
                  width={52}
                  allowDecimals={false}
                />
                <Tooltip
                  cursor={{ stroke: "var(--border-strong)", strokeWidth: 1 }}
                  content={(props) => (
                    <AccountsTooltip
                      active={props.active}
                      label={props.label}
                      payload={props.payload}
                      names={names}
                      unit={unit}
                      granularity={granularity}
                      ends={ends}
                    />
                  )}
                />
                {shown.map((a) => (
                  <Line
                    key={a.id}
                    type="monotone"
                    dataKey={a.id}
                    name={a.displayName}
                    stroke={colorFor(a.id)}
                    strokeWidth={2}
                    dot={(pointCount.get(a.id) ?? 0) < 3 ? { r: 3.5, fill: colorFor(a.id), stroke: "var(--surface)", strokeWidth: 2 } : false}
                    activeDot={{ r: 4, stroke: "var(--surface)", strokeWidth: 2 }}
                    connectNulls={connect}
                    isAnimationActive={false}
                  />
                ))}
              </LineChart>
            </ResponsiveContainer>
          </div>
          {eligible.length > shown.length ? (
            <p className="text-xs text-subtle-foreground">
              Showing {shown.length} of {eligible.length} accounts. Turn platforms off above to compare the others.
            </p>
          ) : null}
        </>
      )}
    </Card>
  );
}
