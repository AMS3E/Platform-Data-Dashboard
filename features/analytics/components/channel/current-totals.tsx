"use client";

import { Clock3 } from "lucide-react";
import { useId } from "react";
import type { DateFilters } from "@/features/analytics/use-date-filters";
import type { Account, DataPolicy, MetricCapability } from "@/lib/api-types";
import { formatCalendarDate } from "@/lib/format";
import { platformByCode } from "@/lib/platforms";

/** Platforms that return current totals only (TikTok's Display API): the history is what the dashboard saved. */
export function providesCurrentTotalsOnly(policy: DataPolicy | null | undefined): boolean {
  return policy?.maxHistoryDays != null && policy.maxHistoryDays <= 1;
}

/**
 * The newest day with a saved value of such an account. The presets end on it, and its videos' lifetime counts are
 * read up to it whatever the period: the platform keeps no older counts, so a period in the past shows its videos
 * (those published in it) with their newest counts.
 */
export function newestSavedDay(capabilities: MetricCapability[]): string | null {
  return capabilities.map((c) => c.latestDate).filter((d): d is string => !!d).sort().at(-1) ?? null;
}

/**
 * The date filter's note on such an account's page, instead of the general one about daily reports and their delays:
 * presets end on the newest saved day, and days before the first sync have no account totals.
 */
export function SnapshotRangeNote({ account, capabilities, filters }: { account: Account; capabilities: MetricCapability[]; filters: DateFilters }) {
  const days = capabilities.flatMap((c) => [c.firstDate, c.latestDate]).filter((d): d is string => !!d).sort();
  return (
    <CurrentTotalsNote
      platform={platformByCode(account.platform).name}
      first={days[0] ?? null}
      latest={days.at(-1) ?? null}
      rangeFrom={filters.range.from}
    />
  );
}

/**
 * In place of the "Gained" and "Account totals" rows for a period that ended before the first saved totals: one note
 * instead of empty cards. The platform gives no older totals, so such a period has none.
 */
export function NoTotalsBeforeFirstSave({ platformName, first, latest }: { platformName: string; first: string; latest: string }) {
  const headingId = useId();
  return (
    <section aria-labelledby={headingId} className="flex flex-col gap-2">
      <h3 id={headingId} className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
        Account totals and gains
      </h3>
      <p role="note" className="flex items-start gap-2 rounded-lg border border-border bg-surface px-3 py-3 text-sm text-muted-foreground">
        <Clock3 className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
        <span>
          {platformName} gives only today&apos;s totals (followers, likes, views), and the dashboard has saved them once a day
          since {formatCalendarDate(first)}. This period ended before that, so it has no account totals or gains. The
          videos published in it are above, with their counts as of {formatCalendarDate(latest)}.
        </span>
      </p>
    </section>
  );
}

/** The same note for any page of a current-totals platform (the platform page: first saved day of its accounts). */
export function CurrentTotalsNote({
  platform,
  first,
  latest,
  rangeFrom,
}: {
  platform: string;
  first: string | null;
  latest: string | null;
  rangeFrom: string;
}) {
  if (!first || !latest) return null;
  return (
    <p role="note" className="flex items-start gap-2 rounded-md border border-border bg-surface px-3 py-2 text-xs text-muted-foreground">
      <Clock3 className="mt-px size-3.5 shrink-0" aria-hidden="true" />
      <span>
        {platform} reports current totals only, saved once a day since {formatCalendarDate(first)}.
        {rangeFrom < first
          ? ` Earlier days have no account totals; their videos are counted by the day they were published, with their counts as of ${formatCalendarDate(latest)}.`
          : ""}{" "}
        Ranges end on {formatCalendarDate(latest)}, the newest saved day.
      </span>
    </p>
  );
}
