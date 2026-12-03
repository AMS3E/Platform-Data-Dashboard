"use client";

import Link from "next/link";
import { useId, useState } from "react";
import { ArrowRight, BarChart3, ChevronLeft, ChevronRight, RefreshCw, Table2 } from "lucide-react";
import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { SegmentedControl } from "@/components/ui/segmented-control";
import { BlockSkeleton, CardGridSkeleton, ErrorState } from "@/components/ui/states";
import type { Account } from "@/lib/api-types";
import { formatAxisValue, formatInteger } from "@/lib/format";
import { useGetGa4CatalogQuery, useGetGa4RealtimeQuery } from "../api/ga4-reports-api";
import { ga4Label } from "../format";
import { ga4ReportHref } from "../report-registry";
import type { Ga4Realtime } from "../types";
import { DimensionPicker, RealtimeCard, type RealtimeRow } from "./realtime-card";

/** Realtime is read again every minute while the page is shown (the backend keeps each answer for 30 seconds). */
export const REALTIME_POLL_MS = 60_000;

export interface MinutePoint {
  minutesAgo: number;
  label: string;
  activeUsers: number;
}

/** All 30 minutes, oldest first. A minute Google did not list had no active users. */
export function minutePoints(data: Ga4Realtime): MinutePoint[] {
  const byMinute = new Map(data.perMinute.map((m) => [m.minutesAgo, m.activeUsers ?? 0]));
  return Array.from({ length: 30 }, (_, i) => {
    const minutesAgo = 29 - i;
    return {
      minutesAgo,
      label: minutesAgo === 0 ? "This minute" : minutesAgo === 1 ? "1 minute ago" : `${minutesAgo} minutes ago`,
      activeUsers: byMinute.get(minutesAgo) ?? 0,
    };
  });
}

function MinuteTooltip({ active, payload }: { active?: boolean; payload?: readonly { payload?: MinutePoint }[] }) {
  const point = active ? payload?.[0]?.payload : undefined;
  if (!point) return null;
  return (
    <div className="rounded-md border border-border bg-popover px-2.5 py-1.5 text-xs shadow-md">
      <p className="text-muted-foreground">{point.label}</p>
      <p className="font-medium tabular-nums text-foreground">{formatInteger(point.activeUsers)} active users</p>
    </div>
  );
}

/** Active users per minute over the last 30 minutes (one series: no legend; the newest minute on the right). */
export function PerMinuteChart({ points, compact = false, className }: { points: MinutePoint[]; compact?: boolean; className?: string }) {
  return (
    <div className={className ?? (compact ? "h-16" : "h-56")}>
      <ResponsiveContainer width="100%" height="100%">
        {/* Left room for the first label ("−30 min"), centred under the first bar. */}
        <BarChart data={points} margin={compact ? { top: 4, right: 0, bottom: 0, left: 0 } : { top: 8, right: 8, bottom: 0, left: 22 }}>
          {compact ? null : <CartesianGrid vertical={false} stroke="var(--chart-grid)" />}
          <XAxis
            dataKey="minutesAgo"
            hide={compact}
            tickLine={false}
            axisLine={false}
            tick={{ fontSize: 11, fill: "var(--muted-foreground)" }}
            // As in Google Analytics: −30 min (the oldest minute) … −1 min (this minute).
            ticks={[29, 24, 19, 14, 9, 4, 0]}
            interval={0}
            tickFormatter={(v: number) => `−${v + 1} min`}
          />
          <YAxis
            hide={compact}
            orientation="right"
            width={36}
            allowDecimals={false}
            tickLine={false}
            axisLine={false}
            tick={{ fontSize: 11, fill: "var(--muted-foreground)" }}
            tickFormatter={(v: number) => formatAxisValue(v, "COUNT")}
          />
          <Tooltip cursor={{ fill: "var(--chart-grid)", opacity: 0.5 }} content={(props) => <MinuteTooltip active={props.active} payload={props.payload as never} />} />
          <Bar dataKey="activeUsers" fill="var(--chart-accent)" radius={[4, 4, 0, 0]} maxBarSize={compact ? 8 : 24} isAnimationActive={false} />
        </BarChart>
      </ResponsiveContainer>
    </div>
  );
}

/**
 * The property's realtime answer, read again every minute. {@code breakdown} is the "active users by" card's
 * dimension (country by default); {@code userProperty} adds that user-scoped breakdown.
 */
export function useRealtime(accountId: string, options: { breakdown?: string; userProperty?: string } = {}) {
  return useGetGa4RealtimeQuery(
    {
      accountId,
      ...(options.breakdown && options.breakdown !== "country" ? { breakdown: options.breakdown } : {}),
      ...(options.userProperty ? { userProperty: options.userProperty } : {}),
    },
    { pollingInterval: REALTIME_POLL_MS, skipPollingIfUnfocused: true },
  );
}

export function fetchedTime(value: string): string {
  return new Date(value).toLocaleTimeString("en-US", { hour: "numeric", minute: "2-digit", second: "2-digit" });
}

/** The Reports snapshot's realtime card: active users now, per minute, and the top countries. */
export function RealtimeTeaser({ account }: { account: Account }) {
  const query = useRealtime(account.id);
  const data = query.data;
  const countries = (data?.breakdowns.find((b) => b.key === "countries")?.rows ?? [])
    .filter((r) => (r.values[0] ?? 0) > 0)
    .slice(0, 5);
  const headingId = useId();
  return (
    <Card role="region" aria-labelledby={headingId} className="flex min-w-0 flex-col gap-3 p-5">
      <h3 id={headingId} className="text-[11px] font-medium uppercase tracking-wide text-subtle-foreground">
        Active users in last 30 minutes
      </h3>
      {query.isError && !data ? (
        <ErrorState error={query.error} onRetry={query.refetch} title="Realtime could not be loaded" />
      ) : !data ? (
        <BlockSkeleton className="h-56" label="Loading realtime" />
      ) : (
        <>
          <p className="text-4xl font-semibold tabular-nums text-foreground">{formatInteger(data.totals.activeUsers ?? 0)}</p>
          <p className="text-[11px] font-medium uppercase tracking-wide text-subtle-foreground">Active users per minute</p>
          <div role="img" aria-label={`Active users per minute over the last 30 minutes, ${formatInteger(data.totals.activeUsers ?? 0)} in total`}>
            <PerMinuteChart points={minutePoints(data)} compact className="h-20" />
          </div>
          {countries.length ? (
            <table className="w-full table-fixed text-[13px]">
              <caption className="sr-only">Top countries in the last 30 minutes</caption>
              <colgroup>
                <col />
                <col className="w-24" />
              </colgroup>
              <thead>
                <tr className="border-b border-border text-[11px] uppercase tracking-wide text-subtle-foreground">
                  <th scope="col" className="pb-1.5 text-left font-medium">Country</th>
                  <th scope="col" className="pb-1.5 text-right font-medium">Active users</th>
                </tr>
              </thead>
              <tbody>
                {countries.map((row) => (
                  <tr key={row.value} className="border-b border-border/60 last:border-0">
                    <th scope="row" className="truncate py-1.5 text-left font-normal text-foreground">{row.value}</th>
                    <td className="py-1.5 text-right tabular-nums text-foreground">{formatInteger(row.values[0] ?? 0)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          ) : (
            <p className="text-[13px] text-muted-foreground">Nobody was active in the last 30 minutes.</p>
          )}
        </>
      )}
      <Link href={ga4ReportHref(account.id, "realtime")} className="mt-auto inline-flex items-center gap-1 self-end text-[13px] text-primary hover:underline">
        View realtime <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
      </Link>
    </Card>
  );
}

/** "Active users by …": the realtime dimensions Google's Realtime API has (it has no traffic sources). */
const USER_BREAKDOWNS: { dimension: string; label: string }[] = [
  { dimension: "country", label: "Country" },
  { dimension: "city", label: "City" },
  { dimension: "deviceCategory", label: "Device category" },
  { dimension: "platform", label: "Platform" },
  { dimension: "streamName", label: "Stream name" },
];

const TOP_COUNTRY_ROWS = 5;

function rowsOf(data: Ga4Realtime, key: string, metricIndex = 0): RealtimeRow[] {
  const breakdown = data.breakdowns.find((b) => b.key === key);
  return (breakdown?.rows ?? []).map((r) => ({
    key: r.value,
    label: ga4Label(breakdown?.dimension ?? "", r.value) || "(not set)",
    value: r.values[metricIndex] ?? 0,
  }));
}

/** A card's first item per minute. */
function perMinuteOf(data: Ga4Realtime, key: string) {
  return data.breakdowns.find((b) => b.key === key)?.topPerMinute ?? [];
}

/**
 * The Realtime overview, arranged as Google Analytics shows it: active users in the last 30 minutes with a bar per
 * minute, active users in the last 5 minutes and the top countries, then cards of active users by a chosen dimension,
 * by audience, views by page title and screen name, event count and key events by event name, and (when the property
 * has user-scoped custom dimensions) active users by user property.
 */
export function Ga4RealtimeView({ account }: { account: Account }) {
  const catalog = useGetGa4CatalogQuery(account.id);
  const userProperties = (catalog.data?.dimensions ?? []).filter((d) => d.apiName.startsWith("customUser:"));
  const [userProperty, setUserProperty] = useState<string | null>(null);
  const chosenUserProperty = userProperty ?? userProperties[0]?.apiName;
  const [breakdown, setBreakdown] = useState("country");
  const query = useRealtime(account.id, { breakdown, userProperty: chosenUserProperty });
  const [view, setView] = useState<"chart" | "table">("chart");
  const [countryPage, setCountryPage] = useState(0);
  // A new "active users by" choice is a new request: the other cards keep the last answer meanwhile.
  const data = query.currentData ?? query.data;
  const userKey = breakdown === "country" ? "countries" : "user";
  const userReady = query.currentData !== undefined;

  if (query.isError && !data) return <ErrorState error={query.error} onRetry={query.refetch} title="Realtime could not be loaded" />;
  if (!data) {
    return (
      <div className="flex flex-col gap-4">
        <BlockSkeleton className="h-72" label="Loading realtime" />
        <CardGridSkeleton count={3} className="xl:grid-cols-3" />
      </div>
    );
  }

  const points = minutePoints(data);
  const countries = rowsOf(data, "countries").filter((r) => r.value > 0).sort((a, b) => b.value - a.value);
  const countryPages = Math.max(1, Math.ceil(countries.length / TOP_COUNTRY_ROWS));
  const shownCountryPage = Math.min(countryPage, countryPages - 1);
  const breakdownLabel = USER_BREAKDOWNS.find((b) => b.dimension === breakdown)?.label ?? "Country";
  const userPropertyLabel = userProperties.find((p) => p.apiName === chosenUserProperty)?.uiName ?? "User property";

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="text-[13px] text-muted-foreground" aria-live="polite">
          Updated {fetchedTime(data.fetchedAt)} · refreshes every minute while this page is open
        </p>
        <Button variant="ghost" size="sm" onClick={() => query.refetch()} disabled={query.isFetching}>
          <RefreshCw className={query.isFetching ? "h-3.5 w-3.5 animate-spin" : "h-3.5 w-3.5"} aria-hidden="true" /> Refresh
        </Button>
      </div>

      {query.isError ? <ErrorState error={query.error} onRetry={query.refetch} title="The newest update failed; the values below are from the last one" /> : null}

      <Card className="grid gap-6 p-5 lg:grid-cols-[minmax(0,3fr)_minmax(0,2fr)]">
        <section aria-label="Active users in the last 30 minutes" className="flex min-w-0 flex-col gap-3">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <dl className="grid grid-cols-2 gap-x-10 gap-y-1">
              <div>
                <dt className="text-[11px] font-medium uppercase tracking-wide text-subtle-foreground">Active users in last 30 minutes</dt>
                <dd className="text-4xl font-semibold tabular-nums text-foreground">{formatInteger(data.totals.activeUsers ?? 0)}</dd>
              </div>
              <div>
                <dt className="text-[11px] font-medium uppercase tracking-wide text-subtle-foreground">Active users in last 5 minutes</dt>
                <dd className="text-4xl font-semibold tabular-nums text-foreground">{formatInteger(data.totals.activeUsersLast5Minutes ?? 0)}</dd>
              </div>
            </dl>
            <SegmentedControl
              label="Show as"
              size="xs"
              value={view}
              onChange={setView}
              options={[
                { value: "chart", label: <BarChart3 className="h-3.5 w-3.5" aria-hidden="true" />, ariaLabel: "Chart" },
                { value: "table", label: <Table2 className="h-3.5 w-3.5" aria-hidden="true" />, ariaLabel: "Table" },
              ]}
            />
          </div>
          <p className="text-[11px] font-medium uppercase tracking-wide text-subtle-foreground">Active users per minute</p>
          {view === "chart" ? (
            <div role="img" aria-label="Active users per minute over the last 30 minutes (switch to the table for the values)">
              <PerMinuteChart points={points} className="h-48" />
            </div>
          ) : (
            <div className="relative max-h-44 overflow-y-auto">
              <table className="w-full text-[13px]">
                <caption className="sr-only">Active users per minute</caption>
                <thead className="sticky top-0 bg-card">
                  <tr className="text-[11px] uppercase tracking-wide text-subtle-foreground">
                    <th scope="col" className="pb-1 text-left font-medium">Minute</th>
                    <th scope="col" className="pb-1 text-right font-medium">Active users</th>
                  </tr>
                </thead>
                <tbody>
                  {[...points].reverse().map((p) => (
                    <tr key={p.minutesAgo} className="border-t border-border">
                      <th scope="row" className="py-1 text-left font-normal text-foreground">{p.label}</th>
                      <td className="py-1 text-right tabular-nums text-foreground">{formatInteger(p.activeUsers)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>

        <section aria-label="Top countries" className="flex min-w-0 flex-col gap-3 lg:border-l lg:border-border lg:pl-6">
          <p className="text-[11px] font-medium uppercase tracking-wide text-subtle-foreground">Active users by country</p>
          {countries.length === 0 ? (
            <p className="text-[13px] text-muted-foreground">Nobody was active in the last 30 minutes.</p>
          ) : (
            <>
              <table className="w-full table-fixed text-[13px]">
                <caption className="sr-only">Top countries in the last 30 minutes</caption>
                <colgroup>
                  <col />
                  <col className="w-24" />
                </colgroup>
                <thead>
                  <tr className="border-b border-border text-[11px] uppercase tracking-wide text-subtle-foreground">
                    <th scope="col" className="pb-1.5 text-left font-medium">Country</th>
                    <th scope="col" className="pb-1.5 text-right font-medium">Active users</th>
                  </tr>
                </thead>
                <tbody>
                  {countries.slice(shownCountryPage * TOP_COUNTRY_ROWS, (shownCountryPage + 1) * TOP_COUNTRY_ROWS).map((row) => (
                    <tr key={row.key} className="border-b border-border/60 last:border-0">
                      <th scope="row" className="truncate py-1.5 text-left font-normal text-foreground">{row.label}</th>
                      <td className="py-1.5 text-right tabular-nums text-foreground">{formatInteger(row.value)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
              {countries.length > TOP_COUNTRY_ROWS ? (
                <nav aria-label="Top countries pages" className="flex items-center justify-end gap-1 text-xs text-muted-foreground">
                  <span className="tabular-nums">
                    {shownCountryPage * TOP_COUNTRY_ROWS + 1}–{Math.min((shownCountryPage + 1) * TOP_COUNTRY_ROWS, countries.length)} of {countries.length}
                  </span>
                  <button type="button" onClick={() => setCountryPage(shownCountryPage - 1)} disabled={shownCountryPage === 0} aria-label="Previous countries" className="rounded p-1 hover:bg-muted hover:text-foreground disabled:opacity-30">
                    <ChevronLeft className="h-3.5 w-3.5" aria-hidden="true" />
                  </button>
                  <button type="button" onClick={() => setCountryPage(shownCountryPage + 1)} disabled={shownCountryPage >= countryPages - 1} aria-label="Next countries" className="rounded p-1 hover:bg-muted hover:text-foreground disabled:opacity-30">
                    <ChevronRight className="h-3.5 w-3.5" aria-hidden="true" />
                  </button>
                </nav>
              ) : null}
            </>
          )}
        </section>
      </Card>

      <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3 2xl:grid-cols-4">
        <RealtimeCard
          title={`Active users by ${breakdownLabel}`}
          heading={
            <DimensionPicker
              prefix="Active users by"
              label="Breakdown"
              value={breakdown}
              onChange={setBreakdown}
              options={USER_BREAKDOWNS.map((b) => ({ value: b.dimension, label: b.label }))}
            />
          }
          dimensionLabel={breakdownLabel}
          metricLabel="Active users"
          rows={userReady ? rowsOf(data, userKey) : []}
          perMinute={userReady ? perMinuteOf(data, userKey) : []}
          loading={!userReady}
          emptyText="Nobody was active in the last 30 minutes."
          note="Google's realtime data has no traffic sources (first user source, medium or campaign)."
        />
        <RealtimeCard
          title="Active users by Audience"
          dimensionLabel="Audience"
          metricLabel="Active users"
          rows={rowsOf(data, "audiences")}
          perMinute={perMinuteOf(data, "audiences")}
          emptyText="No audience had active users in the last 30 minutes."
        />
        <RealtimeCard
          title="Views by Page title and screen name"
          dimensionLabel="Page title and screen name"
          metricLabel="Views"
          rows={rowsOf(data, "pages", 1)}
          perMinute={perMinuteOf(data, "pages")}
          emptyText="No page or screen was viewed in the last 30 minutes."
          note={
            <Link href={ga4ReportHref(account.id, "realtime-pages")} className="text-primary hover:underline">
              View realtime pages
            </Link>
          }
        />
        <RealtimeCard
          title="Event count by Event name"
          dimensionLabel="Event name"
          metricLabel="Event count"
          rows={rowsOf(data, "events")}
          perMinute={perMinuteOf(data, "events")}
          emptyText="No events in the last 30 minutes."
        />
        <RealtimeCard
          title="Key events by Event name"
          dimensionLabel="Event name"
          metricLabel="Key events"
          rows={rowsOf(data, "keyEvents")}
          perMinute={perMinuteOf(data, "keyEvents")}
          emptyText="No key events in the last 30 minutes."
        />
        {chosenUserProperty ? (
          <RealtimeCard
            title={`Active users by ${userPropertyLabel}`}
            heading={
              userProperties.length > 1 ? (
                <DimensionPicker
                  prefix="Active users by"
                  label="User property"
                  value={chosenUserProperty}
                  onChange={setUserProperty}
                  options={userProperties.map((p) => ({ value: p.apiName, label: p.uiName }))}
                />
              ) : undefined
            }
            dimensionLabel={userPropertyLabel}
            metricLabel="Active users"
            rows={rowsOf(data, "userProperty")}
            perMinute={perMinuteOf(data, "userProperty")}
            emptyText="Nobody with this user property was active in the last 30 minutes."
          />
        ) : null}
      </div>

      {data.thresholded ? (
        <p className="text-xs text-muted-foreground">Google Analytics withheld rows with very few users to protect their privacy.</p>
      ) : null}
      <p className="text-xs text-subtle-foreground">Realtime covers the last 30 minutes (Google Analytics 360: up to 60).</p>
    </div>
  );
}
