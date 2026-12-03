"use client";

import { CalendarDays, ChevronDown } from "lucide-react";
import { useState, type ReactNode } from "react";
import { Checkbox } from "@/components/ui/checkbox";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { Spinner } from "@/components/ui/spinner";
import type { DateFilters } from "@/features/analytics/use-date-filters";
import { PRESET_GROUPS, RANGE_PRESETS, comparisonRange, daysBetweenInclusive, presetInfo, type RangePreset } from "@/lib/date-range";
import { formatRange } from "@/lib/format";
import { cn } from "@/lib/utils";
import { useAnalyticsBusy } from "../use-analytics-busy";
import { DataCoverageNote } from "./data-coverage-note";
import { DateRangePanel } from "./date-range-panel";

/** Rows of quick buttons: periods up to today, then quarters and the custom range. */
const ROWS: { label: string; groups: string[] }[] = [
  { label: "Periods up to today", groups: ["recent"] },
  { label: "Quarters and custom range", groups: ["quarters", "custom"] },
];

/**
 * Section "Date range" of analytics pages: the selected range (click it to open the calendar), a quick button for
 * each of the ten presets, and notes about incomplete or unavailable days. It edits the dashboard-wide filter, so
 * every card, chart and table on every page follows.
 */
export function DateRangeFilter({
  filters,
  showCompare = true,
  accountIds,
  note,
  className,
}: {
  filters: DateFilters;
  showCompare?: boolean;
  /** Accounts the page shows (the coverage note is about them); all accounts when omitted. */
  accountIds?: string[];
  /** Replaces the general data-coverage note (TikTok: its own short note, the general one is about daily reports). */
  note?: ReactNode;
  className?: string;
}) {
  const { preset, range, setPreset } = filters;
  const [open, setOpenState] = useState(false);
  // A new key per opening, so the picker always starts from the range on screen.
  const [session, setSession] = useState(0);
  const setOpen = (next: boolean) => {
    if (next && !open) setSession((s) => s + 1);
    setOpenState(next);
  };
  const busy = useAnalyticsBusy();
  const previous = showCompare ? comparisonRange(range, filters.compare) : null;
  const days = daysBetweenInclusive(range);

  function choose(value: RangePreset) {
    if (value === "custom") {
      setOpen(true);
      return;
    }
    setPreset(value);
  }

  return (
    <section aria-label="Date range" className={cn("flex flex-col gap-2.5", className)}>
      <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
        <h2 className="text-sm font-semibold">Date range</h2>
        <Popover open={open} onOpenChange={setOpen}>
          <PopoverTrigger asChild>
            <button
              type="button"
              className="group inline-flex min-h-8 max-w-full items-center gap-2 rounded-md border border-border bg-surface px-2.5 py-1 text-left text-[13px] transition-colors hover:border-border-strong hover:bg-muted"
            >
              <CalendarDays className="size-4 shrink-0 text-muted-foreground" aria-hidden="true" />
              <span className="font-semibold text-foreground">{formatRange(range.from, range.to)}</span>
              <span className="hidden text-muted-foreground sm:inline">
                · {presetInfo(preset).label} · {days.toLocaleString()} {days === 1 ? "day" : "days"}
              </span>
              <ChevronDown className="size-3.5 shrink-0 text-muted-foreground transition-transform group-data-[state=open]:rotate-180" aria-hidden="true" />
              <span className="sr-only">, open the calendar</span>
            </button>
          </PopoverTrigger>
          <PopoverContent
            aria-label="Choose a date range"
            align="start"
            collisionPadding={16}
            // Never taller than the room Radix measured on screen; the panel scrolls inside instead of being cut off.
            className="max-h-[var(--radix-popover-content-available-height)] w-[min(calc(100vw-2rem),46rem)] overflow-y-auto p-0"
          >
            <DateRangePanel key={session} filters={filters} onDone={() => setOpen(false)} />
          </PopoverContent>
        </Popover>
        {showCompare ? (
          <label className="inline-flex items-center gap-2 text-[13px] text-muted-foreground">
            <Checkbox
              checked={filters.compare !== "NONE"}
              onCheckedChange={(on) => filters.setCompare(on === true ? "AUTO" : "NONE")}
            />
            <span>
              Compare
              {previous ? (
                <>
                  {" "}
                  with <span className="font-medium text-foreground">{formatRange(previous.from, previous.to)}</span>
                </>
              ) : null}
            </span>
          </label>
        ) : null}
        <span className={cn("ml-auto inline-flex items-center gap-1.5 text-xs text-muted-foreground transition-opacity", busy ? "opacity-100" : "opacity-0")} role="status" aria-live="polite">
          {busy ? (
            <>
              <Spinner className="size-3.5" /> Updating…
            </>
          ) : null}
        </span>
      </div>

      <div className="flex flex-col gap-1.5" role="radiogroup" aria-label="Quick date ranges">
        {ROWS.map((row) => (
          // Each row scrolls sideways on narrow screens instead of widening the page.
          <div key={row.label} className="-mx-1 overflow-x-auto px-1 pb-0.5 [scrollbar-width:thin]">
            <div className="flex w-max items-center gap-1.5 md:w-auto md:flex-wrap">
              {PRESET_GROUPS.filter((g) => row.groups.includes(g.group)).map((group, index) => (
                <div key={group.group} className={cn("flex items-center gap-1.5", index > 0 && "ml-2.5")}>
                  {RANGE_PRESETS.filter((p) => p.group === group.group).map((item) => {
                    const selected = preset === item.value;
                    return (
                      <button
                        key={item.value}
                        type="button"
                        role="radio"
                        aria-checked={selected}
                        title={item.description}
                        onClick={() => choose(item.value)}
                        className={cn(
                          "inline-flex h-7 items-center whitespace-nowrap rounded-full border px-3 text-[13px] transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/40",
                          selected
                            ? "border-primary bg-primary-soft font-medium text-primary"
                            : "border-border bg-surface text-muted-foreground hover:border-border-strong hover:text-foreground",
                        )}
                      >
                        {item.label}
                      </button>
                    );
                  })}
                </div>
              ))}
            </div>
          </div>
        ))}
      </div>

      {note === undefined ? <DataCoverageNote filters={filters} accountIds={accountIds} /> : note}
    </section>
  );
}
