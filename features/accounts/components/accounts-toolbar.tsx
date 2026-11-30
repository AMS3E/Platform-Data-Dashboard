"use client";

import { FolderTree, Rows3, Search, X } from "lucide-react";
import { useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import { Select } from "@/components/ui/form-controls";
import { type SegmentOption, SegmentedControl } from "@/components/ui/segmented-control";
import type { Connection } from "@/lib/api-types";
import { PLATFORMS, platformByCode } from "@/lib/platforms";
import {
  type AccountFilters,
  type AccountsViewMode,
  type SortKey,
  type StatusFilter,
  SORTS,
  STATUS_FILTERS,
  isFiltered,
} from "../account-filters";

const SEARCH_DELAY_MS = 300;
const CONTROL = "h-8 text-[13px]";

// Icons only on phones (the names stay as accessible names), icon and name from tablet width up.
const VIEW_OPTIONS: readonly SegmentOption<AccountsViewMode>[] = [
  {
    value: "grouped",
    ariaLabel: "By platform",
    label: (
      <>
        <FolderTree className="h-3.5 w-3.5" aria-hidden="true" /> <span className="hidden sm:inline">By platform</span>
      </>
    ),
  },
  {
    value: "table",
    ariaLabel: "Table",
    label: (
      <>
        <Rows3 className="h-3.5 w-3.5" aria-hidden="true" /> <span className="hidden sm:inline">Table</span>
      </>
    ),
  },
];

/** Search, filters and sort for the accounts list. Search is debounced; the other controls apply at once. */
export function AccountsToolbar({
  filters,
  onChange,
  connections,
}: {
  filters: AccountFilters;
  onChange: (patch: Partial<AccountFilters>) => void;
  /** The caller's platform sign-ins; a sign-in filter appears when the chosen platform has more than one. */
  connections: Connection[];
}) {
  // The input shows what is typed at once; the URL (and the request) follow after a short pause.
  const [draft, setDraft] = useState(filters.q);
  const [appliedQ, setAppliedQ] = useState(filters.q);
  if (filters.q !== appliedQ) {
    // The search changed elsewhere (Clear filters, Back): show it.
    setAppliedQ(filters.q);
    setDraft(filters.q);
  }
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);

  function onSearch(value: string) {
    setDraft(value);
    if (timer.current) clearTimeout(timer.current);
    timer.current = setTimeout(() => onChange({ q: value }), SEARCH_DELAY_MS);
  }

  function clearSearch() {
    if (timer.current) clearTimeout(timer.current);
    setDraft("");
    onChange({ q: "" });
  }

  const signIns = connections.filter((c) => c.status !== "DISCONNECTED" && (!filters.platform || c.platform === filters.platform));
  const signin = signIns.some((c) => c.id === filters.signin) ? filters.signin : "";

  return (
    <section aria-label="Search and filters" className="flex flex-wrap items-center gap-2">
      <div className="relative w-full sm:w-auto sm:min-w-48 sm:flex-1">
        <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-subtle-foreground" aria-hidden="true" />
        <input
          type="search"
          aria-label="Search accounts by name, handle or ID"
          placeholder="Search name, handle or ID"
          value={draft}
          maxLength={100}
          onChange={(e) => onSearch(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Enter") {
              if (timer.current) clearTimeout(timer.current);
              onChange({ q: draft });
            }
          }}
          className="h-8 w-full rounded-md border border-border bg-surface pl-8 pr-8 text-[13px] placeholder:text-subtle-foreground hover:border-border-strong focus-visible:border-ring focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/25 [&::-webkit-search-cancel-button]:hidden"
        />
        {draft ? (
          <button
            type="button"
            onClick={clearSearch}
            aria-label="Clear search"
            className="absolute right-1.5 top-1/2 inline-flex size-5 -translate-y-1/2 items-center justify-center rounded text-subtle-foreground hover:bg-accent hover:text-foreground"
          >
            <X className="h-3.5 w-3.5" aria-hidden="true" />
          </button>
        ) : null}
      </div>

      <Select
        aria-label="Platform"
        value={filters.platform}
        onChange={(e) => onChange({ platform: e.target.value as AccountFilters["platform"], signin: "" })}
        className={`${CONTROL} w-[calc(50%-0.25rem)] sm:w-40`}
      >
        <option value="">All platforms</option>
        {PLATFORMS.map((p) => (
          <option key={p.code} value={p.code}>
            {p.name}
          </option>
        ))}
      </Select>

      <Select
        aria-label="Status"
        value={filters.status}
        onChange={(e) => onChange({ status: e.target.value as StatusFilter })}
        className={`${CONTROL} w-[calc(50%-0.25rem)] sm:w-40`}
      >
        {STATUS_FILTERS.map((s) => (
          <option key={s.value} value={s.value}>
            {s.label}
          </option>
        ))}
      </Select>

      {signIns.length > 1 ? (
        <Select
          aria-label="Signed-in account"
          value={signin}
          onChange={(e) => onChange({ signin: e.target.value })}
          className={`${CONTROL} w-full sm:w-56`}
        >
          <option value="">All sign-ins</option>
          {signIns.map((c) => {
            const meta = platformByCode(c.platform);
            return (
              <option key={c.id} value={c.id}>
                {filters.platform ? "" : `${meta.name} · `}
                {c.externalUserName ?? meta.signInNoun}
              </option>
            );
          })}
        </Select>
      ) : null}

      <SegmentedControl
        label="View"
        value={filters.view}
        onChange={(view) => onChange({ view })}
        options={VIEW_OPTIONS}
      />

      <Select
        aria-label="Sort by"
        value={filters.sort}
        onChange={(e) => onChange({ sort: e.target.value as SortKey })}
        className={`${CONTROL} min-w-0 flex-1 sm:w-44 sm:flex-none`}
      >
        {SORTS.map((s) => (
          <option key={s.value} value={s.value}>
            {s.label}
          </option>
        ))}
      </Select>

      {isFiltered(filters) ? (
        <Button
          variant="ghost"
          size="sm"
          onClick={() => {
            if (timer.current) clearTimeout(timer.current);
            onChange({ q: "", platform: "", status: "", signin: "" });
          }}
        >
          <X className="h-3.5 w-3.5" aria-hidden="true" /> Clear filters
        </Button>
      ) : null}
    </section>
  );
}
