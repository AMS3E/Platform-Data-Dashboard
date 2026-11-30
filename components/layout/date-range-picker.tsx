"use client";

import { CalendarDays, ChevronDown } from "lucide-react";
import { useState } from "react";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { useDateFilters } from "@/features/analytics/use-date-filters";
import { DateRangePanel } from "@/features/filters/components/date-range-panel";
import { presetInfo } from "@/lib/date-range";
import { formatRange } from "@/lib/format";

/** Dashboard-wide date range and comparison picker in the top bar (same filter as the page filter bars). */
export function DateRangePicker() {
  const filters = useDateFilters();
  const { preset, range } = filters;
  const [open, setOpenState] = useState(false);
  // A new key per opening, so the picker always starts from the range on screen.
  const [session, setSession] = useState(0);
  const setOpen = (next: boolean) => {
    if (next && !open) setSession((s) => s + 1);
    setOpenState(next);
  };
  const info = presetInfo(preset);

  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        <button
          type="button"
          className="inline-flex h-8 items-center gap-2 rounded-md border border-border bg-surface px-2.5 text-[13px] font-medium text-foreground transition-colors hover:border-border-strong hover:bg-muted"
        >
          <CalendarDays className="h-4 w-4 text-muted-foreground" aria-hidden="true" />
          <span className="hidden sm:inline">{info.label}</span>
          <span className="hidden text-muted-foreground md:inline">· {formatRange(range.from, range.to)}</span>
          <span className="sm:hidden">{info.short}</span>
          <ChevronDown className="h-3.5 w-3.5 text-muted-foreground" aria-hidden="true" />
          <span className="sr-only">, change period</span>
        </button>
      </PopoverTrigger>
      <PopoverContent
        aria-label="Date range"
        align="end"
        collisionPadding={16}
        className="max-h-[var(--radix-popover-content-available-height)] w-[min(calc(100vw-2rem),46rem)] overflow-y-auto p-0"
      >
        <DateRangePanel key={session} filters={filters} onDone={() => setOpen(false)} showCompare />
      </PopoverContent>
    </Popover>
  );
}
