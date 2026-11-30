"use client";

import { useState } from "react";
import { RangeCalendar, type DraftRange } from "@/components/date/range-calendar";
import { Button } from "@/components/ui/button";
import { Field, Select } from "@/components/ui/form-controls";
import { Input } from "@/components/ui/input";
import type { DateFilters } from "@/features/analytics/use-date-filters";
import {
  COMPARE_MODES,
  EARLIEST_DATE,
  PRESET_GROUPS,
  RANGE_PRESETS,
  comparisonRange,
  daysBetweenInclusive,
  isIsoDate,
  validateRange,
  type CompareSetting,
  type RangePreset,
} from "@/lib/date-range";
import { formatRange } from "@/lib/format";
import { cn } from "@/lib/utils";

/**
 * Date range chooser shown in a popover: the presets (periods up to today and quarters; each applies at once), and a
 * two-month calendar for a custom range that applies only with "Apply". Shared by the top bar and
 * the filter bar on analytics pages, so both change the same dashboard-wide range.
 */
export function DateRangePanel({
  filters,
  onDone,
  showCompare = false,
}: {
  filters: DateFilters;
  onDone: () => void;
  showCompare?: boolean;
}) {
  const { preset, range, today, setPreset, setCustomRange } = filters;
  const [draft, setDraft] = useState<DraftRange>({ from: range.from, to: range.to });
  const [error, setError] = useState<string | null>(null);
  const previous = showCompare ? comparisonRange(range, filters.compare) : null;

  function choose(value: RangePreset) {
    if (value === "custom") {
      // The calendar is next to the list; move there.
      document.querySelector<HTMLInputElement>("[data-range-from]")?.focus();
      return;
    }
    setPreset(value);
    onDone();
  }

  function apply() {
    const candidate = { from: draft.from ?? "", to: draft.to ?? draft.from ?? "" };
    const problem = validateRange(candidate, today);
    setError(problem);
    if (!problem) {
      setCustomRange(candidate);
      onDone();
    }
  }

  function typed(field: "from" | "to", value: string) {
    setError(null);
    setDraft((d) => ({ ...d, [field]: isIsoDate(value) ? value : null }));
  }

  const draftDays =
    draft.from && draft.to && draft.from <= draft.to ? daysBetweenInclusive({ from: draft.from, to: draft.to }) : null;

  return (
    <div className="flex flex-col md:flex-row">
      <div
        role="radiogroup"
        aria-label="Date range presets"
        className="flex shrink-0 flex-col gap-3 border-border p-3 md:w-52 md:border-r"
      >
        {PRESET_GROUPS.map((group) => (
          <div key={group.group} className="flex flex-col gap-0.5">
            <p className="px-2 pb-0.5 text-[11px] font-medium uppercase tracking-wide text-subtle-foreground">{group.label}</p>
            <div className="flex flex-wrap gap-1 md:flex-col md:flex-nowrap md:gap-0.5">
              {RANGE_PRESETS.filter((p) => p.group === group.group).map((item) => {
                const selected = item.value === preset;
                return (
                  <button
                    key={item.value}
                    type="button"
                    role="radio"
                    aria-checked={selected}
                    title={item.description}
                    onClick={() => choose(item.value)}
                    className={cn(
                      "rounded-md px-2 py-1.5 text-left text-[13px] transition-colors",
                      selected ? "bg-primary-soft font-medium text-primary" : "text-foreground hover:bg-muted",
                    )}
                  >
                    {item.label}
                  </button>
                );
              })}
            </div>
          </div>
        ))}
      </div>

      <form
        className="flex min-w-0 flex-1 flex-col gap-3 p-4"
        aria-label="Custom range"
        // Our own checks give clearer messages than the browser's (for example an end date before the start).
        noValidate
        onSubmit={(e) => {
          e.preventDefault();
          apply();
        }}
      >
        <div className="grid grid-cols-2 gap-3">
          <Field label="Start date">
            {(p) => (
              <Input
                {...p}
                data-range-from
                type="date"
                min={EARLIEST_DATE}
                max={today}
                value={draft.from ?? ""}
                onChange={(e) => typed("from", e.target.value)}
              />
            )}
          </Field>
          <Field label="End date">
            {(p) => (
              <Input
                {...p}
                type="date"
                min={draft.from ?? EARLIEST_DATE}
                max={today}
                value={draft.to ?? ""}
                onChange={(e) => typed("to", e.target.value)}
              />
            )}
          </Field>
        </div>

        <RangeCalendar
          value={draft}
          onChange={(next) => {
            setError(null);
            setDraft(next);
          }}
          min={EARLIEST_DATE}
          max={today}
        />

        <p className="text-xs text-muted-foreground" aria-live="polite">
          {draft.from && !draft.to
            ? "Now pick the end date (or Apply to use a single day)."
            : draftDays
              ? `${formatRange(draft.from!, draft.to!)} · ${draftDays.toLocaleString()} ${draftDays === 1 ? "day" : "days"}`
              : "Pick a start date, then an end date."}
        </p>
        {error ? (
          <p role="alert" className="text-xs text-danger">
            {error}
          </p>
        ) : null}

        {showCompare ? (
          <Field label="Compare with">
            {(p) => (
              <Select {...p} value={filters.compareSetting} onChange={(e) => filters.setCompare(e.target.value as CompareSetting)}>
                {COMPARE_MODES.map((c) => (
                  <option key={c.value} value={c.value}>
                    {c.label}
                  </option>
                ))}
              </Select>
            )}
          </Field>
        ) : null}
        {previous ? (
          <p className="text-xs text-muted-foreground">
            Current: {formatRange(range.from, range.to)} · compared with {formatRange(previous.from, previous.to)}
          </p>
        ) : null}

        {/* Kept in view at the bottom of the picker, also when it has to scroll on a short screen. */}
        <div className="sticky bottom-0 -mx-4 -mb-4 flex flex-wrap items-center justify-end gap-2 border-t border-border bg-popover px-4 py-3">
          <Button
            type="button"
            variant="ghost"
            size="sm"
            className="mr-auto"
            onClick={() => {
              setError(null);
              setDraft({ from: null, to: null });
            }}
          >
            Clear
          </Button>
          <Button type="button" variant="secondary" size="sm" onClick={onDone}>
            Cancel
          </Button>
          <Button type="submit" size="sm" disabled={!draft.from}>
            Apply
          </Button>
        </div>
      </form>
    </div>
  );
}
