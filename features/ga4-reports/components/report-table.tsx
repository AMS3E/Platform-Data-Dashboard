"use client";

import { useEffect, useId, useRef, useState, type FormEvent } from "react";
import { ArrowDown, ArrowUp, ArrowUpDown, ChevronLeft, ChevronRight, Download, Search, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { Select } from "@/components/ui/form-controls";
import { Input } from "@/components/ui/input";
import { SegmentedControl } from "@/components/ui/segmented-control";
import { BlockSkeleton, EmptyState, ErrorState } from "@/components/ui/states";
import { customRangeApplied } from "@/features/filters/date-range-slice";
import { useLocalToday } from "@/hooks/use-local-today";
import type { Account } from "@/lib/api-types";
import { addDays, type DateRange } from "@/lib/date-range";
import { formatCalendarDate, formatInteger, formatRange } from "@/lib/format";
import { errorMessage } from "@/lib/problem";
import { awaiting } from "@/lib/query-state";
import { downloadXlsx } from "@/lib/xlsx";
import { cn } from "@/lib/utils";
import { useAppDispatch } from "@/store/hooks";
import { ga4ReportsApi, useGetGa4ReportsQuery } from "../api/ga4-reports-api";
import { downloadCsv, fileSlug, ga4ReportCsv, ga4ReportSheets } from "../export";
import { formatGa4Value, ga4Label } from "../format";
import { apiMetrics, type Ga4DimensionSpec, type Ga4MetricSpec, type Ga4TableSpec } from "../report-specs";
import type { Ga4Catalog, Ga4ReportFilter, Ga4ReportQuery, Ga4ReportResult } from "../types";
import { change, isoDay, metricColumns, specType, specValue } from "../values";
import { Ga4Change } from "./change";
import { QualityNotes } from "./quality-notes";

/** Rows per page at first (the largest values of the sorted column first). */
export const REPORT_ROWS = 25;
/** How long after the last key a search applies (Enter applies it at once). */
const SEARCH_DELAY_MS = 500;
/** What "Rows per page" offers (owner's choice, 2026-12-02). */
const ROWS_PER_PAGE = [10, 25, 50, 100, 250] as const;
/** Rows an export holds at most (the Data API's largest page). */
const EXPORT_ROWS = 10_000;
/** Drill-down levels (each one is a filter; a report takes at most ten). */
const MAX_DRILL = 5;

/** Dimensions Google Analytics may withhold below privacy thresholds. */
const THRESHOLDED = new Set(["userAgeBracket", "userGender", "brandingInterest", "audienceName", "audienceId"]);

/** Breakdowns every report offers after its own ones: where users were, their device and how they came. */
export const MORE_BREAKDOWNS: Ga4DimensionSpec[] = [
  { apiName: "country", label: "Country" },
  { apiName: "city", label: "City" },
  { apiName: "language", label: "Language" },
  { apiName: "deviceCategory", label: "Device category" },
  { apiName: "browser", label: "Browser" },
  { apiName: "sessionDefaultChannelGroup", label: "Session channel group" },
  { apiName: "sessionSourceMedium", label: "Session source / medium" },
  { apiName: "newVsReturning", label: "New / returning" },
];

/**
 * Page reports: a search in page titles also looks in page paths, so an id in the address (/detail/1339609) finds
 * its page, and a search in page paths also looks in the titles.
 */
const PAGE_TITLES = new Set(["unifiedScreenName", "pageTitle", "unifiedScreenClass"]);
const PAGE_PATHS = new Set(["unifiedPagePathScreen", "pagePath", "pagePathPlusQueryString"]);
function searchAlso(dimension: string): string[] | null {
  if (PAGE_TITLES.has(dimension)) return ["unifiedPagePathScreen"];
  if (PAGE_PATHS.has(dimension)) return ["unifiedScreenName"];
  return null;
}
const isPageDimension = (dimension: string) => PAGE_TITLES.has(dimension) || PAGE_PATHS.has(dimension);
/** An id or a path ("1339609", "/detail/1339609"): no letters, the way an address names a page. */
const looksLikePath = (text: string) => text.startsWith("/") || /^[\d/_.-]+$/.test(text);
/** The page path breakdown a search for an id or a path is shown by, as Google Analytics lists such pages. */
const PATH_BREAKDOWN = "unifiedPagePathScreen";

/** How far back an empty search looks for the searched text (the "Last 2 years" preset). */
const LOOK_BACK_DAYS = 730;

/**
 * A search with nothing in the period: on which days did Google Analytics record it? A new article has views only
 * today (the date presets end yesterday, as Google Analytics' own do) and an old one only before the period, so the
 * search looks from two years ago up to today and offers those days.
 */
function SearchElsewhere({
  account,
  range,
  filters,
  metric,
  title,
}: {
  account: Account;
  range: DateRange;
  /** The table's filters, the search among them. */
  filters: Ga4ReportFilter[];
  metric: Ga4MetricSpec;
  title: string;
}) {
  const dispatch = useAppDispatch();
  const today = useLocalToday(account.reportingTimezone ?? "UTC");
  const from = [range.from, addDays(today, -LOOK_BACK_DAYS)].sort()[0]!;
  const day = (desc: boolean): Ga4ReportQuery => ({
    dimensions: ["date"],
    metrics: [metric.apiName!],
    from,
    to: today,
    filters,
    orderBy: "date",
    desc,
    limit: 1,
  });
  // The newest and the oldest day with data; their totals are the whole two years.
  const query = useGetGa4ReportsQuery({ accountId: account.id, reports: [day(true), day(false)] });
  const [newest, oldest] = query.currentData ?? [];
  const last = newest?.current.rows[0]?.dimensionValues[0];
  const first = oldest?.current.rows[0]?.dimensionValues[0];
  const ignoringCase = "Search looks for the text anywhere in the value, ignoring case.";

  if (awaiting(query) || (!query.currentData && !query.isError)) {
    return <EmptyState compact title={title} description="Looking for it on other days…" />;
  }
  if (!last || !first) {
    return (
      <EmptyState
        compact
        title={title}
        description={query.isError ? ignoringCase : `Google Analytics has nothing for it since ${formatCalendarDate(from)} either. ${ignoringCase}`}
      />
    );
  }
  const to = isoDay(last);
  const since = isoDay(first);
  // Days inside the period on screen would be no help (Google answered the two questions differently).
  if (since >= range.from && to <= range.to) return <EmptyState compact title={title} description={ignoringCase} />;
  const total = newest?.current.totals[0] ?? null;
  const todayNote = to === today ? " (today)" : "";
  const when = since === to ? `on ${formatCalendarDate(to)}${todayNote}` : `from ${formatCalendarDate(since)} to ${formatCalendarDate(to)}${todayNote}`;
  const newOnly = since === today;
  return (
    <EmptyState
      compact
      title={title}
      description={
        <>
          Google Analytics has {total !== null ? `${formatInteger(total)} ${metric.label.toLowerCase()}` : "data"} for it {when}, outside{" "}
          {formatRange(range.from, range.to)}.
          {newOnly ? " It is new: the date presets end yesterday, as in Google Analytics." : ""}
        </>
      }
      action={
        <Button variant="secondary" size="sm" onClick={() => dispatch(customRangeApplied({ from: since, to }))}>
          Show {formatRange(since, to)}
        </Button>
      }
    />
  );
}

/**
 * Under the table: which rows are shown, "Rows per page" and previous / next. Shown whenever there are rows, also
 * when a search finds a single page, so the number of rows can always be chosen.
 */
function ReportPager({
  label,
  page,
  rowsPerPage,
  totalRows,
  onPage,
  onRowsPerPage,
}: {
  label: string;
  page: number;
  rowsPerPage: number;
  totalRows: number;
  onPage: (page: number) => void;
  onRowsPerPage: (rows: number) => void;
}) {
  const id = useId();
  const pages = Math.max(1, Math.ceil(totalRows / rowsPerPage));
  const first = totalRows === 0 ? 0 : page * rowsPerPage + 1;
  const last = Math.min(totalRows, (page + 1) * rowsPerPage);
  return (
    <nav aria-label={label} className="flex flex-wrap items-center gap-x-4 gap-y-2 text-[13px] text-muted-foreground">
      <span className="tabular-nums">
        {formatInteger(first)}–{formatInteger(last)} of {formatInteger(totalRows)}
      </span>
      <span className="flex items-center gap-2">
        <label htmlFor={id}>Rows per page</label>
        <Select id={id} value={rowsPerPage} onChange={(e) => onRowsPerPage(Number(e.target.value))} className="h-7 w-20 text-[13px]">
          {ROWS_PER_PAGE.map((n) => (
            <option key={n} value={n}>
              {n}
            </option>
          ))}
        </Select>
      </span>
      <span className="ml-auto flex items-center gap-1.5">
        <span className="tabular-nums">
          Page {formatInteger(page + 1)} of {formatInteger(pages)}
        </span>
        <Button variant="outline" size="icon-xs" disabled={page === 0} onClick={() => onPage(page - 1)} aria-label="Previous page">
          <ChevronLeft className="h-4 w-4" aria-hidden="true" />
        </Button>
        <Button variant="outline" size="icon-xs" disabled={page + 1 >= pages} onClick={() => onPage(page + 1)} aria-label="Next page">
          <ChevronRight className="h-4 w-4" aria-hidden="true" />
        </Button>
      </span>
    </nav>
  );
}

export interface Ga4BreakdownGroup {
  label: string;
  options: Ga4DimensionSpec[];
}

interface DrillFilter {
  field: string;
  label: string;
  value: string;
}

interface Sort {
  field: string;
  desc: boolean;
}

/** The report's own dimensions, the common ones and the property's custom dimensions, without repeats. */
function breakdownGroups(spec: Ga4TableSpec, catalog: Ga4Catalog | undefined): Ga4BreakdownGroup[] {
  const seen = new Set(spec.dimensions.map((x) => x.apiName));
  const groups: Ga4BreakdownGroup[] = [{ label: "This report", options: spec.dimensions }];
  if (spec.moreBreakdowns !== false) {
    const more = MORE_BREAKDOWNS.filter((x) => !seen.has(x.apiName));
    more.forEach((x) => seen.add(x.apiName));
    if (more.length) groups.push({ label: "More breakdowns", options: more });
    const custom = (catalog?.dimensions ?? [])
      .filter((f) => f.custom && !seen.has(f.apiName))
      .map((f) => ({ apiName: f.apiName, label: f.uiName }));
    if (custom.length) groups.push({ label: "Custom dimensions", options: custom });
  }
  return groups;
}

function Cell({
  spec,
  result,
  values,
  previousValues,
  comparing,
  view,
}: {
  spec: Ga4MetricSpec;
  result: Ga4ReportResult;
  values: readonly (number | null)[] | undefined;
  previousValues: readonly (number | null)[] | undefined;
  comparing: boolean;
  view: "change" | "previous";
}) {
  const columns = metricColumns(result);
  const now = specValue(spec, values, columns);
  const then = specValue(spec, previousValues, columns);
  const format = (v: number | null) => formatGa4Value(v, specType(spec, result), spec.apiName ?? spec.id, result.currencyCode);
  return (
    <td className="px-3 py-2 text-right align-top tabular-nums">
      <span className="block text-foreground">{format(now)}</span>
      {comparing ? (
        view === "change" ? (
          <Ga4Change value={change(now, then)} className="justify-end" />
        ) : (
          <span className="block text-xs text-muted-foreground">
            <span className="sr-only">comparison period: </span>
            {format(then)}
          </span>
        )
      ) : null}
    </td>
  );
}

function SortHeader({
  label,
  field,
  sort,
  onSort,
  align,
}: {
  label: string;
  field: string;
  sort: Sort;
  onSort: (field: string) => void;
  align: "left" | "right";
}) {
  const active = sort.field === field;
  const Icon = !active ? ArrowUpDown : sort.desc ? ArrowDown : ArrowUp;
  return (
    <th
      scope="col"
      aria-sort={active ? (sort.desc ? "descending" : "ascending") : "none"}
      className={cn("py-2 font-medium", align === "left" ? "sticky left-0 z-10 bg-card pr-3 text-left" : "px-3 text-right normal-case tracking-normal")}
    >
      <button
        type="button"
        onClick={() => onSort(field)}
        className={cn("inline-flex items-center gap-1 rounded hover:text-foreground", align === "right" && "flex-row-reverse text-right", active && "text-foreground")}
      >
        {label}
        <Icon className={cn("h-3 w-3 shrink-0", !active && "opacity-40")} aria-hidden="true" />
      </button>
    </th>
  );
}

/**
 * A GA4 report as a table, read live from the Data API: one breakdown at a time (the report's own dimensions, common
 * ones and custom dimensions), its metrics as columns with the period's totals first and, with a comparison, every
 * value's change or comparison-period value. Search, sort by any column, pages of 25 rows, drill-down (a row becomes
 * a filter and the table breaks it down by the next dimension) and Excel or CSV export of up to 10,000 rows.
 */
export function Ga4ReportTable({
  account,
  spec,
  range,
  previous,
  catalog,
  breakdowns,
}: {
  account: Account;
  spec: Ga4TableSpec;
  range: DateRange;
  previous: DateRange | null;
  catalog: Ga4Catalog | undefined;
  /** Replaces the breakdown list (the custom report offers every dimension of the property). */
  breakdowns?: Ga4BreakdownGroup[];
}) {
  const selectId = useId();
  const headingId = useId();
  const searchId = useId();
  const drillHelpId = useId();
  const [dimension, setDimension] = useState(spec.dimensions[0]!.apiName);
  const [drill, setDrill] = useState<DrillFilter[]>([]);
  const [searchText, setSearchText] = useState("");
  const [search, setSearch] = useState("");
  const [chosenSort, setChosenSort] = useState<Sort | null>(null);
  const [page, setPage] = useState(0);
  const [rowsPerPage, setRowsPerPage] = useState<number>(REPORT_ROWS);
  // The pending search while typing (applied a moment after the last key).
  const typingTimer = useRef<number | undefined>(undefined);
  useEffect(() => {
    const timer = typingTimer;
    return () => window.clearTimeout(timer.current);
  }, []);
  const [view, setView] = useState<"change" | "previous">("change");
  const [exporting, setExporting] = useState<"xlsx" | "csv" | null>(null);
  const [exportError, setExportError] = useState<string | null>(null);
  const [fetchAll] = ga4ReportsApi.useLazyGetGa4ReportsQuery();

  const groups = (breakdowns ?? breakdownGroups(spec, catalog)).map((g) => ({
    ...g,
    options: g.options.filter((o) => o.apiName === dimension || !drill.some((f) => f.field === o.apiName)),
  }));
  const options = groups.flatMap((g) => g.options);
  const dimensionLabel = options.find((x) => x.apiName === dimension)?.label ?? dimension;
  // Drill-down breaks a value down by the report's own next dimension, else by a common one (country, device…).
  const offered = new Map(options.map((o) => [o.apiName, o]));
  const nextBreakdown =
    drill.length < MAX_DRILL
      ? [...spec.dimensions, ...MORE_BREAKDOWNS, ...options]
          .map((o) => offered.get(o.apiName))
          .find((o): o is Ga4DimensionSpec => o !== undefined && o.apiName !== dimension)
      : undefined;

  const alsoSearched = searchAlso(dimension);
  // "page title or path", "page path or title", or the breakdown's own name.
  const searchedText = alsoSearched
    ? PAGE_TITLES.has(dimension)
      ? "page title or path"
      : "page path or title"
    : dimensionLabel.toLowerCase();
  const specFilters = spec.filters ? (catalog ? spec.filters(catalog) : undefined) : undefined;
  const waitingForCatalog = Boolean(spec.filters) && !catalog;
  const notApplicable = Boolean(spec.filters) && catalog !== undefined && specFilters === null;
  const names = apiMetrics(spec.metrics);
  // The table's first metric that Google Analytics reports (Views in Pages and screens): an empty search says how
  // much of it the searched text had on other days.
  const searchMetric = spec.metrics.find((m) => m.apiName);
  const sortable = new Set([dimension, ...spec.metrics.flatMap((m) => (m.apiName ? [m.apiName] : []))]);
  const sort: Sort =
    chosenSort && sortable.has(chosenSort.field) ? chosenSort : { field: spec.metrics.find((m) => m.apiName)?.apiName ?? names[0]!, desc: true };

  const filters: Ga4ReportFilter[] = [
    ...(specFilters ?? []),
    ...drill.map((f) => ({ field: f.field, operator: "EXACT" as const, values: [f.value] })),
    ...(search
      ? [{ field: dimension, operator: "CONTAINS" as const, values: [search], ...(alsoSearched ? { alsoFields: alsoSearched } : {}) }]
      : []),
  ];
  const base: Ga4ReportQuery = {
    dimensions: [dimension],
    metrics: names,
    from: range.from,
    to: range.to,
    ...(previous ? { compareFrom: previous.from, compareTo: previous.to } : {}),
    ...(filters.length ? { filters } : {}),
    orderBy: sort.field,
    desc: sort.desc,
  };
  const query = useGetGa4ReportsQuery(
    { accountId: account.id, reports: [{ ...base, limit: rowsPerPage, ...(page > 0 ? { offset: page * rowsPerPage } : {}) }] },
    { skip: waitingForCatalog || notApplicable || names.length === 0 },
  );
  const result = query.currentData?.[0];
  const loading = waitingForCatalog || awaiting(query) || (!result && !query.isError && !notApplicable);
  const comparing = Boolean(previous && result?.previous);
  const previousByValue = new Map((result?.previous?.rows ?? []).map((r) => [r.dimensionValues.join("\u0000"), r.metricValues]));
  const sortLabel =
    sort.field === dimension ? dimensionLabel.toLowerCase() : (spec.metrics.find((m) => m.apiName === sort.field)?.label ?? sort.field).toLowerCase();
  const filterLabels = [
    ...drill.map((f) => `${f.label} = ${ga4Label(f.field, f.value)}`),
    ...(search ? [`${alsoSearched ? searchedText.charAt(0).toUpperCase() + searchedText.slice(1) : dimensionLabel} contains "${search}"`] : []),
  ];

  const reset = () => {
    setPage(0);
    setExportError(null);
  };
  const changeDimension = (next: string) => {
    setDimension(next);
    // Page titles and paths are searched together, so a search stays when switching between them.
    if (!(isPageDimension(dimension) && isPageDimension(next))) {
      window.clearTimeout(typingTimer.current);
      setSearch("");
      setSearchText("");
    }
    setChosenSort(null);
    reset();
  };
  const drillInto = (value: string) => {
    if (!nextBreakdown) return;
    setDrill((d) => [...d, { field: dimension, label: dimensionLabel, value }]);
    changeDimension(nextBreakdown.apiName);
  };
  const removeDrill = (index: number) => {
    const removed = drill[index]!;
    setDrill((d) => d.slice(0, index));
    changeDimension(removed.field);
  };
  const onSort = (field: string) => {
    setChosenSort((s) => (s && s.field === field ? { field, desc: !s.desc } : { field, desc: field !== dimension }));
    reset();
  };
  const applySearch = (text: string) => {
    window.clearTimeout(typingTimer.current);
    setSearch(text);
    // An id or a path is part of page addresses: show each address that has it (/detail/1339609,
    // /news/central/1339609…) instead of the titles they share.
    if (text && PAGE_TITLES.has(dimension) && looksLikePath(text) && offered.has(PATH_BREAKDOWN)) {
      setDimension(PATH_BREAKDOWN);
      setChosenSort(null);
    }
    reset();
  };
  // The search applies while typing, a moment after the last key, as in Google Analytics; Enter applies it at once.
  const onSearchTextChange = (value: string) => {
    setSearchText(value);
    window.clearTimeout(typingTimer.current);
    typingTimer.current = window.setTimeout(() => applySearch(value.trim()), SEARCH_DELAY_MS);
  };
  const onSearch = (e: FormEvent) => {
    e.preventDefault();
    applySearch(searchText.trim());
  };

  async function exportAs(kind: "xlsx" | "csv") {
    setExporting(kind);
    setExportError(null);
    try {
      const all = await fetchAll({ accountId: account.id, reports: [{ ...base, limit: EXPORT_ROWS }] }, true).unwrap();
      const report = all[0]!;
      const data = {
        property: account.displayName,
        title: spec.title,
        dimension,
        dimensionLabel,
        metrics: spec.metrics,
        result: report,
        range,
        previous,
        filters: filterLabels,
        rowCount: report.current.rowCount,
      };
      const name = `${fileSlug(account.displayName)}-${fileSlug(spec.title)}-${fileSlug(dimensionLabel)}-${range.from}-to-${range.to}`;
      if (kind === "xlsx") downloadXlsx(`${name}.xlsx`, ga4ReportSheets(data));
      else downloadCsv(`${name}.csv`, ga4ReportCsv(data));
    } catch (e) {
      setExportError(errorMessage(e as never));
    } finally {
      setExporting(null);
    }
  }

  const totalRows = result?.current.rowCount ?? 0;

  return (
    <Card role="region" aria-labelledby={headingId} className="flex min-w-0 flex-col gap-3 p-4">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div className="min-w-0 space-y-0.5">
          <h3 id={headingId} className="text-sm font-semibold text-foreground">
            {spec.title}
          </h3>
          <p className="text-[13px] text-muted-foreground">{spec.description}</p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {options.length > 1 ? (
            <>
              <label htmlFor={selectId} className="text-xs font-medium text-muted-foreground">
                Breakdown
              </label>
              <Select id={selectId} value={dimension} onChange={(e) => changeDimension(e.target.value)} className="h-8 w-auto max-w-full">
                {groups
                  .filter((g) => g.options.length)
                  .map((g) => (
                    <optgroup key={g.label} label={g.label}>
                      {g.options.map((x) => (
                        <option key={x.apiName} value={x.apiName}>
                          {x.label}
                        </option>
                      ))}
                    </optgroup>
                  ))}
              </Select>
            </>
          ) : null}
          {!notApplicable ? (
            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <Button variant="secondary" size="sm" loading={exporting !== null} disabled={!result}>
                  <Download className="h-3.5 w-3.5" aria-hidden="true" /> Export
                </Button>
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end" aria-label={`Export ${spec.title}`}>
                <DropdownMenuItem onSelect={() => void exportAs("xlsx")}>Excel (.xlsx)</DropdownMenuItem>
                <DropdownMenuItem onSelect={() => void exportAs("csv")}>CSV</DropdownMenuItem>
              </DropdownMenuContent>
            </DropdownMenu>
          ) : null}
        </div>
      </div>

      {!notApplicable ? (
        <div className="flex flex-wrap items-center justify-between gap-2">
          <form role="search" onSubmit={onSearch} className="flex min-w-0 flex-1 items-center gap-2 sm:max-w-sm">
            <label htmlFor={searchId} className="sr-only">
              Search {searchedText}
            </label>
            <div className="relative min-w-0 flex-1">
              <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-subtle-foreground" aria-hidden="true" />
              <Input
                id={searchId}
                type="search"
                value={searchText}
                onChange={(e) => onSearchTextChange(e.target.value)}
                placeholder={`Search ${searchedText}`}
                className="h-8 pl-8"
              />
            </div>
            {search ? (
              <Button
                type="button"
                variant="ghost"
                size="sm"
                onClick={() => {
                  window.clearTimeout(typingTimer.current);
                  setSearch("");
                  setSearchText("");
                  reset();
                }}
              >
                Clear
              </Button>
            ) : null}
          </form>
          {comparing ? (
            <SegmentedControl
              label="Comparison"
              size="xs"
              value={view}
              onChange={setView}
              options={[
                { value: "change", label: "Change" },
                { value: "previous", label: "Comparison period" },
              ]}
            />
          ) : null}
        </div>
      ) : null}

      {drill.length ? (
        <div role="group" aria-label="Drill-down filters" className="flex flex-wrap items-center gap-2">
          {drill.map((f, i) => (
            <span key={`${f.field}-${i}`} className="inline-flex items-center gap-1 rounded-full border border-border bg-muted/50 py-0.5 pl-2.5 pr-1 text-xs">
              <span className="text-muted-foreground">{f.label}:</span>
              <span className="font-medium text-foreground">{ga4Label(f.field, f.value)}</span>
              <button
                type="button"
                onClick={() => removeDrill(i)}
                aria-label={`Remove ${f.label}: ${ga4Label(f.field, f.value)}`}
                className="rounded-full p-0.5 text-muted-foreground hover:bg-muted hover:text-foreground"
              >
                <X className="h-3 w-3" aria-hidden="true" />
              </button>
            </span>
          ))}
          <Button variant="ghost" size="sm" onClick={() => removeDrill(0)}>
            Clear filters
          </Button>
        </div>
      ) : null}

      {notApplicable && catalog ? (
        <EmptyState compact title="Not set up" description={spec.notApplicable?.(catalog)} />
      ) : query.isError && !awaiting(query) ? (
        <ErrorState error={query.error} onRetry={query.refetch} title="This report could not be loaded from Google Analytics" />
      ) : loading || !result ? (
        <BlockSkeleton className="h-64" label={`Loading ${spec.title}`} />
      ) : result.current.rows.length === 0 && search && searchMetric ? (
        <SearchElsewhere
          key={`${dimension}|${search}`}
          account={account}
          range={range}
          filters={filters}
          metric={searchMetric}
          title={`No ${searchedText} contains "${search}" in this period`}
        />
      ) : result.current.rows.length === 0 ? (
        <EmptyState
          compact
          title={search ? `No ${searchedText} contains "${search}"` : "No data for this period"}
          description={
            search
              ? "Search looks for the text anywhere in the value, ignoring case."
              : THRESHOLDED.has(dimension) || result.quality.thresholded
                ? "Google Analytics returned no rows: it withholds groups with very few users to protect their privacy."
                : (spec.emptyDescription ?? "Google Analytics recorded nothing for this period.")
          }
        />
      ) : (
        <>
          {nextBreakdown ? (
            <p id={drillHelpId} className="sr-only">
              Select a value to break it down by {nextBreakdown.label}.
            </p>
          ) : null}
          {/* relative: the cells' screen-reader text (absolutely positioned) is clipped here, not at the page edge. */}
          <div className="relative -mx-4 overflow-x-auto px-4">
            <table className="w-full min-w-[40rem] text-[13px]">
              <caption className="sr-only">
                {spec.title} by {dimensionLabel}, sorted by {sortLabel}
              </caption>
              <thead>
                <tr className="border-b border-border text-[11px] uppercase tracking-wide text-subtle-foreground">
                  <SortHeader label={dimensionLabel} field={dimension} sort={sort} onSort={onSort} align="left" />
                  {spec.metrics.map((x) =>
                    x.apiName ? (
                      <SortHeader key={x.id} label={x.label} field={x.apiName} sort={sort} onSort={onSort} align="right" />
                    ) : (
                      <th key={x.id} scope="col" className="px-3 py-2 text-right font-medium normal-case tracking-normal">
                        {x.label}
                      </th>
                    ),
                  )}
                </tr>
              </thead>
              <tbody>
                {/* One opaque shade for the whole row: the first cell stays readable when the table scrolls sideways. */}
                <tr className="border-b border-border bg-[color-mix(in_oklab,var(--muted)_50%,var(--card))] font-medium">
                  <th scope="row" className="sticky left-0 bg-[color-mix(in_oklab,var(--muted)_50%,var(--card))] py-2 pr-3 text-left align-top text-foreground">
                    Total
                  </th>
                  {spec.metrics.map((x) => (
                    <Cell
                      key={x.id}
                      spec={x}
                      result={result}
                      values={result.current.totals}
                      previousValues={result.previous?.totals ?? undefined}
                      comparing={comparing}
                      view={view}
                    />
                  ))}
                </tr>
                {result.current.rows.map((row, index) => {
                  const value = row.dimensionValues[0] ?? "";
                  const label = ga4Label(dimension, value);
                  const text = (
                    <span className={cn("min-w-0 text-left", spec.wrap ? "line-clamp-2 break-words" : "truncate")} title={label}>
                      {label}
                    </span>
                  );
                  return (
                    <tr key={row.dimensionValues.join("\u0000")} className="group border-b border-border last:border-0">
                      <th scope="row" className="sticky left-0 max-w-[22rem] bg-card py-2 pr-3 text-left align-top font-normal">
                        <span className="flex gap-2">
                          <span className="w-6 shrink-0 text-right text-xs tabular-nums text-subtle-foreground" aria-hidden="true">
                            {page * rowsPerPage + index + 1}
                          </span>
                          {nextBreakdown ? (
                            <button
                              type="button"
                              onClick={() => drillInto(value)}
                              aria-describedby={drillHelpId}
                              className="flex min-w-0 items-start gap-1 rounded text-foreground hover:text-primary hover:underline"
                            >
                              {text}
                              <ChevronRight className="mt-0.5 h-3.5 w-3.5 shrink-0 opacity-0 group-hover:opacity-60" aria-hidden="true" />
                            </button>
                          ) : (
                            <span className="min-w-0 text-foreground">{text}</span>
                          )}
                        </span>
                      </th>
                      {spec.metrics.map((x) => (
                        <Cell
                          key={x.id}
                          spec={x}
                          result={result}
                          values={row.metricValues}
                          previousValues={previousByValue.get(row.dimensionValues.join("\u0000"))}
                          comparing={comparing}
                          view={view}
                        />
                      ))}
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
          <p className="text-xs text-subtle-foreground">
            {formatInteger(totalRows)} {totalRows === 1 ? "row" : "rows"}, sorted by {sortLabel}
            {sort.desc ? " (largest first)" : " (smallest first)"}.
            {nextBreakdown ? ` Select a value to break it down by ${nextBreakdown.label}.` : ""}
            {comparing ? " Changes compare each value with the same row in the comparison period." : ""}
          </p>
          <ReportPager
            label={`${spec.title} pages`}
            page={page}
            rowsPerPage={rowsPerPage}
            totalRows={totalRows}
            onPage={(n) => {
              setPage(n);
              setExportError(null);
            }}
            onRowsPerPage={(n) => {
              setRowsPerPage(n);
              reset();
            }}
          />
        </>
      )}
      {exportError ? (
        <p role="alert" className="text-xs text-danger">
          The export failed: {exportError}
        </p>
      ) : null}
      <QualityNotes reports={[result]} />
    </Card>
  );
}
