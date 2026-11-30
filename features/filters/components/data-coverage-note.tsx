"use client";

import { Clock3 } from "lucide-react";
import { Button } from "@/components/ui/button";
import type { DateFilters } from "@/features/analytics/use-date-filters";
import { useNow } from "@/hooks/use-now";
import type { PlatformCode } from "@/lib/api-types";
import { addDays } from "@/lib/date-range";
import { formatCalendarDate, formatRelativeTime } from "@/lib/format";
import { platformByCode } from "@/lib/platforms";
import { platformDayWindow, timeZoneLabel, zonedFormat } from "@/lib/time-zone";

/** "Nov 13, 3:00 PM – Nov 14, 3:00 PM Phnom Penh time": when a platform day runs in the dashboard time zone. */
function platformDayText(day: string, platformZone: string, displayZone: string): string {
  const { start, end } = platformDayWindow(day, platformZone);
  const format = zonedFormat({ month: "short", day: "numeric", hour: "numeric", minute: "2-digit" }, displayZone);
  return `${format.format(new Date(start))} – ${format.format(new Date(end))}`;
}

/**
 * Explains what the selected range can show right now: platforms publish daily values late (measured, not assumed), so
 * the newest days of a range have no daily values yet even though the dashboard syncs every hour. Live counts
 * (subscribers, lifetime views, video counts) are current. Offers a jump to the latest days that have data.
 */
export function DataCoverageNote({ filters, accountIds }: { filters: DateFilters; accountIds?: string[] }) {
  const now = useNow();
  const { range, today, earliest, setCustomRange } = filters;
  const scoped = accountIds ? filters.accounts.filter((a) => accountIds.includes(a.id)) : filters.accounts;
  const daily = scoped.filter((a) => a.dataAvailableThrough);

  // Newest published day per platform (accounts of one platform publish on the same schedule), with its day zone.
  const byPlatform = new Map<PlatformCode, string>();
  const platformZone = new Map<PlatformCode, string>();
  for (const account of daily) {
    const current = byPlatform.get(account.platform);
    if (!current || account.dataAvailableThrough! > current) byPlatform.set(account.platform, account.dataAvailableThrough!);
    platformZone.set(account.platform, account.reportingTimezone);
  }
  const zone = filters.timezone;
  const behind = [...byPlatform.entries()].filter(([, through]) => through < range.to);
  const latest = [...byPlatform.values()].sort().at(-1);
  const lastSync = scoped.map((a) => a.lastSuccessfulSyncAt).filter((v): v is string => !!v).sort().at(-1);
  const beforeHistory = !!earliest && range.from < earliest;
  const nothingYet = behind.length > 0 && behind.length === byPlatform.size && !!latest && range.from > latest;

  if (behind.length === 0 && !beforeHistory && range.to !== today) return null;

  return (
    <div
      role="note"
      className="flex flex-col gap-2 rounded-md border border-border bg-surface px-3 py-2 text-xs text-muted-foreground sm:flex-row sm:items-start sm:justify-between"
    >
      <div className="flex items-start gap-2">
        <Clock3 className="mt-px size-3.5 shrink-0" aria-hidden="true" />
        <div className="flex flex-col gap-0.5">
          {behind.length > 0 ? (
            <p>
              <span className="font-medium text-foreground">
                {nothingYet ? "No daily analytics have been released for this period yet." : "Daily analytics for the last days are not released yet."}
              </span>{" "}
              {behind.map(([platform, through], i) => (
                <span key={platform}>
                  {i > 0 ? "; " : ""}
                  {platformByCode(platform).name} has released daily numbers up to {formatCalendarDate(through)}; newer
                  days are added as soon as it releases them (how late it releases them is measured per channel, see the
                  sync status)
                  {platformZone.get(platform) && platformZone.get(platform) !== zone
                    ? `. Its days follow ${timeZoneLabel(platformZone.get(platform)!)}: its ${formatCalendarDate(through)} ran ${platformDayText(through, platformZone.get(platform)!, zone)} ${timeZoneLabel(zone).split(" (")[0]} time`
                    : ""}
                </span>
              ))}
              .
            </p>
          ) : range.to === today ? (
            <p>Today is still being collected: values for the current day keep growing until the platform finalizes them.</p>
          ) : null}
          {beforeHistory ? <p>No connected account has data before {formatCalendarDate(earliest)}; earlier days show no values.</p> : null}
          <p>
            Live counts (subscribers, followers, lifetime views, videos) are current: YouTube statistics are refreshed
            every 30 minutes, other platforms every hour. Days a platform has not released yet are asked for again
            automatically and are never shown as zero
            {lastSync ? ` · last sync ${formatRelativeTime(lastSync, now)}` : ""}. Dates and times: {timeZoneLabel(zone)}.
          </p>
        </div>
      </div>
      {behind.length > 0 && latest ? (
        <Button
          variant="secondary"
          size="xs"
          className="shrink-0 self-start"
          onClick={() => setCustomRange({ from: addDays(latest, -6), to: latest })}
        >
          Show the latest 7 days with data
        </Button>
      ) : null}
    </div>
  );
}
