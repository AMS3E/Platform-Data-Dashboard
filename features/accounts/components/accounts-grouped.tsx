"use client";

import { ChevronDown, ChevronLeft, ChevronRight, RefreshCw, Rows3 } from "lucide-react";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { ErrorState } from "@/components/ui/states";
import { Skeleton } from "@/components/ui/skeleton";
import { StatusPill } from "@/components/ui/status-pill";
import { PlatformLogo } from "@/components/platform/platform-logo";
import type { AccountPlatformCount, AccountSummary, PlatformCode } from "@/lib/api-types";
import { formatInteger } from "@/lib/format";
import { PLATFORMS, type PlatformMeta, countAccounts } from "@/lib/platforms";
import { cn } from "@/lib/utils";
import { type AccountFilters, type SortKey, apiSort, attentionCount, isFiltered, statusesFor } from "../account-filters";
import { useGetAccountsQuery } from "../api/accounts-api";
import { useCollapsedPlatforms } from "../hooks/use-collapsed-platforms";
import type { RowActionHandlers } from "./account-row-actions";
import { AccountsTable } from "./accounts-table";

const GROUP_SIZE = 10;

interface SelectionProps {
  selected: ReadonlySet<string>;
  onToggle: (id: string, checked: boolean) => void;
  onToggleAll: (ids: string[], checked: boolean) => void;
  /** Accounts just added: marked "New", and every section stays open while there are some. */
  highlighted: ReadonlySet<string>;
}

/**
 * Accounts grouped by platform: one collapsible section per platform that has accounts, each with its own page of
 * accounts. Search, status, sign-in and sort apply to every section; while filtering, sections without a match hide.
 */
export function AccountsGrouped({
  summary,
  filters,
  onFilter,
  handlers,
  onSyncPlatform,
  syncingPlatform,
  ...selection
}: SelectionProps & {
  summary: AccountSummary;
  filters: AccountFilters;
  onFilter: (patch: Partial<AccountFilters>) => void;
  handlers: RowActionHandlers;
  onSyncPlatform: (platform: PlatformCode) => void;
  syncingPlatform: PlatformCode | null;
}) {
  const [collapsed, setCollapsed] = useCollapsedPlatforms();
  // Each section's page; a new search or filter starts every section at its first page.
  const key = JSON.stringify([filters.q.trim(), filters.status, filters.signin, filters.sort]);
  const [pages, setPages] = useState<{ key: string; byPlatform: Partial<Record<PlatformCode, number>> }>({ key, byPlatform: {} });
  const pageOf = (platform: PlatformCode) => (pages.key === key ? (pages.byPlatform[platform] ?? 0) : 0);

  const counts = new Map(summary.platforms.map((p) => [p.platform, p]));
  const shown = PLATFORMS.filter((meta) => (!filters.platform || filters.platform === meta.code) && (counts.get(meta.code)?.total ?? 0) > 0);

  return (
    <div className="flex flex-col gap-3">
      {shown.map((meta) => (
        <PlatformGroup
          key={meta.code}
          meta={meta}
          count={counts.get(meta.code)!}
          filters={filters}
          page={pageOf(meta.code)}
          onPage={(page) =>
            setPages((current) => ({ key, byPlatform: { ...(current.key === key ? current.byPlatform : {}), [meta.code]: page } }))
          }
          collapsed={selection.highlighted.size === 0 && collapsed.has(meta.code)}
          onCollapse={(value) => setCollapsed(meta.code, value)}
          onShowInTable={() => onFilter({ view: "table", platform: meta.code })}
          onSort={(sort) => onFilter({ sort })}
          onSync={() => onSyncPlatform(meta.code)}
          syncing={syncingPlatform === meta.code}
          handlers={handlers}
          {...selection}
        />
      ))}
    </div>
  );
}

function PlatformGroup({
  meta,
  count,
  filters,
  page,
  onPage,
  collapsed,
  onCollapse,
  onShowInTable,
  onSort,
  onSync,
  syncing,
  handlers,
  selected,
  onToggle,
  onToggleAll,
  highlighted,
}: SelectionProps & {
  onSort: (sort: SortKey) => void;
  meta: PlatformMeta;
  count: AccountPlatformCount;
  filters: AccountFilters;
  page: number;
  onPage: (page: number) => void;
  collapsed: boolean;
  onCollapse: (collapsed: boolean) => void;
  onShowInTable: () => void;
  onSync: () => void;
  syncing: boolean;
  handlers: RowActionHandlers;
}) {
  const filtered = isFiltered({ ...filters, platform: "" });
  // A collapsed section needs no list, unless a filter may hide it (its match count decides).
  const accounts = useGetAccountsQuery(
    {
      platform: [meta.code],
      status: statusesFor(filters.status),
      q: filters.q.trim() || undefined,
      connectionId: filters.signin ? [filters.signin] : undefined,
      page,
      size: GROUP_SIZE,
      sort: apiSort(filters.sort),
    },
    { skip: collapsed && !filtered },
  );
  const total = accounts.data?.page.totalElements;
  if (filtered && total === 0) return null;

  const attention = attentionCount(count.byStatus);
  const headingId = `accounts-group-${meta.slug}`;
  const panelId = `${headingId}-panel`;
  const totalLabel =
    total === undefined || !filtered ? countAccounts(meta, count.total) : `${formatInteger(total)} of ${countAccounts(meta, count.total)}`;
  const items = accounts.data?.items ?? [];
  const totalPages = accounts.data?.page.totalPages ?? 0;
  const first = page * GROUP_SIZE + 1;
  const last = Math.min(total ?? 0, (page + 1) * GROUP_SIZE);

  return (
    <section aria-labelledby={headingId} className="overflow-hidden rounded-lg border border-border bg-card">
      <div className="flex items-center gap-2 bg-muted/40 py-1.5 pl-2 pr-3">
        <h3 id={headingId} className="min-w-0 flex-1">
          <button
            type="button"
            aria-expanded={!collapsed}
            aria-controls={panelId}
            onClick={() => onCollapse(!collapsed)}
            className="flex w-full min-w-0 items-center gap-2 rounded-md px-1.5 py-1 text-left hover:bg-accent focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/40"
          >
            <ChevronDown className={cn("h-4 w-4 shrink-0 text-muted-foreground transition-transform", collapsed && "-rotate-90")} aria-hidden="true" />
            <PlatformLogo platform={meta.code} decorative className="h-4 w-4" />
            <span className="truncate text-[13px] font-semibold">{meta.name}</span>
            <span className="shrink-0 text-xs text-muted-foreground">{totalLabel}</span>
            {attention > 0 ? (
              <StatusPill kind="attention" label={`${attention} need${attention === 1 ? "s" : ""} attention`} className="hidden shrink-0 sm:inline-flex" />
            ) : null}
          </button>
        </h3>
        <Button variant="ghost" size="xs" onClick={onSync} loading={syncing} aria-label={`Sync all ${meta.name} accounts`}>
          <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" /> <span className="hidden sm:inline">Sync all</span>
        </Button>
      </div>

      <div id={panelId} hidden={collapsed}>
        {accounts.isLoading ? (
          <div className="flex flex-col gap-2 border-t border-border p-3" aria-busy="true" aria-label={`Loading ${meta.name} accounts`}>
            {Array.from({ length: Math.min(count.total, 3) }, (_, i) => (
              <Skeleton key={i} className="h-10" />
            ))}
          </div>
        ) : accounts.isError ? (
          <div className="border-t border-border p-3">
            <ErrorState error={accounts.error} onRetry={accounts.refetch} title={`${meta.name} accounts could not be loaded`} />
          </div>
        ) : items.length > 0 ? (
          <AccountsTable
            className="rounded-none border-0 border-t"
            accounts={items}
            fetching={accounts.isFetching}
            sort={filters.sort}
            onSort={onSort}
            selected={selected}
            onToggle={onToggle}
            onToggleAll={onToggleAll}
            highlighted={highlighted}
            handlers={handlers}
          />
        ) : null}

        {total !== undefined && total > GROUP_SIZE ? (
          <div className="flex flex-wrap items-center gap-x-3 gap-y-1 border-t border-border px-3 py-2 text-xs text-muted-foreground">
            <span className="tabular-nums">
              {formatInteger(first)}–{formatInteger(last)} of {formatInteger(total)}
            </span>
            <Button variant="outline" size="icon-xs" disabled={page === 0} onClick={() => onPage(page - 1)} aria-label={`Previous ${meta.name} accounts`}>
              <ChevronLeft className="h-4 w-4" aria-hidden="true" />
            </Button>
            <Button variant="outline" size="icon-xs" disabled={page + 1 >= totalPages} onClick={() => onPage(page + 1)} aria-label={`Next ${meta.name} accounts`}>
              <ChevronRight className="h-4 w-4" aria-hidden="true" />
            </Button>
            <Button variant="link" size="xs" className="ml-auto h-auto px-0" onClick={onShowInTable}>
              <Rows3 className="h-3.5 w-3.5" aria-hidden="true" /> Show all {formatInteger(total)} in table view
            </Button>
          </div>
        ) : null}
      </div>
    </section>
  );
}
