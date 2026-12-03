"use client";

import { ArrowDownRight, ArrowRight, ArrowUpRight, Info, Loader2, SlidersHorizontal } from "lucide-react";
import { useId, useState, type ReactNode } from "react";
import { Sparkline } from "@/components/charts/sparkline";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { Skeleton } from "@/components/ui/skeleton";
import type { MetricCapability, MetricDefinition, MetricSeries, MetricUnit } from "@/lib/api-types";
import { EM_DASH, formatCalendarDate, formatMetricValue, formatPercentChange, formatRange, formatSignedChange } from "@/lib/format";
import { cn } from "@/lib/utils";
import { CARD_LABELS, MAX_KPIS } from "./kpi-preferences";
import { isDailyMetric, lowerIsBetter, numericPoints, type CardState, type ComparisonInfo } from "./metric-state";

const compact = new Intl.NumberFormat(undefined, { notation: "compact", maximumFractionDigits: 1 });

/** Card value: large counts compact (12.9K, 3M); the full value is in the title. */
function cardValue(value: number, unit: MetricUnit): string {
  return unit === "COUNT" && Math.abs(value) >= 100_000 ? compact.format(value) : formatMetricValue(value, unit);
}

/** The comparison line of a card: change where allowed, otherwise the previous value, or why there is none. */
export function ComparisonLine({
  info,
  unit,
  code,
  platformName,
  history,
}: {
  info: ComparisonInfo;
  unit: MetricUnit;
  code: string;
  platformName: string;
  /** For a count recorded only from a later day than the previous period: since when, and when it can be compared. */
  history?: { line: string; full: string } | null;
}) {
  if (info.kind === "off") return null;
  if (history && (info.kind === "no-history" || info.kind === "unavailable")) {
    return <p className="text-xs text-muted-foreground" title={history.full}>{history.line}</p>;
  }
  const period = info.range ? formatRange(info.range.from, info.range.to) : "";
  if (info.kind === "change") {
    const zero = info.percent === null || info.percent === 0;
    const good = zero && info.absolute === 0 ? null : lowerIsBetter(code) ? info.absolute < 0 : info.absolute > 0;
    const Icon = info.absolute === 0 ? ArrowRight : info.absolute > 0 ? ArrowUpRight : ArrowDownRight;
    return (
      <p className="flex flex-wrap items-center gap-x-1.5 text-xs" title={`Compared with ${period}: ${formatMetricValue(info.previous, unit)}`}>
        <span className={cn("inline-flex items-center gap-0.5 font-semibold", good === true && "text-success", good === false && "text-danger", good === null && "text-muted-foreground")}>
          <Icon className="size-3" aria-hidden="true" />
          {info.percent === null ? formatSignedChange(info.absolute, unit) : formatPercentChange(info.percent)}
        </span>
        <span className="text-muted-foreground">
          {info.percent === null ? "vs 0 in the previous period" : `${formatSignedChange(info.absolute, unit)} vs previous`}
        </span>
      </p>
    );
  }
  if (info.kind === "previous-only") {
    return (
      <p
        className="text-xs text-muted-foreground"
        title={info.reason ?? `Both values as reported by ${platformName}; ${platformName}'s policy does not allow calculated changes.`}
      >
        Previous: <span className="font-medium text-foreground tabular-nums">{formatMetricValue(info.previous, unit)}</span>
        <span className="sr-only"> ({period})</span>
      </p>
    );
  }
  if (info.kind === "no-history") {
    return <p className="text-xs text-muted-foreground" title={`No stored data for ${period}.`}>No earlier data to compare</p>;
  }
  return <p className="text-xs text-muted-foreground" title={info.reason}>Nothing to compare in {period || "the previous period"}</p>;
}

/** The short line under a missing value: why it is missing, in the metric's own terms. */
function MissingLine({ state, platformName }: { state: Exclude<CardState, { kind: "loading" | "value" | "pending" | "per-day" }>; platformName: string }) {
  switch (state.kind) {
    case "awaiting":
      return (
        <span className="text-xs text-warning" title={state.reason ?? undefined}>
          {state.expectedBy
            ? `Waiting for ${platformName}'s first report · expected ${formatCalendarDate(state.expectedBy)}`
            : (state.reason ?? "Waiting for the first sync")}
        </span>
      );
    case "syncing":
      return (
        <span className="inline-flex items-center gap-1 text-xs text-muted-foreground">
          <Loader2 className="size-3 animate-spin" aria-hidden="true" /> Syncing from {platformName}
        </span>
      );
    case "failed":
      return (
        <span className="text-xs text-danger" title={state.reason ?? undefined}>
          Sync failed · retried automatically
        </span>
      );
    case "permission":
      return (
        <span className="text-xs text-muted-foreground" title={state.reason ?? undefined}>
          Permission required
        </span>
      );
    case "unsupported":
      return (
        <span className="text-xs text-muted-foreground" title={state.reason ?? undefined}>
          Not provided by {platformName}
        </span>
      );
    case "not-recorded":
      // A period before the dashboard started recording the count: from when it is recorded.
      return (
        <span className="text-xs text-muted-foreground">
          {state.since ? `Recorded from ${formatCalendarDate(state.since)}` : "Not recorded yet in this period"}
        </span>
      );
    default:
      // The reason on the card itself (e.g. "Stored history starts on Oct 4, 2026."), not only in a tooltip.
      return (
        <span className="text-xs text-muted-foreground" title={state.reason ?? undefined}>
          {state.kind === "no-data" && state.reason ? state.reason : "No data for this period"}
        </span>
      );
  }
}

/** The availability lines of a metric's info popover: how far it is stored and why a value may be missing. */
function availabilityNotes(capability: MetricCapability | undefined, state: CardState, daily: boolean, platformName: string): string[] {
  const notes: string[] = [];
  if (capability?.firstDate && capability.latestDate) {
    notes.push(
      daily
        ? `Stored from ${formatCalendarDate(capability.firstDate)} to ${formatCalendarDate(capability.latestDate)}, the newest day ${platformName} has released numbers for.`
        : `Recorded from ${formatCalendarDate(capability.firstDate)} to ${formatCalendarDate(capability.latestDate)}.`,
    );
  }
  if (state.kind === "pending") {
    notes.push(
      `${platformName} has not released this metric's numbers for the selected period yet. The value shown is ${formatCalendarDate(state.latestDay)}'s; the dashboard asks again every hour.`,
    );
  } else if (state.kind === "per-day") {
    notes.push(
      `${platformName} counts each person once per day, so the days of a period cannot be added into one total. The card shows the newest day of the period; the chart (Daily) shows every day.`,
    );
  } else if ("reason" in state && state.reason) {
    notes.push(state.reason);
  } else if (state.kind === "value" && state.noActivity) {
    notes.push(`${platformName} reported zero for this period.`);
  }
  return notes;
}

/** One metric card: value, comparison, a small trend (primary cards) or the reason a value is missing. */
function KpiCard({
  definition,
  capability,
  series,
  state,
  selected,
  primary,
  panelId,
  platformName,
  history,
  extra,
  onSelect,
}: {
  definition: MetricDefinition;
  capability: MetricCapability | undefined;
  series: MetricSeries | undefined;
  state: CardState;
  selected: boolean;
  primary: boolean;
  panelId: string;
  platformName: string;
  history?: { line: string; full: string } | null;
  /** One more line under the comparison (TikTok's engagement rate beside its engagement count). */
  extra?: ReactNode;
  onSelect: () => void;
}) {
  const points = numericPoints(series?.points);
  const notes = availabilityNotes(capability, state, isDailyMetric(definition), platformName);
  return (
    <div
      className={cn(
        "relative flex min-w-0 flex-col rounded-lg border bg-surface transition-colors",
        selected ? "border-primary ring-1 ring-primary" : "border-border hover:border-border-strong",
      )}
    >
      <button
        type="button"
        role="tab"
        aria-selected={selected}
        aria-controls={panelId}
        onClick={onSelect}
        className={cn("flex min-h-full flex-col gap-1 rounded-lg p-3 pr-9 text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/40", primary ? "min-h-32" : "min-h-24")}
      >
        <span className="truncate text-xs font-medium text-muted-foreground" title={CARD_LABELS[definition.code] ? definition.displayName : undefined}>
          {CARD_LABELS[definition.code] ?? definition.displayName}
        </span>
        {state.kind === "loading" ? (
          <Skeleton className="mt-1 h-7 w-24" />
        ) : state.kind === "value" ? (
          <>
            <span className={cn("font-semibold tabular-nums", primary ? "text-2xl" : "text-xl")} title={formatMetricValue(state.value, definition.unit)}>
              {cardValue(state.value, definition.unit)}
            </span>
            {state.noActivity ? <span className="text-xs text-muted-foreground">No activity in this period</span> : null}
            <ComparisonLine info={state.comparison} unit={definition.unit} code={definition.code} platformName={platformName} history={history} />
            {extra}
            {primary && points.length >= 2 ? (
              <span className="mt-auto pt-1">
                <Sparkline points={series?.points ?? []} height={28} />
              </span>
            ) : null}
          </>
        ) : state.kind === "pending" ? (
          <>
            <span className={cn("font-semibold tabular-nums text-muted-foreground", primary ? "text-2xl" : "text-xl")}>
              {state.latestValue === null ? EM_DASH : cardValue(state.latestValue, definition.unit)}
            </span>
            <span className="text-xs text-warning">Pending · numbers up to {formatCalendarDate(state.latestDay)}</span>
          </>
        ) : state.kind === "per-day" ? (
          <>
            <span className={cn("font-semibold tabular-nums", primary ? "text-2xl" : "text-xl")}>
              {state.value === null ? EM_DASH : cardValue(state.value, definition.unit)}
            </span>
            <span className="text-xs text-muted-foreground">
              {state.day ? `${formatCalendarDate(state.day)} · counted per day, not added up` : "Counted per day · choose Daily to see each day"}
            </span>
          </>
        ) : (
          <>
            <span className={cn("font-semibold text-muted-foreground", primary ? "text-2xl" : "text-xl")}>{EM_DASH}</span>
            <MissingLine state={state} platformName={platformName} />
          </>
        )}
      </button>
      <MetricInfo name={definition.displayName} description={definition.description} notes={definition.notes} availability={notes} />
    </div>
  );
}

/** A metric the platform does not report per account: shown with the reason instead of an empty value. */
function UnsupportedCard({
  name,
  reason,
  label,
  anchor,
  primary,
}: {
  name: string;
  reason: string;
  label?: string;
  /** Id of the section where the metric is shown instead (e.g. per video). */
  anchor?: string;
  primary: boolean;
}) {
  return (
    <div className={cn("relative flex min-w-0 flex-col gap-1 rounded-lg border border-dashed border-border bg-surface/60 p-3 pr-9", primary ? "min-h-32" : "min-h-24")}>
      <span className="truncate text-xs font-medium text-muted-foreground">{name}</span>
      <span className={cn("font-semibold text-muted-foreground", primary ? "text-2xl" : "text-xl")}>{EM_DASH}</span>
      <span className="text-xs text-muted-foreground">{label ?? "Not reported per channel"}</span>
      {anchor ? (
        <a href={`#${anchor}`} className="mt-auto text-xs font-medium text-primary hover:underline">
          See it per video
        </a>
      ) : null}
      <MetricInfo name={name} description={reason} notes={null} />
    </div>
  );
}

function MetricInfo({
  name,
  description,
  notes,
  availability = [],
}: {
  name: string;
  description: string;
  notes: string | null;
  availability?: string[];
}) {
  return (
    <Popover>
      <PopoverTrigger asChild>
        <button
          type="button"
          aria-label={`About ${name}`}
          className="absolute right-2 top-2 inline-flex size-6 items-center justify-center rounded-md text-subtle-foreground transition-colors hover:bg-muted hover:text-foreground"
        >
          <Info className="size-3.5" aria-hidden="true" />
        </button>
      </PopoverTrigger>
      <PopoverContent align="end" className="w-72 p-3 text-xs leading-relaxed">
        <p className="mb-1 font-semibold text-foreground">{name}</p>
        <p className="text-muted-foreground">{description}</p>
        {notes ? <p className="mt-2 text-muted-foreground">{notes}</p> : null}
        {availability.map((line) => (
          <p key={line} className="mt-2 border-t border-border pt-2 text-muted-foreground">
            {line}
          </p>
        ))}
      </PopoverContent>
    </Popover>
  );
}

/** "Customize" popover: which metrics the overview shows (kept per browser). */
export function KpiCustomizer({
  available,
  unsupported,
  selected,
  custom,
  groupLabels,
  onSave,
  onReset,
}: {
  available: MetricDefinition[];
  unsupported: { code: string; name: string; reason: string }[];
  selected: string[];
  custom: boolean;
  /** Row labels of the platform's recommended arrangement, if it has one. */
  groupLabels?: string[];
  onSave: (codes: string[]) => void;
  onReset: () => void;
}) {
  const [open, setOpen] = useState(false);
  const toggle = (code: string) =>
    onSave(selected.includes(code) ? selected.filter((c) => c !== code) : [...selected, code].slice(0, MAX_KPIS));
  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        <Button variant="secondary" size="sm">
          <SlidersHorizontal className="size-3.5" aria-hidden="true" /> Customize
        </Button>
      </PopoverTrigger>
      <PopoverContent align="end" collisionPadding={16} className="max-h-[var(--radix-popover-content-available-height)] w-72 overflow-y-auto p-3">
        <p className="mb-1 text-sm font-semibold">Overview metrics</p>
        <p className="mb-3 text-xs text-muted-foreground">
          Up to {MAX_KPIS}.{" "}
          {groupLabels && groupLabels.length > 0
            ? `Cards are arranged in rows (${groupLabels.join(", ")}); others go to a last row.`
            : "The first four are shown larger, with a trend."}
        </p>
        <ul className="flex flex-col gap-1.5">
          {available.map((d) => (
            <li key={d.code}>
              <label className="flex cursor-pointer items-center gap-2 text-[13px]">
                <Checkbox
                  checked={selected.includes(d.code)}
                  disabled={!selected.includes(d.code) && selected.length >= MAX_KPIS}
                  onCheckedChange={() => toggle(d.code)}
                />
                {CARD_LABELS[d.code] ?? d.displayName}
              </label>
            </li>
          ))}
          {unsupported.map((u) => (
            <li key={u.code}>
              <label className="flex cursor-pointer items-center gap-2 text-[13px]" title={u.reason}>
                <Checkbox checked={selected.includes(u.code)} onCheckedChange={() => toggle(u.code)} />
                <span>
                  {u.name} <span className="text-xs text-muted-foreground">(not reported per channel)</span>
                </span>
              </label>
            </li>
          ))}
        </ul>
        {custom ? (
          <Button variant="ghost" size="sm" className="mt-3" onClick={onReset}>
            Reset to recommended
          </Button>
        ) : null}
      </PopoverContent>
    </Popover>
  );
}

type GridCard =
  | {
      type: "metric";
      definition: MetricDefinition;
      capability: MetricCapability | undefined;
      series: MetricSeries | undefined;
      state: CardState;
      history?: { line: string; full: string } | null;
      extra?: ReactNode;
    }
  | { type: "unsupported"; code: string; name: string; reason: string; label?: string; anchor?: string };

const cardCode = (card: GridCard) => (card.type === "metric" ? card.definition.code : card.code);

/**
 * The performance overview: a responsive grid (no sideways scrolling) of the chosen metrics. Clicking a card charts
 * that metric. With groups (the platform's recommended arrangement) the cards are laid out in labelled rows, the first
 * row larger with a trend, and chosen cards outside every group in a last "More" row; without groups the first four
 * cards are the primary ones.
 */
export function KpiGrid({
  cards,
  groups,
  selectedCode,
  panelId,
  platformName,
  onSelect,
  primaryFirstRow = true,
}: {
  cards: GridCard[];
  groups?: { label: string; codes: string[] }[];
  selectedCode: string | null;
  panelId: string;
  platformName: string;
  onSelect: (code: string) => void;
  /** Whether the first row is the larger one with trends (false when another row above is the main one). */
  primaryFirstRow?: boolean;
}) {
  const headingPrefix = useId();
  const render = (card: GridCard, isPrimary: boolean) =>
    card.type === "metric" ? (
      <KpiCard
        key={card.definition.code}
        definition={card.definition}
        capability={card.capability}
        series={card.series}
        state={card.state}
        history={card.history}
        extra={card.extra}
        selected={card.definition.code === selectedCode}
        primary={isPrimary}
        panelId={panelId}
        platformName={platformName}
        onSelect={() => onSelect(card.definition.code)}
      />
    ) : (
      <UnsupportedCard key={card.code} name={card.name} reason={card.reason} label={card.label} anchor={card.anchor} primary={isPrimary} />
    );

  if (groups && groups.length > 0) {
    const byCode = new Map(cards.map((c) => [cardCode(c), c]));
    const rows = groups
      .map((g) => ({ label: g.label, cards: g.codes.map((code) => byCode.get(code)).filter((c): c is GridCard => !!c) }))
      .filter((row) => row.cards.length > 0);
    const placed = new Set(rows.flatMap((row) => row.cards.map(cardCode)));
    const rest = cards.filter((c) => !placed.has(cardCode(c)));
    if (rest.length > 0) rows.push({ label: "More", cards: rest });
    return (
      <div className="flex flex-col gap-4">
        {rows.map((row, index) => {
          const headingId = `${headingPrefix}-${index}`;
          return (
            <div key={row.label} className="flex flex-col gap-2">
              <h3 id={headingId} className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                {row.label}
              </h3>
              <div
                role="tablist"
                aria-labelledby={headingId}
                className={cn("grid gap-3 xl:grid-cols-4", index === 0 && primaryFirstRow ? "grid-cols-1 min-[420px]:grid-cols-2" : "grid-cols-2")}
              >
                {row.cards.map((c) => render(c, index === 0 && primaryFirstRow))}
              </div>
            </div>
          );
        })}
      </div>
    );
  }

  const primary = cards.slice(0, 4);
  const secondary = cards.slice(4);
  return (
    <div role="tablist" aria-label="Metrics" className="flex flex-col gap-3">
      <div className="grid grid-cols-1 gap-3 min-[420px]:grid-cols-2 xl:grid-cols-4">{primary.map((c) => render(c, true))}</div>
      {secondary.length > 0 ? (
        <div className="grid grid-cols-2 gap-3 md:grid-cols-3 xl:grid-cols-5">{secondary.map((c) => render(c, false))}</div>
      ) : null}
    </div>
  );
}
