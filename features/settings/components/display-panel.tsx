"use client";

import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Field, Select } from "@/components/ui/form-controls";
import { useDateFilters } from "@/features/analytics/use-date-filters";
import { useNow } from "@/hooks/use-now";
import { COMMON_TIME_ZONES, DEFAULT_TIME_ZONE, allTimeZones, timeZoneLabel, zonedFormat } from "@/lib/time-zone";

/** Dashboard time zone: "today", the date presets and every time of day shown follow it. Kept per browser. */
export function DisplayPanel() {
  const filters = useDateFilters();
  const now = useNow();
  const zones = allTimeZones();
  const others = zones.filter((z) => !COMMON_TIME_ZONES.includes(z)).sort();
  const clock = zonedFormat({ weekday: "long", day: "numeric", month: "long", hour: "2-digit", minute: "2-digit" }, filters.timezone);

  return (
    <Card className="max-w-2xl">
      <CardHeader>
        <CardTitle>Time zone</CardTitle>
        <CardDescription>
          “Today”, the date range buttons, live-counter times and sync times use this time zone. Saved in this browser.
        </CardDescription>
      </CardHeader>
      <CardContent className="flex flex-col gap-4">
        <Field label="Dashboard time zone" hint={`Default: ${timeZoneLabel(DEFAULT_TIME_ZONE)}`}>
          {(p) => (
            <Select {...p} value={filters.timezone} onChange={(e) => filters.setTimeZone(e.target.value)}>
              <optgroup label="Common">
                {COMMON_TIME_ZONES.map((z) => (
                  <option key={z} value={z}>
                    {timeZoneLabel(z, now)}
                  </option>
                ))}
              </optgroup>
              {others.length > 0 ? (
                <optgroup label="All time zones">
                  {others.map((z) => (
                    <option key={z} value={z}>
                      {z.replace(/_/g, " ")} ({timeZoneLabel(z, now).split("(").at(-1)}
                    </option>
                  ))}
                </optgroup>
              ) : null}
            </Select>
          )}
        </Field>
        <p className="text-sm">
          Now in {timeZoneLabel(filters.timezone, now)}: <span className="font-medium">{clock.format(new Date(now))}</span>
        </p>
        <p className="text-xs text-muted-foreground">
          Platform daily values keep the platform&apos;s own days, which no platform lets an app change: a YouTube or
          Facebook day runs on US Pacific Time (in Phnom Penh from 2 or 3 PM to 2 or 3 PM the next day), a TikTok day
          on UTC, and a Google Analytics day on the property&apos;s time zone (which you can set to Phnom Penh in Google
          Analytics).
        </p>
      </CardContent>
    </Card>
  );
}
