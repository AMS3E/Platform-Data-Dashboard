"use client";

import { ChevronLeft, ChevronRight } from "lucide-react";
import { useEffect, useMemo, useRef, useState, type KeyboardEvent } from "react";
import {
  addDays,
  daysInMonth,
  parseDate,
  shiftMonths,
  startOfMonth,
  weekdayIndex,
} from "@/lib/date-range";
import { cn } from "@/lib/utils";

export interface DraftRange {
  from: string | null;
  to: string | null;
}

const WEEKDAYS = ["Mo", "Tu", "We", "Th", "Fr", "Sa", "Su"];
const monthName = new Intl.DateTimeFormat(undefined, { month: "long", timeZone: "UTC" });
const monthYear = new Intl.DateTimeFormat(undefined, { month: "long", year: "numeric", timeZone: "UTC" });
const dayLabel = new Intl.DateTimeFormat(undefined, { weekday: "long", month: "long", day: "numeric", year: "numeric", timeZone: "UTC" });

function utc(value: string): Date {
  return new Date(`${value}T00:00:00Z`);
}

function clamp(value: string, min: string, max: string): string {
  return value < min ? min : value > max ? max : value;
}

/** The days of one month, padded to whole weeks starting on Monday (null = a day of another month). */
function monthCells(month: string): (string | null)[] {
  const { y, m } = parseDate(month);
  const lead = weekdayIndex(month);
  const cells: (string | null)[] = Array.from({ length: lead }, () => null);
  for (let d = 1; d <= daysInMonth(y, m); d++) {
    cells.push(`${month.slice(0, 8)}${String(d).padStart(2, "0")}`);
  }
  while (cells.length % 7 !== 0) cells.push(null);
  return cells;
}

function weeks(cells: (string | null)[]): (string | null)[][] {
  const result: (string | null)[][] = [];
  for (let i = 0; i < cells.length; i += 7) result.push(cells.slice(i, i + 7));
  return result;
}

/**
 * Range calendar: one or two months (two side by side from the `sm` breakpoint), month and year navigation, and
 * keyboard support (arrows move by day and week, Page Up/Down by month, Home/End to the week's start/end, Enter or
 * Space picks). The first pick sets the start, the second the end; picking a day before the start starts over, so
 * the end can never precede the start. Days outside [min, max] cannot be picked.
 */
export function RangeCalendar({
  value,
  onChange,
  min,
  max,
}: {
  value: DraftRange;
  onChange: (value: DraftRange) => void;
  min: string;
  max: string;
}) {
  // The left month shown; the right month is the next one.
  const [view, setView] = useState(() => {
    const anchor = value.to ?? value.from ?? max;
    const left = startOfMonth(shiftMonths(anchor, -1));
    return left < startOfMonth(min) ? startOfMonth(min) : left;
  });
  const [focused, setFocused] = useState<string>(() => clamp(value.to ?? value.from ?? max, min, max));
  const [hovered, setHovered] = useState<string | null>(null);
  const grid = useRef<HTMLDivElement>(null);
  const moveFocus = useRef(false);

  const months = useMemo(() => [view, shiftMonths(view, 1)], [view]);
  const years = useMemo(() => {
    const first = Number(min.slice(0, 4));
    const last = Number(max.slice(0, 4));
    return Array.from({ length: last - first + 1 }, (_, i) => last - i);
  }, [min, max]);

  // Dates typed into the start/end fields bring their month into view (adjusted while rendering, as React
  // recommends for state that follows a prop).
  const target = value.to ?? value.from;
  const [followed, setFollowed] = useState(target);
  if (target !== followed) {
    setFollowed(target);
    if (target && !(target >= view && target < shiftMonths(view, 2))) {
      const left = startOfMonth(value.to ? shiftMonths(target, -1) : target);
      setView(left < startOfMonth(min) ? startOfMonth(min) : left);
    }
  }

  useEffect(() => {
    if (!moveFocus.current) return;
    moveFocus.current = false;
    grid.current?.querySelector<HTMLButtonElement>(`[data-day="${focused}"]`)?.focus();
  }, [focused, view]);

  // While choosing the end, the hovered day previews the range.
  const selecting = value.from !== null && value.to === null;
  const rangeEnd = selecting && hovered && hovered >= value.from! ? hovered : value.to;

  function pick(day: string) {
    if (day < min || day > max) return;
    if (!selecting || day < value.from!) {
      onChange({ from: day, to: null });
    } else {
      onChange({ from: value.from, to: day });
    }
    setFocused(day);
  }

  function showMonth(month: string) {
    const next = startOfMonth(month);
    const lowest = startOfMonth(min);
    const highest = startOfMonth(shiftMonths(startOfMonth(max), -1));
    setView(next < lowest ? lowest : next > highest && highest >= lowest ? highest : next);
  }

  function focusDay(day: string) {
    const next = clamp(day, min, max);
    moveFocus.current = true;
    setFocused(next);
    if (next < view || next >= shiftMonths(view, 2)) {
      showMonth(next >= shiftMonths(view, 2) ? shiftMonths(startOfMonth(next), -1) : next);
    }
  }

  function onKeyDown(event: KeyboardEvent<HTMLDivElement>) {
    const moves: Record<string, () => string> = {
      ArrowLeft: () => addDays(focused, -1),
      ArrowRight: () => addDays(focused, 1),
      ArrowUp: () => addDays(focused, -7),
      ArrowDown: () => addDays(focused, 7),
      PageUp: () => shiftMonths(focused, event.shiftKey ? -12 : -1),
      PageDown: () => shiftMonths(focused, event.shiftKey ? 12 : 1),
      Home: () => addDays(focused, -weekdayIndex(focused)),
      End: () => addDays(focused, 6 - weekdayIndex(focused)),
    };
    const move = moves[event.key];
    if (move) {
      event.preventDefault();
      focusDay(move());
    }
  }

  const canGoBack = view > startOfMonth(min);
  const canGoForward = shiftMonths(view, 1) < startOfMonth(max);

  return (
    <div className="flex flex-col gap-3">
      <div className="flex items-center gap-2">
        <button
          type="button"
          onClick={() => showMonth(shiftMonths(view, -1))}
          disabled={!canGoBack}
          aria-label="Previous month"
          className="inline-flex size-8 items-center justify-center rounded-md border border-border text-muted-foreground transition-colors hover:bg-muted hover:text-foreground disabled:opacity-40"
        >
          <ChevronLeft className="size-4" aria-hidden="true" />
        </button>
        <select
          aria-label="Month"
          value={Number(view.slice(5, 7))}
          onChange={(e) => showMonth(`${view.slice(0, 4)}-${String(e.target.value).padStart(2, "0")}-01`)}
          className="h-8 rounded-md border border-border bg-surface px-2 text-[13px] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/25"
        >
          {Array.from({ length: 12 }, (_, i) => (
            <option key={i} value={i + 1}>
              {monthName.format(utc(`2026-${String(i + 1).padStart(2, "0")}-01`))}
            </option>
          ))}
        </select>
        <select
          aria-label="Year"
          value={Number(view.slice(0, 4))}
          onChange={(e) => showMonth(`${e.target.value}-${view.slice(5, 7)}-01`)}
          className="h-8 rounded-md border border-border bg-surface px-2 text-[13px] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/25"
        >
          {years.map((y) => (
            <option key={y} value={y}>
              {y}
            </option>
          ))}
        </select>
        <button
          type="button"
          onClick={() => showMonth(shiftMonths(view, 1))}
          disabled={!canGoForward}
          aria-label="Next month"
          className="ml-auto inline-flex size-8 items-center justify-center rounded-md border border-border text-muted-foreground transition-colors hover:bg-muted hover:text-foreground disabled:opacity-40"
        >
          <ChevronRight className="size-4" aria-hidden="true" />
        </button>
      </div>

      <div ref={grid} className="grid gap-4 sm:grid-cols-2" onKeyDown={onKeyDown} onMouseLeave={() => setHovered(null)}>
        {months.map((month, index) => (
          <div key={month} className={cn(index === 1 && "hidden sm:block")}>
            <p className="mb-2 text-center text-[13px] font-medium" aria-hidden="true">
              {monthYear.format(utc(month))}
            </p>
            <div role="grid" aria-label={monthYear.format(utc(month))} className="grid grid-cols-7 gap-y-0.5">
              <div role="row" className="contents">
                {WEEKDAYS.map((w) => (
                  <span key={w} role="columnheader" className="pb-1 text-center text-[11px] font-medium text-subtle-foreground">
                    {w}
                  </span>
                ))}
              </div>
              {weeks(monthCells(month)).map((week, w) => (
                <div key={w} role="row" className="contents">
                {week.map((day, i) => {
                if (!day) return <span key={`pad-${w}-${i}`} role="gridcell" aria-hidden="true" />;
                const disabled = day < min || day > max;
                const isStart = day === value.from;
                const isEnd = day === rangeEnd;
                const inside = value.from !== null && rangeEnd !== null && day > value.from && day < rangeEnd;
                const selected = isStart || isEnd;
                return (
                  <span key={day} role="gridcell" className={cn("relative", (inside || (isStart && rangeEnd && rangeEnd !== day) || (isEnd && value.from !== day)) && "bg-primary-soft", isStart && "rounded-l-md", isEnd && "rounded-r-md")}>
                    <button
                      type="button"
                      data-day={day}
                      tabIndex={day === focused ? 0 : -1}
                      disabled={disabled}
                      aria-pressed={selected}
                      aria-label={`${dayLabel.format(utc(day))}${isStart ? ", start date" : ""}${isEnd ? ", end date" : ""}${day === max ? ", today" : ""}`}
                      onClick={() => pick(day)}
                      onMouseEnter={() => setHovered(day)}
                      onFocus={() => setFocused(day)}
                      className={cn(
                        "flex h-8 w-full items-center justify-center rounded-md text-[13px] tabular-nums transition-colors",
                        "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/50",
                        disabled && "cursor-not-allowed text-subtle-foreground/50",
                        !disabled && !selected && "hover:bg-muted",
                        inside && "text-primary",
                        selected && "bg-primary font-semibold text-primary-foreground",
                        day === max && !selected && "font-semibold underline decoration-dotted underline-offset-4",
                      )}
                    >
                      {Number(day.slice(8))}
                    </button>
                  </span>
                );
                })}
                </div>
              ))}
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
